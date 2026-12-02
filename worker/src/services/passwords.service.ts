import { HttpError } from '../lib/http-error';
import type { Env } from '../types/env.types';
import type {
  BulkImportPasswordsResult,
  CreatePasswordInput,
  DuplicateImportMode,
  PasswordCredentialDto,
  PasswordCredentialRecord,
  UpdatePasswordInput,
} from '../types/passwords.types';

function toDto(row: PasswordCredentialRecord): PasswordCredentialDto {
  return {
    id: row.id,
    siteName: row.site_name,
    websiteUrl: row.website_url ?? '',
    username: row.username ?? '',
    password: row.password,
    notes: row.notes ?? '',
    linkedTwoFactorId: row.linked_two_factor_id ?? null,
    isFavorite: Boolean(row.is_favorite),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeCompositeKey(siteName: string, username: string, websiteUrl: string): string {
  return `${siteName.trim().toLowerCase()}|${username.trim().toLowerCase()}|${websiteUrl.trim().toLowerCase()}`;
}

export const passwordsService = {
  async list(env: Env): Promise<PasswordCredentialDto[]> {
    const { results } = await env.DB.prepare(
      'SELECT * FROM password_credentials ORDER BY updated_at DESC'
    ).all<PasswordCredentialRecord>();
    return results.map(toDto);
  },

  async create(env: Env, input: CreatePasswordInput): Promise<PasswordCredentialDto> {
    const siteName = (input.siteName || '').trim();
    const password = input.password ?? '';
    if (!siteName || !password) {
      throw new HttpError(400, 'siteName and password are required.');
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const websiteUrl = (input.websiteUrl || '').trim();
    const username = (input.username || '').trim();
    const notes = (input.notes || '').trim();
    const linkedTwoFactorId = input.linkedTwoFactorId ? input.linkedTwoFactorId.trim() : null;
    const isFavorite = input.isFavorite ? 1 : 0;

    await env.DB.prepare(
      `INSERT INTO password_credentials (
        id, site_name, website_url, username, password, notes,
        linked_two_factor_id, is_favorite, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        siteName,
        websiteUrl,
        username,
        password,
        notes,
        linkedTwoFactorId,
        isFavorite,
        now,
        now
      )
      .run();

    const row = await env.DB.prepare('SELECT * FROM password_credentials WHERE id = ?')
      .bind(id)
      .first<PasswordCredentialRecord>();
    return toDto(row as PasswordCredentialRecord);
  },

  async update(
    env: Env,
    id: string,
    input: UpdatePasswordInput
  ): Promise<PasswordCredentialDto> {
    const existing = await env.DB.prepare('SELECT * FROM password_credentials WHERE id = ?')
      .bind(id)
      .first<PasswordCredentialRecord>();

    if (!existing) {
      throw new HttpError(404, 'Credential not found.');
    }

    const updates: string[] = [];
    const values: Array<string | number | null> = [];

    if (input.siteName !== undefined) {
      const trimmed = input.siteName.trim();
      if (!trimmed) throw new HttpError(400, 'siteName cannot be empty.');
      updates.push('site_name = ?');
      values.push(trimmed);
    }
    if (input.websiteUrl !== undefined) {
      updates.push('website_url = ?');
      values.push(input.websiteUrl.trim());
    }
    if (input.username !== undefined) {
      updates.push('username = ?');
      values.push(input.username.trim());
    }
    if (input.password !== undefined) {
      if (!input.password) throw new HttpError(400, 'password cannot be empty.');
      updates.push('password = ?');
      values.push(input.password);
    }
    if (input.notes !== undefined) {
      updates.push('notes = ?');
      values.push(input.notes.trim());
    }
    if (input.linkedTwoFactorId !== undefined) {
      updates.push('linked_two_factor_id = ?');
      values.push(input.linkedTwoFactorId ? input.linkedTwoFactorId.trim() : null);
    }
    if (input.isFavorite !== undefined) {
      updates.push('is_favorite = ?');
      values.push(input.isFavorite ? 1 : 0);
    }

    if (updates.length > 0) {
      const now = new Date().toISOString();
      updates.push('updated_at = ?');
      values.push(now);
      values.push(id);

      await env.DB.prepare(
        `UPDATE password_credentials SET ${updates.join(', ')} WHERE id = ?`
      )
        .bind(...values)
        .run();
    }

    const updated = await env.DB.prepare('SELECT * FROM password_credentials WHERE id = ?')
      .bind(id)
      .first<PasswordCredentialRecord>();
    return toDto(updated as PasswordCredentialRecord);
  },

  async remove(env: Env, id: string): Promise<void> {
    const result = await env.DB.prepare('DELETE FROM password_credentials WHERE id = ?')
      .bind(id)
      .run();
    if (!result.meta.changes) {
      throw new HttpError(404, 'Credential not found.');
    }
  },

  async bulkImport(
    env: Env,
    items: CreatePasswordInput[],
    duplicateMode: DuplicateImportMode = 'skip'
  ): Promise<BulkImportPasswordsResult> {
    if (!Array.isArray(items) || items.length === 0) {
      throw new HttpError(400, 'No credentials provided for import.');
    }

    const { results: existingRows } = await env.DB.prepare(
      'SELECT id, site_name, username, website_url FROM password_credentials'
    ).all<Pick<PasswordCredentialRecord, 'id' | 'site_name' | 'username' | 'website_url'>>();

    const existingMap = new Map<string, string>();
    for (const row of existingRows || []) {
      const key = normalizeCompositeKey(row.site_name, row.username, row.website_url);
      existingMap.set(key, row.id);
    }

    const statements: D1PreparedStatement[] = [];
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const now = new Date().toISOString();

    for (const raw of items) {
      const siteName = (raw.siteName || '').trim();
      const password = raw.password ?? '';
      if (!siteName || !password) {
        skipped++;
        continue;
      }

      const websiteUrl = (raw.websiteUrl || '').trim();
      const username = (raw.username || '').trim();
      const notes = (raw.notes || '').trim();
      const linkedTwoFactorId = raw.linkedTwoFactorId ? raw.linkedTwoFactorId.trim() : null;
      const isFavorite = raw.isFavorite ? 1 : 0;

      const key = normalizeCompositeKey(siteName, username, websiteUrl);
      const existingId = existingMap.get(key);

      if (existingId) {
        if (duplicateMode === 'overwrite') {
          statements.push(
            env.DB.prepare(
              `UPDATE password_credentials
               SET password = ?, notes = ?, linked_two_factor_id = ?, is_favorite = ?, updated_at = ?
               WHERE id = ?`
            ).bind(password, notes, linkedTwoFactorId, isFavorite, now, existingId)
          );
          updated++;
        } else {
          skipped++;
        }
        continue;
      }

      const newId = crypto.randomUUID();
      existingMap.set(key, newId);
      statements.push(
        env.DB.prepare(
          `INSERT INTO password_credentials (
            id, site_name, website_url, username, password, notes,
            linked_two_factor_id, is_favorite, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          newId,
          siteName,
          websiteUrl,
          username,
          password,
          notes,
          linkedTwoFactorId,
          isFavorite,
          now,
          now
        )
      );
      added++;
    }

    const CHUNK_SIZE = 50;
    for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
      await env.DB.batch(statements.slice(i, i + CHUNK_SIZE));
    }

    return {
      added,
      updated,
      skipped,
      total: items.length,
    };
  },
};

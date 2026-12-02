import { Hono } from 'hono';
import { HttpError } from '../lib/http-error';
import { authService } from '../services/auth.service';
import { passwordsService } from '../services/passwords.service';
import { twoFactorService } from '../services/two-factor.service';
import type { AppBindings } from '../types/env.types';
import type {
  BulkImportPasswordsInput,
  CreatePasswordInput,
  UpdatePasswordInput,
} from '../types/passwords.types';
import type { CreateTwoFactorInput } from '../types/two-factor.types';

export const credentialsRoutes = new Hono<AppBindings>();

// ============================================================================
// Passwords sub-routes (/api/credentials/passwords)
// ============================================================================

/** GET /api/credentials/passwords */
credentialsRoutes.get('/passwords', async (c) =>
  c.json(await passwordsService.list(c.env))
);

/** POST /api/credentials/passwords */
credentialsRoutes.post('/passwords', async (c) => {
  const body = await c.req
    .json<Partial<CreatePasswordInput>>()
    .catch(() => ({}) as Partial<CreatePasswordInput>);

  if (!body.siteName || !body.password) {
    throw new HttpError(400, 'siteName and password are required.');
  }

  const created = await passwordsService.create(c.env, {
    siteName: body.siteName,
    websiteUrl: body.websiteUrl,
    username: body.username,
    password: body.password,
    notes: body.notes,
    linkedTwoFactorId: body.linkedTwoFactorId,
    isFavorite: body.isFavorite,
  });

  return c.json(created, 201);
});

/** POST /api/credentials/passwords/import */
credentialsRoutes.post('/passwords/import', async (c) => {
  const body = await c.req
    .json<Partial<BulkImportPasswordsInput>>()
    .catch(() => ({}) as Partial<BulkImportPasswordsInput>);

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new HttpError(400, 'items array is required for import.');
  }

  const duplicateMode = body.duplicateMode === 'overwrite' ? 'overwrite' : 'skip';
  const result = await passwordsService.bulkImport(c.env, body.items, duplicateMode);
  return c.json(result);
});

/** POST /api/credentials/passwords/verify-export */
credentialsRoutes.post('/passwords/verify-export', async (c) => {
  const body = await c.req
    .json<{ password?: string }>()
    .catch(() => ({ password: '' }));

  if (!body.password) {
    throw new HttpError(400, 'Master password is required.');
  }

  const email = c.get('userEmail') || c.env.ADMIN_EMAIL || 'admin@admin.com';
  const isValid = await authService.verifyCredentials(c.env, email, body.password);
  if (!isValid) {
    throw new HttpError(401, 'Invalid master password.');
  }

  return c.json({ verified: true });
});

/** PATCH /api/credentials/passwords/:id */
credentialsRoutes.patch('/passwords/:id', async (c) => {
  const body = await c.req
    .json<UpdatePasswordInput>()
    .catch(() => ({}) as UpdatePasswordInput);

  const updated = await passwordsService.update(c.env, c.req.param('id'), body);
  return c.json(updated);
});

/** DELETE /api/credentials/passwords/:id */
credentialsRoutes.delete('/passwords/:id', async (c) => {
  await passwordsService.remove(c.env, c.req.param('id'));
  return c.body(null, 204);
});

// ============================================================================
// 2FA TOTP sub-routes (/api/credentials/two-factor)
// ============================================================================

/** GET /api/credentials/two-factor */
credentialsRoutes.get('/two-factor', async (c) =>
  c.json(await twoFactorService.list(c.env))
);

/** POST /api/credentials/two-factor */
credentialsRoutes.post('/two-factor', async (c) => {
  const body = await c.req
    .json<Partial<CreateTwoFactorInput>>()
    .catch(() => ({}) as Partial<CreateTwoFactorInput>);

  if (!body.issuer || !body.label || !body.secret || !body.otpauthUri) {
    throw new HttpError(400, 'issuer, label, secret, and otpauthUri are required.');
  }

  const created = await twoFactorService.create(c.env, {
    issuer: body.issuer,
    label: body.label,
    secret: body.secret,
    algorithm: body.algorithm,
    digits: body.digits,
    period: body.period,
    otpauthUri: body.otpauthUri,
  });
  return c.json(created, 201);
});

/** DELETE /api/credentials/two-factor/:id */
credentialsRoutes.delete('/two-factor/:id', async (c) => {
  await twoFactorService.remove(c.env, c.req.param('id'));
  return c.body(null, 204);
});

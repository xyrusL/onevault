import { parseCsvRows } from '../../passwords/utils/password-import-export.utils';
import { extractHostname } from '../../passwords/utils/password-strength.utils';
import type {
  CollectionDiff,
  ImportDiffSummary,
  ImportPresetId,
  ValidationDiagnostics,
  VaultExportData,
} from '../types/settings.types';

function bufferToHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBuffer(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export const DEFAULT_SITE_PASSPHRASE = 'OneVault-v2::ClientSide::ZeroKnowledge::MasterKey';

async function encryptRawPayload(
  text: string,
  passphrase?: string
): Promise<{ salt: string; iv: string; ciphertext: string; isSystemKey: boolean }> {
  const isSystemKey = !passphrase || !passphrase.trim();
  const effectivePass = isSystemKey ? DEFAULT_SITE_PASSPHRASE : passphrase.trim();

  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(effectivePass, salt);

  const enc = new TextEncoder();
  const ciphertext = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(text)
  );

  return {
    salt: bufferToHex(salt),
    iv: bufferToHex(iv),
    ciphertext: bufferToHex(ciphertext),
    isSystemKey,
  };
}

/**
 * Client-Side AES-256-GCM encryption for .ovault bundles.
 * Runs 100% in browser memory with 0 Cloudflare Worker requests.
 */
export async function encryptVault(
  data: VaultExportData,
  passphrase?: string,
  format: 'ovault' | 'json' = 'ovault'
): Promise<string> {
  const jsonStr = JSON.stringify(data, null, 2);
  const { salt, iv, ciphertext, isSystemKey } = await encryptRawPayload(jsonStr, passphrase);

  return JSON.stringify(
    {
      version: 2,
      app: 'OneVault',
      format,
      encrypted: true,
      algorithm: 'AES-GCM-256',
      kdf: 'PBKDF2-SHA256-100K',
      isSystemKey,
      salt,
      iv,
      ciphertext,
    },
    null,
    2
  );
}

/**
 * Client-Side AES-256-GCM encryption for .json archives.
 * Unreadable ciphertext to outside software, unlocked by password or OneVault site key.
 */
export async function encryptVaultToJson(
  data: VaultExportData,
  passphrase?: string
): Promise<string> {
  return encryptVault(data, passphrase, 'json');
}

/**
 * Client-Side AES-256-GCM encryption for .csv archives.
 * Formats unreadable encrypted envelope rows that only OneVault can decrypt.
 */
export async function encryptVaultToCsv(
  data: VaultExportData,
  passphrase?: string
): Promise<string> {
  const rawCsv = exportToCsv(data);
  const { salt, iv, ciphertext, isSystemKey } = await encryptRawPayload(rawCsv, passphrase);

  return [
    '=== ONEVAULT_ENCRYPTED_ARCHIVE ===',
    'version,app,format,algorithm,kdf,isSystemKey,salt,iv,ciphertext',
    `2,"OneVault","csv","AES-GCM-256","PBKDF2-SHA256-100K",${isSystemKey},"${salt}","${iv}","${ciphertext}"`,
  ].join('\n');
}

/**
 * Checks whether an uploaded file is an encrypted OneVault package (.ovault, encrypted .json, or encrypted .csv).
 */
export function checkIsEncryptedArchive(content: string): { isEncrypted: boolean; isSystemKey: boolean } {
  const trimmed = content.trim();
  if (trimmed.includes('=== ONEVAULT_ENCRYPTED_ARCHIVE ===')) {
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const dataLine = lines.find((l) => !l.startsWith('===') && !l.startsWith('version,'));
    const isSystemKey = dataLine
      ? dataLine.split(',')[5]?.replace(/^"|"$/g, '').trim() === 'true'
      : false;
    return { isEncrypted: true, isSystemKey };
  }
  try {
    const json = JSON.parse(trimmed);
    if (json && json.encrypted === true) {
      return { isEncrypted: true, isSystemKey: json.isSystemKey === true };
    }
  } catch {}
  return { isEncrypted: false, isSystemKey: false };
}

export interface VaultValidationResult {
  data: VaultExportData;
  diagnostics: ValidationDiagnostics;
}

/**
 * Decrypts raw file string (handles .ovault, encrypted JSON, encrypted CSV, and legacy formats) 100% locally.
 */
export async function decryptVault(
  rawText: string,
  passphrase?: string
): Promise<VaultValidationResult> {
  const trimmed = rawText.trim();

  // 1. Check for Encrypted CSV Archive first
  if (trimmed.includes('=== ONEVAULT_ENCRYPTED_ARCHIVE ===')) {
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const dataLine = lines.find((l) => !l.startsWith('===') && !l.startsWith('version,'));
    if (!dataLine) {
      throw new Error('Corrupted encrypted CSV archive: missing payload row.');
    }

    const cols = dataLine.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const isSystemKey = cols[5] === 'true';
    const saltHex = cols[6];
    const ivHex = cols[7];
    const ciphertextHex = cols[8];

    const effectivePass = passphrase?.trim() || (isSystemKey ? DEFAULT_SITE_PASSPHRASE : '');
    if (!effectivePass) {
      throw new Error('This vault CSV archive is encrypted. Please provide the encryption password.');
    }

    try {
      const salt = hexToBuffer(saltHex);
      const iv = hexToBuffer(ivHex);
      const ciphertext = hexToBuffer(ciphertextHex);
      const key = await deriveKey(effectivePass, salt);

      const decrypted = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        ciphertext
      );

      const decStr = new TextDecoder().decode(decrypted);
      if (decStr.trim().startsWith('{')) {
        return validateVaultStructure(JSON.parse(decStr));
      }
      return parseCsvToVault(decStr);
    } catch {
      throw new Error('Decryption failed: Incorrect password or corrupted CSV vault archive.');
    }
  }

  // 2. Try parsing JSON next
  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    // 3. If not valid JSON, check if it's standard unencrypted CSV
    if (
      trimmed.includes('=== ONEVAULT_') ||
      trimmed.includes('email,forward_to') ||
      trimmed.includes('title,content') ||
      trimmed.includes('issuer,label,secret')
    ) {
      return parseCsvToVault(trimmed);
    }
    throw new Error(
      'Unsupported or corrupted file format. Expected valid JSON, .ovault, or CSV archive.'
    );
  }

  // 4. If encrypted JSON or .ovault package
  if (parsed && parsed.encrypted === true) {
    const isSystemKey = parsed.isSystemKey === true;
    const effectivePass = passphrase?.trim() || (isSystemKey ? DEFAULT_SITE_PASSPHRASE : '');

    if (!effectivePass) {
      throw new Error(
        'This vault backup is encrypted. Please provide the encryption password/passphrase.'
      );
    }
    try {
      const salt = hexToBuffer(parsed.salt);
      const iv = hexToBuffer(parsed.iv);
      const ciphertext = hexToBuffer(parsed.ciphertext);
      const key = await deriveKey(effectivePass, salt);

      const decrypted = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        ciphertext
      );

      const decStr = new TextDecoder().decode(decrypted);
      const data = JSON.parse(decStr);
      return validateVaultStructure(data);
    } catch {
      throw new Error(
        'Decryption failed: Incorrect password or corrupted vault bundle.'
      );
    }
  }

  // 5. If unencrypted wrapper
  if (parsed && parsed.payload && typeof parsed.payload === 'object') {
    return validateVaultStructure(parsed.payload);
  }

  // 6. If standard export JSON
  return validateVaultStructure(parsed);
}

/**
 * Self-structuring pre-flight validation engine.
 * Inspects all collections, checks data types, flags errors with exact row numbers,
 * and normalizes rows safely before sending anything to the network.
 */
export function validateVaultStructure(data: any): VaultValidationResult {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid vault structure: missing root object.');
  }

  const rawCollections = data.collections || data;
  if (!rawCollections || typeof rawCollections !== 'object') {
    throw new Error('Invalid vault structure: missing collections.');
  }

  const diagnostics: ValidationDiagnostics = {
    isValid: false,
    totalRecords: 0,
    collectionCounts: {},
    warnings: [],
    errors: [],
  };

  const normalizedCollections: Record<string, any[]> = {};
  let totalCount = 0;

  // Process all keys in collections dynamically
  for (const [key, rawRows] of Object.entries(rawCollections)) {
    if (!Array.isArray(rawRows)) continue;

    const validRows: any[] = [];

    rawRows.forEach((row, index) => {
      const rowNum = index + 1;

      if (!row || typeof row !== 'object') {
        diagnostics.errors.push(`[${key}] Row #${rowNum} is not a valid object — skipped.`);
        return;
      }

      const cleanRow: Record<string, any> = { ...row };

      // Ensure primary key id exists
      if (!cleanRow.id) {
        cleanRow.id = `item_${crypto.randomUUID()}`;
        diagnostics.warnings.push(`[${key}] Row #${rowNum} missing ID; auto-assigned UUID.`);
      }

      // Domain-specific sanity checks
      if (key === 'mailAccounts') {
        if (!cleanRow.email || typeof cleanRow.email !== 'string' || !cleanRow.email.includes('@')) {
          diagnostics.errors.push(`[mailAccounts] Row #${rowNum} has missing or invalid email address — skipped.`);
          return;
        }
      } else if (key === 'twoFactorTokens') {
        if (!cleanRow.secret || typeof cleanRow.secret !== 'string') {
          diagnostics.errors.push(`[twoFactorTokens] Row #${rowNum} missing required secret — skipped.`);
          return;
        }
      } else if (key === 'customDomains') {
        if (!cleanRow.name || typeof cleanRow.name !== 'string') {
          diagnostics.errors.push(`[customDomains] Row #${rowNum} missing domain name — skipped.`);
          return;
        }
      } else if (key === 'notes') {
        if (!cleanRow.title && !cleanRow.content) {
          diagnostics.warnings.push(`[notes] Row #${rowNum} has blank title and empty content.`);
        }
      }

      // Timestamp normalization
      if (cleanRow.created_at && isNaN(Date.parse(cleanRow.created_at))) {
        cleanRow.created_at = new Date().toISOString();
        diagnostics.warnings.push(`[${key}] Row #${rowNum} had invalid created_at timestamp; auto-corrected.`);
      }
      if (cleanRow.updated_at && isNaN(Date.parse(cleanRow.updated_at))) {
        cleanRow.updated_at = cleanRow.created_at || new Date().toISOString();
        diagnostics.warnings.push(`[${key}] Row #${rowNum} had invalid updated_at timestamp; auto-corrected.`);
      }

      validRows.push(cleanRow);
    });

    normalizedCollections[key] = validRows;
    diagnostics.collectionCounts[key] = validRows.length;
    totalCount += validRows.length;
  }

  diagnostics.totalRecords = totalCount;
  diagnostics.isValid = totalCount > 0;

  if (totalCount === 0 && diagnostics.errors.length === 0) {
    throw new Error('No valid records found in the uploaded file.');
  }

  const exportData: VaultExportData = {
    version: data.version || 2,
    app: data.app || 'OneVault',
    exportedAt: data.exportedAt || new Date().toISOString(),
    hostname: data.hostname,
    counts: {
      ...diagnostics.collectionCounts,
      total: totalCount,
    },
    collections: normalizedCollections,
  };

  return {
    data: exportData,
    diagnostics,
  };
}

/**
 * Universal Dynamic CSV Exporter.
 * Automatically discovers columns for ANY collection without hardcoding!
 */
export function exportToCsv(data: VaultExportData): string {
  const sections: string[] = [];

  const esc = (val: any) => {
    if (val === null || val === undefined) return '""';
    if (typeof val === 'object') {
      const s = JSON.stringify(val).replace(/"/g, '""');
      return `"${s}"`;
    }
    const s = String(val).replace(/"/g, '""');
    return `"${s}"`;
  };

  for (const [collectionKey, rows] of Object.entries(data.collections || {})) {
    if (!Array.isArray(rows) || rows.length === 0) continue;

    // Discover all distinct column names across all records
    const colSet = new Set<string>();
    for (const row of rows) {
      if (row && typeof row === 'object') {
        Object.keys(row).forEach((k) => colSet.add(k));
      }
    }

    const cols = Array.from(colSet);
    if (cols.includes('id')) {
      cols.splice(cols.indexOf('id'), 1);
      cols.unshift('id');
    }

    sections.push(`\n=== ONEVAULT_${collectionKey.toUpperCase()} ===`);
    sections.push(cols.map(esc).join(','));

    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const values = cols.map((col) => esc(row[col]));
      sections.push(values.join(','));
    }
  }

  return sections.join('\n').trim();
}

/**
 * Universal Dynamic CSV Parser.
 * Maps header rows to object keys for any collection automatically.
 */
export function parseCsvToVault(csvText: string): VaultValidationResult {
  const lines = csvText.split(/\r?\n/);
  const collections: Record<string, any[]> = {};

  function parseCsvRow(row: string): string[] {
    const result: string[] = [];
    let insideQuotes = false;
    let entry = '';

    for (let i = 0; i < row.length; i++) {
      const char = row[i];
      if (char === '"') {
        if (insideQuotes && row[i + 1] === '"') {
          entry += '"';
          i++;
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (char === ',' && !insideQuotes) {
        result.push(entry);
        entry = '';
      } else {
        entry += char;
      }
    }
    result.push(entry);
    return result;
  }

  // Map upper-case section names to canonical camelCase collection keys
  const sectionKeyMap: Record<string, string> = {
    notes: 'notes',
    notefolders: 'noteFolders',
    note_folders: 'noteFolders',
    twofactor: 'twoFactorTokens',
    twofactortokens: 'twoFactorTokens',
    two_factor: 'twoFactorTokens',
    two_factor_tokens: 'twoFactorTokens',
    passwordcredentials: 'passwordCredentials',
    password_credentials: 'passwordCredentials',
    passwords: 'passwordCredentials',
    mailaccounts: 'mailAccounts',
    mail_accounts: 'mailAccounts',
    mailsubdomains: 'mailSubdomains',
    mail_subdomains: 'mailSubdomains',
    mailmessages: 'mailMessages',
    mail_messages: 'mailMessages',
    customdomains: 'customDomains',
    custom_domains: 'customDomains',
    domaindnsrecords: 'domainDnsRecords',
    domain_dns_records: 'domainDnsRecords',
    passkeys: 'passkeys',
  };

  let currentKey = '';
  let currentHeaders: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('=== ONEVAULT_')) {
      const rawName = trimmed
        .replace(/^===\s*ONEVAULT_|\s*===$/gi, '')
        .trim()
        .toLowerCase();
      currentKey = sectionKeyMap[rawName] || rawName;
      if (!collections[currentKey]) {
        collections[currentKey] = [];
      }
      currentHeaders = [];
      continue;
    }

    if (currentKey) {
      const cols = parseCsvRow(line);
      if (currentHeaders.length === 0) {
        currentHeaders = cols.map((c) => c.trim());
      } else {
        const rowObj: Record<string, any> = {};
        for (let i = 0; i < currentHeaders.length; i++) {
          const colName = currentHeaders[i];
          if (!colName) continue;
          let val: any = cols[i] ?? '';
          if (val === 'null') val = null;
          rowObj[colName] = val;
        }
        collections[currentKey].push(rowObj);
      }
    }
  }

  return validateVaultStructure({
    version: 2,
    app: 'OneVault',
    exportedAt: new Date().toISOString(),
    collections,
  });
}

export function scorePassphraseStrength(passphrase: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  const value = passphrase || '';
  if (!value) return { score: 0, label: 'Required' };
  let points = 0;
  if (value.length >= 8) points++;
  if (value.length >= 12) points++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) points++;
  if (/[0-9]/.test(value) && /[^a-zA-Z0-9]/.test(value)) points++;

  const score = Math.max(1, Math.min(4, points)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, string> = {
    1: 'Weak',
    2: 'Fair',
    3: 'Good',
    4: 'Strong',
  };
  return { score, label: labels[score] };
}

/**
 * Test-opens a generated backup string in-memory to verify it decrypts and parses cleanly.
 */
export async function verifyBackupArchive(
  rawText: string,
  passphrase?: string
): Promise<{ recordCount: number; collectionCounts: Record<string, number> }> {
  const result = await decryptVault(rawText, passphrase);
  return {
    recordCount: result.diagnostics.totalRecords,
    collectionCounts: result.diagnostics.collectionCounts,
  };
}

/**
 * Checks whether raw text looks like an external password manager export
 * (Chrome, Bitwarden JSON/CSV, 1Password CSV, LastPass CSV).
 */
export function detectExternalPreset(rawText: string): ImportPresetId | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed);
      if (Array.isArray(json?.items) && !json.collections && !json.encrypted) {
        return 'bitwarden';
      }
    } catch {
      // ignore
    }
    return null;
  }

  if (trimmed.includes('=== ONEVAULT_')) return null;

  const rows = parseCsvRows(trimmed);
  if (rows.length < 2) return null;
  const headers = new Set(rows[0].map((h) => h.trim().toLowerCase()));

  if (headers.has('login_password') || headers.has('login_uri')) {
    return 'bitwarden';
  }
  if (headers.has('grouping') && headers.has('extra') && headers.has('fav')) {
    return 'lastpass';
  }
  if (headers.has('title') && headers.has('website') && headers.has('password')) {
    return '1password';
  }
  if (
    headers.has('password') &&
    (headers.has('url') || headers.has('website') || headers.has('name') || headers.has('title'))
  ) {
    return 'chrome';
  }
  return null;
}

/**
 * Parses Chrome, Bitwarden, 1Password, or LastPass exports into a OneVault VaultValidationResult.
 */
export function parsePresetToVault(
  rawText: string,
  preset: ImportPresetId
): VaultValidationResult {
  const trimmed = rawText.trim();
  const nowIso = new Date().toISOString();
  const passwordRows: Array<Record<string, any>> = [];

  if (trimmed.startsWith('{')) {
    const json = JSON.parse(trimmed) as {
      items?: Array<{
        id?: string;
        name?: string;
        notes?: string;
        favorite?: boolean;
        login?: {
          username?: string;
          password?: string;
          uris?: Array<{ uri?: string }>;
        };
      }>;
    };

    const items = Array.isArray(json?.items) ? json.items : [];
    for (const item of items) {
      const password = item?.login?.password ?? '';
      if (!password) continue;
      const websiteUrl = item.login?.uris?.[0]?.uri ?? '';
      const username = item.login?.username ?? '';
      const siteName =
        (item.name || '').trim() || extractHostname(websiteUrl) || username || 'Imported Login';

      passwordRows.push({
        id: item.id || `imp_${crypto.randomUUID()}`,
        site_name: siteName,
        website_url: websiteUrl,
        username,
        password,
        notes: (item.notes || '').trim(),
        linked_two_factor_id: null,
        is_favorite: item.favorite ? 1 : 0,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  } else {
    const rows = parseCsvRows(trimmed);
    if (rows.length < 2) {
      throw new Error('CSV file must include a header row and at least one credential.');
    }

    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const findIdx = (candidates: string[]) => {
      for (const c of candidates) {
        const idx = headers.indexOf(c);
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const nameIdx = findIdx(['name', 'title', 'account', 'service', 'grouping']);
    const urlIdx = findIdx(['url', 'website', 'web site', 'login_uri', 'origin', 'hostname']);
    const userIdx = findIdx([
      'username',
      'user name',
      'login name',
      'login_username',
      'email',
      'user',
    ]);
    const passIdx = findIdx(['password', 'login_password', 'pass']);
    const noteIdx = findIdx(['note', 'notes', 'extra', 'comments']);
    const favIdx = findIdx(['fav', 'favorite']);

    if (passIdx === -1) {
      throw new Error(`Could not find a password column for ${preset} CSV.`);
    }

    for (let i = 1; i < rows.length; i++) {
      const cells = rows[i];
      const password = (cells[passIdx] ?? '').trim();
      if (!password) continue;

      const websiteUrl = urlIdx !== -1 ? (cells[urlIdx] ?? '').trim() : '';
      const username = userIdx !== -1 ? (cells[userIdx] ?? '').trim() : '';
      const rawName = nameIdx !== -1 ? (cells[nameIdx] ?? '').trim() : '';
      const siteName =
        rawName || extractHostname(websiteUrl) || username || `Imported Login ${i}`;
      const notes = noteIdx !== -1 ? (cells[noteIdx] ?? '').trim() : '';
      const favRaw = favIdx !== -1 ? (cells[favIdx] ?? '').trim().toLowerCase() : '';
      const isFavorite = favRaw === '1' || favRaw === 'true' || favRaw === 'yes' ? 1 : 0;

      passwordRows.push({
        id: `imp_${crypto.randomUUID()}`,
        site_name: siteName,
        website_url: websiteUrl,
        username,
        password,
        notes,
        linked_two_factor_id: null,
        is_favorite: isFavorite,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  }

  if (passwordRows.length === 0) {
    throw new Error('No valid login credentials found in the imported file.');
  }

  return validateVaultStructure({
    version: 2,
    app: 'OneVault',
    exportedAt: nowIso,
    collections: {
      passwordCredentials: passwordRows,
    },
  });
}

/**
 * Compares incoming vault collections against the live vault export to compute
 * new, newer, and unchanged record counts per collection before importing.
 */
export function computeImportDiff(
  incoming: VaultExportData,
  currentVault: VaultExportData | null
): ImportDiffSummary {
  const diffs: CollectionDiff[] = [];
  let totalNew = 0;
  let totalNewer = 0;
  let totalSame = 0;

  const existingCollections = currentVault?.collections || {};

  for (const [key, rows] of Object.entries(incoming.collections || {})) {
    if (!Array.isArray(rows) || rows.length === 0) continue;

    const existingRows = Array.isArray(existingCollections[key])
      ? existingCollections[key]
      : [];

    const existingById = new Map<string, any>();
    const existingByComposite = new Map<string, any>();

    for (const row of existingRows) {
      if (!row || typeof row !== 'object') continue;
      if (row.id) existingById.set(String(row.id), row);
      if (key === 'passwordCredentials') {
        const comp = `${String(row.site_name || '').trim().toLowerCase()}|${String(row.username || '').trim().toLowerCase()}|${String(row.website_url || '').trim().toLowerCase()}`;
        existingByComposite.set(comp, row);
      }
    }

    let newCount = 0;
    let newerCount = 0;
    let sameCount = 0;

    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      let existing = row.id ? existingById.get(String(row.id)) : undefined;

      if (!existing && key === 'passwordCredentials') {
        const comp = `${String(row.site_name || '').trim().toLowerCase()}|${String(row.username || '').trim().toLowerCase()}|${String(row.website_url || '').trim().toLowerCase()}`;
        existing = existingByComposite.get(comp);
      }

      if (!existing) {
        newCount++;
      } else {
        const incTs = Date.parse(String(row.updated_at || row.created_at || '')) || 0;
        const curTs = Date.parse(String(existing.updated_at || existing.created_at || '')) || 0;
        if (incTs > curTs && curTs > 0) {
          newerCount++;
        } else {
          sameCount++;
        }
      }
    }

    diffs.push({
      key,
      existingCount: existingRows.length,
      incomingCount: rows.length,
      newCount,
      newerCount,
      sameCount,
    });

    totalNew += newCount;
    totalNewer += newerCount;
    totalSame += sameCount;
  }

  return {
    collections: diffs,
    totalNew,
    totalNewer,
    totalSame,
    totalChanges: totalNew + totalNewer,
  };
}

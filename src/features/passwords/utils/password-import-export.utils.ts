import type {
  ExportFormat,
  ImportSourceFormat,
  ParsedImportCredential,
  PasswordCredential,
} from '../types/passwords.types';
import { decryptVaultPayload, encryptVaultPayload } from './password-crypto.utils';
import { extractHostname } from './password-strength.utils';

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, embedded commas,
 * escaped quotes (`""`), and CRLF/LF line endings.
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function escapeCsvField(value: string): string {
  const str = value ?? '';
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const idx = headers.indexOf(candidate);
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseCsvCredentials(csvText: string): ParsedImportCredential[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const nameIdx = findColumnIndex(headers, ['name', 'title', 'account', 'service']);
  const urlIdx = findColumnIndex(headers, ['url', 'website', 'web site', 'login_uri', 'origin', 'hostname']);
  const userIdx = findColumnIndex(headers, [
    'username',
    'user name',
    'login name',
    'login_username',
    'email',
    'user',
  ]);
  const passIdx = findColumnIndex(headers, ['password', 'login_password', 'pass']);
  const noteIdx = findColumnIndex(headers, ['note', 'notes', 'comments', 'extra']);

  if (passIdx === -1) {
    throw new Error('Could not find a password column in the selected CSV file.');
  }

  const parsed: ParsedImportCredential[] = [];

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    const password = (cells[passIdx] ?? '').trim();
    if (!password) continue;

    const websiteUrl = urlIdx !== -1 ? (cells[urlIdx] ?? '').trim() : '';
    const username = userIdx !== -1 ? (cells[userIdx] ?? '').trim() : '';
    const rawName = nameIdx !== -1 ? (cells[nameIdx] ?? '').trim() : '';
    const siteName =
      rawName || extractHostname(websiteUrl) || username || `Credential ${i}`;
    const notes = noteIdx !== -1 ? (cells[noteIdx] ?? '').trim() : '';

    parsed.push({
      siteName,
      websiteUrl,
      username,
      password,
      notes,
    });
  }

  return parsed;
}

function parseBitwardenJson(jsonText: string): ParsedImportCredential[] {
  const data = JSON.parse(jsonText) as {
    items?: Array<{
      name?: string;
      notes?: string;
      login?: {
        username?: string;
        password?: string;
        uris?: Array<{ uri?: string }>;
      };
    }>;
  };

  const items = Array.isArray(data?.items) ? data.items : [];
  const parsed: ParsedImportCredential[] = [];

  for (const item of items) {
    const password = item?.login?.password ?? '';
    if (!password) continue;

    const websiteUrl = item.login?.uris?.[0]?.uri ?? '';
    const username = item.login?.username ?? '';
    const siteName =
      (item.name || '').trim() || extractHostname(websiteUrl) || username || 'Imported Login';

    parsed.push({
      siteName,
      websiteUrl,
      username,
      password,
      notes: (item.notes || '').trim(),
    });
  }

  return parsed;
}

export interface DetectedImportFormat {
  format: Exclude<ImportSourceFormat, 'auto'>;
  label: string;
}

/**
 * Automatically detects the password export format from filename, JSON envelope,
 * or CSV header signatures.
 */
export function detectImportFormat(
  fileContent: string,
  fileName: string
): DetectedImportFormat {
  const trimmed = fileContent.trim();
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith('.ovault')) {
    return { format: 'ovault', label: 'OneVault Encrypted (.ovault)' };
  }

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { format?: string; items?: unknown[] };
      if (parsed.format === 'onevault-ovault') {
        return { format: 'ovault', label: 'OneVault Encrypted (.ovault)' };
      }
      if (Array.isArray(parsed.items)) {
        return { format: 'bitwarden', label: 'Bitwarden (.json)' };
      }
    } catch {
      // Fall through to extension/CSV checks
    }
  }

  if (lowerName.endsWith('.json')) {
    return { format: 'bitwarden', label: 'Bitwarden (.json)' };
  }

  const rows = parseCsvRows(trimmed);
  const headers = rows[0]?.map((h) => h.trim().toLowerCase()) ?? [];
  const headerSet = new Set(headers);

  if (headerSet.has('login_password') || headerSet.has('login_uri')) {
    return { format: 'bitwarden', label: 'Bitwarden (.csv)' };
  }
  if (headerSet.has('httprealm') || headerSet.has('formsubmiturl') || headerSet.has('hostname')) {
    return { format: 'firefox', label: 'Firefox Lockwise (.csv)' };
  }
  if (headerSet.has('otpauth') || (headerSet.has('title') && headerSet.has('url'))) {
    return { format: 'icloud', label: 'Apple iCloud Keychain (.csv)' };
  }
  if (headerSet.has('login name') || headerSet.has('web site') || headerSet.has('account')) {
    return { format: 'keepass', label: 'KeePass (.csv)' };
  }
  if (headerSet.has('title') && headerSet.has('website')) {
    return { format: '1password', label: '1Password (.csv)' };
  }
  if (headerSet.has('name') && headerSet.has('url') && headerSet.has('note')) {
    return { format: 'google', label: 'Google / Chrome (.csv)' };
  }

  return { format: 'chrome', label: 'Browser CSV (.csv)' };
}

export async function parseImportedCredentials(
  fileContent: string,
  fileName: string,
  sourceFormat: ImportSourceFormat,
  masterPassword?: string
): Promise<ParsedImportCredential[]> {
  const trimmed = fileContent.trim();
  const lowerName = fileName.toLowerCase();
  const effectiveFormat =
    sourceFormat === 'auto'
      ? detectImportFormat(fileContent, fileName).format
      : sourceFormat;

  if (effectiveFormat === 'ovault' || lowerName.endsWith('.ovault')) {
    if (!masterPassword) {
      throw new Error('Master password is required to decrypt a .ovault archive.');
    }
    const decrypted = await decryptVaultPayload(trimmed, masterPassword);
    const payload = JSON.parse(decrypted) as {
      items?: ParsedImportCredential[];
    };
    if (!Array.isArray(payload.items)) {
      throw new Error('Decrypted .ovault archive does not contain valid credentials.');
    }
    return payload.items.map((item) => ({
      siteName: (item.siteName || '').trim() || 'Imported Login',
      websiteUrl: (item.websiteUrl || '').trim(),
      username: (item.username || '').trim(),
      password: item.password || '',
      notes: (item.notes || '').trim(),
    }));
  }

  if (lowerName.endsWith('.json') || (effectiveFormat === 'bitwarden' && trimmed.startsWith('{'))) {
    return parseBitwardenJson(trimmed);
  }

  return parseCsvCredentials(trimmed);
}

export function serializeToCsv(credentials: PasswordCredential[]): string {
  const header = ['name', 'url', 'username', 'password', 'note'].join(',');
  const lines = credentials.map((c) =>
    [
      escapeCsvField(c.siteName),
      escapeCsvField(c.websiteUrl),
      escapeCsvField(c.username),
      escapeCsvField(c.password),
      escapeCsvField(c.notes),
    ].join(',')
  );
  return [header, ...lines].join('\r\n');
}

export function serializeToBitwardenJson(credentials: PasswordCredential[]): string {
  const payload = {
    encrypted: false,
    items: credentials.map((c) => ({
      id: c.id,
      type: 1,
      name: c.siteName,
      notes: c.notes || null,
      favorite: c.isFavorite,
      login: {
        uris: c.websiteUrl ? [{ match: null, uri: c.websiteUrl }] : [],
        username: c.username || null,
        password: c.password,
      },
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export async function serializeToEncryptedOvault(
  credentials: PasswordCredential[],
  masterPassword: string
): Promise<string> {
  const plaintext = JSON.stringify({
    app: 'OneVault',
    exportedAt: new Date().toISOString(),
    count: credentials.length,
    items: credentials.map((c) => ({
      siteName: c.siteName,
      websiteUrl: c.websiteUrl,
      username: c.username,
      password: c.password,
      notes: c.notes,
    })),
  });
  return encryptVaultPayload(plaintext, masterPassword);
}

export async function exportCredentialsToFormat(
  credentials: PasswordCredential[],
  format: ExportFormat,
  masterPassword: string
): Promise<{ filename: string; content: string; mimeType: string }> {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const buildCsv = (headers: string[], mapRow: (c: PasswordCredential) => string[]) => {
    const lines = credentials.map((c) => mapRow(c).map(escapeCsvField).join(','));
    return [headers.join(','), ...lines].join('\r\n');
  };

  switch (format) {
    case 'ovault':
      return {
        filename: `onevault-passwords-${dateStamp}.ovault`,
        content: await serializeToEncryptedOvault(credentials, masterPassword),
        mimeType: 'application/json',
      };
    case 'bitwarden-json':
      return {
        filename: `onevault-bitwarden-${dateStamp}.json`,
        content: serializeToBitwardenJson(credentials),
        mimeType: 'application/json',
      };
    case 'bitwarden-csv':
      return {
        filename: `onevault-bitwarden-${dateStamp}.csv`,
        content: buildCsv(
          [
            'folder',
            'favorite',
            'type',
            'name',
            'notes',
            'fields',
            'reprompt',
            'login_uri',
            'login_username',
            'login_password',
            'login_totp',
          ],
          (c) => [
            '',
            c.isFavorite ? '1' : '',
            'login',
            c.siteName,
            c.notes,
            '',
            '0',
            c.websiteUrl,
            c.username,
            c.password,
            '',
          ]
        ),
        mimeType: 'text/csv;charset=utf-8',
      };
    case 'firefox-csv':
      return {
        filename: `onevault-firefox-${dateStamp}.csv`,
        content: buildCsv(['url', 'username', 'password', 'httpRealm', 'formActionOrigin'], (c) => [
          c.websiteUrl,
          c.username,
          c.password,
          '',
          '',
        ]),
        mimeType: 'text/csv;charset=utf-8',
      };
    case '1password-csv':
      return {
        filename: `onevault-1password-${dateStamp}.csv`,
        content: buildCsv(['Title', 'Website', 'Username', 'Password', 'Notes'], (c) => [
          c.siteName,
          c.websiteUrl,
          c.username,
          c.password,
          c.notes,
        ]),
        mimeType: 'text/csv;charset=utf-8',
      };
    case 'icloud-csv':
      return {
        filename: `onevault-icloud-${dateStamp}.csv`,
        content: buildCsv(['Title', 'URL', 'Username', 'Password', 'Notes', 'OTPAuth'], (c) => [
          c.siteName,
          c.websiteUrl,
          c.username,
          c.password,
          c.notes,
          '',
        ]),
        mimeType: 'text/csv;charset=utf-8',
      };
    case 'keepass-csv':
      return {
        filename: `onevault-keepass-${dateStamp}.csv`,
        content: buildCsv(['Account', 'Login Name', 'Password', 'Web Site', 'Comments'], (c) => [
          c.siteName,
          c.username,
          c.password,
          c.websiteUrl,
          c.notes,
        ]),
        mimeType: 'text/csv;charset=utf-8',
      };
    case 'edge-csv':
      return {
        filename: `onevault-edge-passwords-${dateStamp}.csv`,
        content: serializeToCsv(credentials),
        mimeType: 'text/csv;charset=utf-8',
      };
    case 'google-csv':
      return {
        filename: `onevault-google-passwords-${dateStamp}.csv`,
        content: serializeToCsv(credentials),
        mimeType: 'text/csv;charset=utf-8',
      };
    case 'chrome-csv':
    default:
      return {
        filename: `onevault-chrome-passwords-${dateStamp}.csv`,
        content: serializeToCsv(credentials),
        mimeType: 'text/csv;charset=utf-8',
      };
  }
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

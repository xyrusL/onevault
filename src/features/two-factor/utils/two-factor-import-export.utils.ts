import * as OTPAuth from 'otpauth';
import type {
  ParsedImportToken,
  TwoFactorTokenItem,
  TwoFactorTokenMeta,
} from '../types/two-factor.types';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function bytesToBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase64Bytes(base64Url: string): Uint8Array {
  const padded = base64Url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .replace(/\s+/g, '');
  const mod = padded.length % 4;
  const full = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  const bin = atob(full);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function readVarint(buf: Uint8Array, offset: number): [number, number] {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length) {
    const b = buf[pos++];
    result |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) break;
    shift += 7;
  }
  return [result >>> 0, pos];
}

function normalizeAlgorithm(raw?: string | number | null): 'SHA1' | 'SHA256' | 'SHA512' {
  if (typeof raw === 'number') {
    if (raw === 2) return 'SHA256';
    if (raw === 3) return 'SHA512';
    return 'SHA1';
  }
  const upper = String(raw || '').toUpperCase();
  if (upper === 'SHA256') return 'SHA256';
  if (upper === 'SHA512') return 'SHA512';
  return 'SHA1';
}

function buildParsedToken(params: {
  issuer?: string;
  label?: string;
  secret: string;
  algorithm?: 'SHA1' | 'SHA256' | 'SHA512';
  digits?: number;
  period?: number;
  note?: string;
}): ParsedImportToken | null {
  const cleanSecret = params.secret.replace(/[\s-]+/g, '').replace(/=+$/g, '').toUpperCase();
  if (!cleanSecret || !/^[A-Z2-7]+$/.test(cleanSecret)) return null;

  const issuer = (params.issuer || '').trim() || 'Unknown';
  const label = (params.label || '').trim() || 'Account';
  const algorithm = params.algorithm || 'SHA1';
  const digits = params.digits && params.digits >= 4 && params.digits <= 10 ? params.digits : 6;
  const period = params.period && params.period >= 5 && params.period <= 300 ? params.period : 30;

  try {
    const secretObj = OTPAuth.Secret.fromBase32(cleanSecret);
    const totp = new OTPAuth.TOTP({
      issuer: issuer === 'Unknown' ? undefined : issuer,
      label,
      algorithm,
      digits,
      period,
      secret: secretObj,
    });
    return {
      issuer,
      label,
      secret: secretObj.base32,
      algorithm,
      digits,
      period,
      otpauthUri: totp.toString(),
      note: params.note,
    };
  } catch {
    return null;
  }
}

/**
 * Decodes Google Authenticator `otpauth-migration://offline?data=...` protobuf payload.
 */
export function parseGoogleAuthMigrationUri(uri: string): ParsedImportToken[] {
  const url = new URL(uri.trim());
  const dataParam = url.searchParams.get('data');
  if (!dataParam) return [];

  const buf = decodeBase64Bytes(decodeURIComponent(dataParam));
  const decoder = new TextDecoder();
  const tokens: ParsedImportToken[] = [];

  let pos = 0;
  while (pos < buf.length) {
    const [tag, nextPos] = readVarint(buf, pos);
    pos = nextPos;
    const fieldNumber = tag >>> 3;
    const wireType = tag & 0x07;

    if (fieldNumber === 1 && wireType === 2) {
      const [len, start] = readVarint(buf, pos);
      const end = Math.min(start + len, buf.length);
      pos = end;

      let sub = start;
      let secretBytes: Uint8Array | null = null;
      let name = '';
      let issuer = '';
      let algoCode = 1;
      let digitsCode = 1;
      let otpType = 2;

      while (sub < end) {
        const [subTag, subNext] = readVarint(buf, sub);
        sub = subNext;
        const subField = subTag >>> 3;
        const subWire = subTag & 0x07;

        if (subWire === 2) {
          const [slen, sStart] = readVarint(buf, sub);
          const sEnd = Math.min(sStart + slen, end);
          const slice = buf.slice(sStart, sEnd);
          sub = sEnd;
          if (subField === 1) secretBytes = slice;
          else if (subField === 2) name = decoder.decode(slice);
          else if (subField === 3) issuer = decoder.decode(slice);
        } else if (subWire === 0) {
          const [val, vNext] = readVarint(buf, sub);
          sub = vNext;
          if (subField === 4) algoCode = val;
          else if (subField === 5) digitsCode = val;
          else if (subField === 6) otpType = val;
        } else {
          break;
        }
      }

      // otpType: 2 = TOTP (1 = HOTP)
      if (secretBytes && secretBytes.length > 0 && (otpType === 2 || otpType === 0)) {
        const base32Secret = bytesToBase32(secretBytes);
        let parsedIssuer = issuer.trim();
        let parsedLabel = name.trim();
        if (!parsedIssuer && parsedLabel.includes(':')) {
          const idx = parsedLabel.indexOf(':');
          parsedIssuer = parsedLabel.slice(0, idx).trim();
          parsedLabel = parsedLabel.slice(idx + 1).trim();
        } else if (
          parsedIssuer &&
          parsedLabel.toLowerCase().startsWith(`${parsedIssuer.toLowerCase()}:`)
        ) {
          parsedLabel = parsedLabel.slice(parsedIssuer.length + 1).trim();
        }
        const digits = digitsCode === 2 ? 8 : 6;
        const built = buildParsedToken({
          issuer: parsedIssuer,
          label: parsedLabel,
          secret: base32Secret,
          algorithm: normalizeAlgorithm(algoCode),
          digits,
          period: 30,
        });
        if (built) tokens.push(built);
      }
    } else if (wireType === 0) {
      const [, vNext] = readVarint(buf, pos);
      pos = vNext;
    } else if (wireType === 2) {
      const [len, sStart] = readVarint(buf, pos);
      pos = Math.min(sStart + len, buf.length);
    } else {
      break;
    }
  }

  return tokens;
}

function parseSingleOtpAuthUri(uri: string): ParsedImportToken | null {
  try {
    const parsed = OTPAuth.URI.parse(uri.trim());
    if (!(parsed instanceof OTPAuth.TOTP)) return null;
    return buildParsedToken({
      issuer: parsed.issuer,
      label: parsed.label,
      secret: parsed.secret.base32,
      algorithm: normalizeAlgorithm(parsed.algorithm),
      digits: parsed.digits,
      period: parsed.period,
    });
  } catch {
    const match = uri.match(/^otpauth:\/\/totp\/([^?]*)\?(.*)$/i);
    if (!match) return null;
    const rawPath = decodeURIComponent(match[1] || '').trim();
    const params = new URLSearchParams(match[2] || '');
    const secret = params.get('secret') || '';
    let issuer = params.get('issuer') || '';
    let label = rawPath;
    if (rawPath.includes(':')) {
      const idx = rawPath.indexOf(':');
      if (!issuer) issuer = rawPath.slice(0, idx).trim();
      label = rawPath.slice(idx + 1).trim();
    }
    return buildParsedToken({
      issuer,
      label,
      secret,
      algorithm: normalizeAlgorithm(params.get('algorithm')),
      digits: Number(params.get('digits')) || 6,
      period: Number(params.get('period')) || 30,
    });
  }
}

/**
 * Auto-detects and parses Google Authenticator migration URIs, Aegis JSON,
 * 2FAS JSON, OneVault JSON, or newline-separated `otpauth://totp/...` URIs.
 */
export function parseTwoFactorImportText(raw: string): ParsedImportToken[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // 1. Google Authenticator migration URI(s)
  if (trimmed.includes('otpauth-migration://')) {
    const lines = trimmed
      .split(/\s+/)
      .filter((line) => line.startsWith('otpauth-migration://'));
    const all: ParsedImportToken[] = [];
    for (const line of lines) {
      all.push(...parseGoogleAuthMigrationUri(line));
    }
    return all;
  }

  // 2. JSON formats (Aegis, 2FAS, OneVault)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const json = JSON.parse(trimmed) as Record<string, unknown> | unknown[];

      // Aegis Vault JSON: { db: { entries: [...] } }
      if (
        !Array.isArray(json) &&
        json.db &&
        typeof json.db === 'object' &&
        Array.isArray((json.db as { entries?: unknown[] }).entries)
      ) {
        const entries = (json.db as { entries: Array<Record<string, unknown>> }).entries;
        const out: ParsedImportToken[] = [];
        for (const entry of entries) {
          if (String(entry.type || '').toLowerCase() !== 'totp') continue;
          const info = (entry.info || {}) as Record<string, unknown>;
          const built = buildParsedToken({
            issuer: String(entry.issuer || ''),
            label: String(entry.name || ''),
            secret: String(info.secret || ''),
            algorithm: normalizeAlgorithm(String(info.algo || 'SHA1')),
            digits: Number(info.digits) || 6,
            period: Number(info.period) || 30,
            note: typeof entry.note === 'string' ? entry.note : undefined,
          });
          if (built) out.push(built);
        }
        return out;
      }

      // 2FAS JSON: { services: [...] }
      if (!Array.isArray(json) && Array.isArray(json.services)) {
        const out: ParsedImportToken[] = [];
        for (const svc of json.services as Array<Record<string, unknown>>) {
          const otp = (svc.otp || {}) as Record<string, unknown>;
          const tokenType = String(otp.tokenType || 'TOTP').toUpperCase();
          if (tokenType !== 'TOTP') continue;
          const built = buildParsedToken({
            issuer: String(otp.issuer || svc.name || ''),
            label: String(otp.account || otp.label || svc.name || ''),
            secret: String(svc.secret || ''),
            algorithm: normalizeAlgorithm(String(otp.algorithm || 'SHA1')),
            digits: Number(otp.digits) || 6,
            period: Number(otp.period) || 30,
          });
          if (built) out.push(built);
        }
        return out;
      }

      // OneVault JSON or generic array of tokens
      const list = Array.isArray(json)
        ? json
        : Array.isArray(json.tokens)
        ? json.tokens
        : [];
      const out: ParsedImportToken[] = [];
      for (const item of list as Array<Record<string, unknown>>) {
        if (typeof item.otpauthUri === 'string' && !item.secret) {
          const parsed = parseSingleOtpAuthUri(item.otpauthUri);
          if (parsed) out.push(parsed);
          continue;
        }
        const built = buildParsedToken({
          issuer: String(item.issuer || ''),
          label: String(item.label || item.account || item.name || ''),
          secret: String(item.secret || ''),
          algorithm: normalizeAlgorithm(String(item.algorithm || 'SHA1')),
          digits: Number(item.digits) || 6,
          period: Number(item.period) || 30,
          note: typeof item.note === 'string' ? item.note : undefined,
        });
        if (built) out.push(built);
      }
      return out;
    } catch {
      return [];
    }
  }

  // 3. Plain newline-separated otpauth://totp/... URIs
  const uris = trimmed.match(/otpauth:\/\/totp\/[^\s"']+/gi) ?? [];
  const out: ParsedImportToken[] = [];
  for (const uri of uris) {
    const parsed = parseSingleOtpAuthUri(uri);
    if (parsed) out.push(parsed);
  }
  return out;
}

export function exportTokensAsJson(
  tokens: TwoFactorTokenItem[],
  metaMap: Record<string, TwoFactorTokenMeta>
): string {
  return JSON.stringify(
    {
      format: 'onevault-2fa',
      version: 1,
      exportedAt: new Date().toISOString(),
      tokens: tokens.map((t) => {
        const meta = metaMap[t.id];
        return {
          issuer: meta?.issuerOverride?.trim() || t.issuer,
          label: meta?.labelOverride?.trim() || t.label,
          secret: t.secret,
          algorithm: t.algorithm,
          digits: t.digits,
          period: t.period,
          otpauthUri: t.otpauthUri,
          note: meta?.note || undefined,
        };
      }),
    },
    null,
    2
  );
}

export function exportTokensAsOtpauthUris(tokens: TwoFactorTokenItem[]): string {
  return tokens.map((t) => t.otpauthUri).join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

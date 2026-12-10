import type { Env } from '../types/env.types';
import { HttpError } from './http-error';

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const MAX_ATTEMPTS = 3;
const BASE_RETRY_MS = 350;

interface CfEnvelope<T> {
  success: boolean;
  errors: { code: number; message: string }[];
  result: T;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatReadableCfError(code: number | undefined, message: string): string {
  const lower = message.toLowerCase();
  if (code === 81057 || lower.includes('already exists') || lower.includes('identical record')) {
    return 'A DNS record with these exact settings already exists.';
  }
  if (code === 81053 || lower.includes('cname record with that host already exists')) {
    return 'A CNAME record cannot share a hostname with another record.';
  }
  if (code === 81054 || lower.includes('cannot create a cname')) {
    return 'A CNAME record cannot be created at the root domain or alongside existing records for this name.';
  }
  if (code === 1004 || lower.includes('dns validation error')) {
    return `Invalid DNS record value: ${message}`;
  }
  if (code === 10000 || lower.includes('authentication error')) {
    return 'Cloudflare authentication failed. Check the server API token.';
  }
  return message;
}

/**
 * Thin wrapper around the Cloudflare REST API with exponential backoff on 429/5xx.
 * All Cloudflare calls in this worker go through here.
 */
export async function cfFetch<T>(
  env: Env,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  if (!env.CF_API_TOKEN) {
    throw new HttpError(
      500,
      'CF_API_TOKEN is not configured. Add it to .env or run `wrangler secret put CF_API_TOKEN`.'
    );
  }

  let lastError: HttpError | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await fetch(`${CF_API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${env.CF_API_TOKEN}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });

    const isRetryableStatus = res.status === 429 || res.status >= 500;
    const body = (await res.json().catch(() => null)) as CfEnvelope<T> | null;

    if (res.ok && body && body.success) {
      return body.result;
    }

    const firstErr = body?.errors?.[0];
    const rawDetail =
      body?.errors?.map((e) => `[${e.code}] ${e.message}`).join('; ') ||
      `Cloudflare API error (${res.status})`;
    const readable = firstErr
      ? formatReadableCfError(firstErr.code, firstErr.message)
      : `Cloudflare API error (${res.status})`;

    const mappedStatus =
      res.status === 429
        ? 429
        : res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 403
          ? 400
          : 502;

    lastError = new HttpError(mappedStatus, readable, {
      code: firstErr?.code ?? res.status,
      details: rawDetail,
    });

    if (isRetryableStatus && attempt < MAX_ATTEMPTS) {
      const retryAfterSec = Number(res.headers.get('Retry-After') || '0');
      const backoffMs =
        retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 4000)
          : BASE_RETRY_MS * Math.pow(2, attempt - 1);
      await sleep(backoffMs);
      continue;
    }

    throw lastError;
  }

  throw lastError ?? new HttpError(502, 'Cloudflare API request failed.');
}

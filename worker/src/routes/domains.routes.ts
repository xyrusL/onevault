import { Hono } from 'hono';
import { HttpError } from '../lib/http-error';
import { domainsService } from '../services/domains.service';
import type {
  CreateDomainInput,
  CreateRecordInput,
  UpdateRecordInput,
} from '../types/domains.types';
import type { AppBindings } from '../types/env.types';
import type { CreateSubdomainInput } from '../types/mail.types';

export const domainsRoutes = new Hono<AppBindings>();

// Lightweight sliding-window rate limiter for DNS mutations (max 30 mutations / 60s per actor)
const mutationWindows = new Map<string, number[]>();
const MUTATION_LIMIT = 30;
const MUTATION_WINDOW_MS = 60_000;

function enforceMutationRateLimit(actor: string) {
  const now = Date.now();
  const timestamps = (mutationWindows.get(actor) || []).filter(
    (t) => now - t < MUTATION_WINDOW_MS
  );
  if (timestamps.length >= MUTATION_LIMIT) {
    throw new HttpError(
      429,
      'Too many DNS changes in a short period. Please wait a moment and try again.'
    );
  }
  timestamps.push(now);
  mutationWindows.set(actor, timestamps);
}

/**
 * GET /api/domains — lists domains.
 * If ?view=mail, returns flattened list including dedicated mail routing subdomains.
 * Otherwise returns rich DomainSummaryDto[] for domain management.
 */
domainsRoutes.get('/', async (c) => {
  const view = c.req.query('view');
  if (view === 'mail') {
    return c.json(await domainsService.list(c.env));
  }
  return c.json(await domainsService.listSummary(c.env));
});

/** GET /api/domains/changes — recent DNS audit log entries */
domainsRoutes.get('/changes', async (c) => {
  const limit = Number(c.req.query('limit') || '10');
  const zone = c.req.query('domain') || undefined;
  const entries = await domainsService.listRecentChanges(c.env, limit, zone);
  return c.json(entries);
});

/** POST /api/domains — register a new domain for web hosting & DNS */
domainsRoutes.post('/', async (c) => {
  const body = await c.req
    .json<Partial<CreateDomainInput>>()
    .catch(() => ({} as Partial<CreateDomainInput>));
  if (!body.name) {
    throw new HttpError(400, 'Domain name is required.');
  }
  const created = await domainsService.createDomain(c.env, { name: body.name });
  return c.json(created, 201);
});

/** DELETE /api/domains/:id — delete a domain and its DNS records */
domainsRoutes.delete('/:id', async (c) => {
  const idOrName = decodeURIComponent(c.req.param('id') || '');
  if (!idOrName) {
    throw new HttpError(400, 'Domain identifier is required.');
  }
  const result = await domainsService.deleteDomain(c.env, idOrName);
  return c.json(result);
});

/** GET /api/domains/:domainName/records — list normalized DNS records with cache + mail health */
domainsRoutes.get('/:domainName/records', async (c) => {
  const domainName = decodeURIComponent(c.req.param('domainName') || '');
  if (!domainName) {
    throw new HttpError(400, 'Domain name parameter is required.');
  }
  const forceRefresh = c.req.query('refresh') === '1';
  const res = await domainsService.listRecordsResponse(c.env, domainName, forceRefresh);
  return c.json(res);
});

/** GET /api/domains/:domainName/mail-health — mail health computed from cached records */
domainsRoutes.get('/:domainName/mail-health', async (c) => {
  const domainName = decodeURIComponent(c.req.param('domainName') || '');
  if (!domainName) {
    throw new HttpError(400, 'Domain name parameter is required.');
  }
  const health = await domainsService.getMailHealth(c.env, domainName);
  return c.json(health);
});

/** POST /api/domains/:domainName/records/verify-dns — public DoH propagation check */
domainsRoutes.post('/:domainName/records/verify-dns', async (c) => {
  const body = await c.req
    .json<{ name?: string; type?: string; content?: string }>()
    .catch(() => ({} as { name?: string; type?: string; content?: string }));
  if (!body.name || !body.type) {
    throw new HttpError(400, 'Record name and type are required.');
  }
  const result = await domainsService.verifyDnsPropagation(
    c.env,
    body.name,
    body.type,
    body.content
  );
  return c.json(result);
});

/** POST /api/domains/:domainName/records — create a new subdomain or DNS record */
domainsRoutes.post('/:domainName/records', async (c) => {
  const actor = c.get('userEmail') || 'admin';
  enforceMutationRateLimit(actor);
  const domainName = decodeURIComponent(c.req.param('domainName') || '');
  if (!domainName) {
    throw new HttpError(400, 'Domain name parameter is required.');
  }
  const body = await c.req
    .json<Partial<CreateRecordInput>>()
    .catch(() => ({} as Partial<CreateRecordInput>));
  if (!body.content) {
    throw new HttpError(400, 'Record content (IP or target host) is required.');
  }
  const record = await domainsService.createRecord(
    c.env,
    domainName,
    {
      subdomain: body.subdomain || '@',
      type: body.type || 'A',
      content: body.content,
      priority: body.priority !== undefined ? Number(body.priority) : undefined,
      ttl: body.ttl ?? 1,
      proxied: body.proxied !== undefined ? body.proxied : true,
      comment: body.comment,
    },
    actor
  );
  return c.json(record, 201);
});

/** PUT /api/domains/:domainName/records/:recordId — update an existing DNS record */
domainsRoutes.put('/:domainName/records/:recordId', async (c) => {
  const actor = c.get('userEmail') || 'admin';
  enforceMutationRateLimit(actor);
  const domainName = decodeURIComponent(c.req.param('domainName') || '');
  const recordId = decodeURIComponent(c.req.param('recordId') || '');
  if (!domainName || !recordId) {
    throw new HttpError(400, 'Domain name and record ID are required.');
  }
  const body = await c.req
    .json<Partial<UpdateRecordInput>>()
    .catch(() => ({} as Partial<UpdateRecordInput>));
  const updated = await domainsService.updateRecord(
    c.env,
    domainName,
    recordId,
    {
      ...body,
      priority: body.priority !== undefined ? Number(body.priority) : undefined,
    },
    actor
  );
  return c.json(updated);
});

/** DELETE /api/domains/:domainName/records/:recordId — delete a DNS record */
domainsRoutes.delete('/:domainName/records/:recordId', async (c) => {
  const actor = c.get('userEmail') || 'admin';
  enforceMutationRateLimit(actor);
  const domainName = decodeURIComponent(c.req.param('domainName') || '');
  const recordId = decodeURIComponent(c.req.param('recordId') || '');
  if (!domainName || !recordId) {
    throw new HttpError(400, 'Domain name and record ID are required.');
  }
  const result = await domainsService.deleteRecord(c.env, domainName, recordId, actor);
  return c.json(result);
});

/** POST /api/domains/subdomains — legacy email routing subdomain creation */
domainsRoutes.post('/subdomains', async (c) => {
  const body = await c.req
    .json<Partial<CreateSubdomainInput>>()
    .catch(() => ({} as Partial<CreateSubdomainInput>));
  if (!body.rootDomain || !body.subdomain) {
    throw new HttpError(400, 'Both "rootDomain" and "subdomain" are required.');
  }
  const created = await domainsService.createSubdomain(c.env, {
    rootDomain: body.rootDomain,
    subdomain: body.subdomain,
  });
  return c.json(created, 201);
});

/** DELETE /api/domains/subdomains/:fullDomain — legacy email routing subdomain deletion */
domainsRoutes.delete('/subdomains/:fullDomain', async (c) => {
  const fullDomain = decodeURIComponent(c.req.param('fullDomain') || '');
  if (!fullDomain) {
    throw new HttpError(400, 'fullDomain parameter is required.');
  }
  const result = await domainsService.deleteSubdomain(c.env, fullDomain);
  return c.json({ ok: true, ...result });
});

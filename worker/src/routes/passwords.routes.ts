import { Hono } from 'hono';
import { HttpError } from '../lib/http-error';
import { authService } from '../services/auth.service';
import { passwordsService } from '../services/passwords.service';
import type { AppBindings } from '../types/env.types';
import type {
  BulkImportPasswordsInput,
  CreatePasswordInput,
  UpdatePasswordInput,
} from '../types/passwords.types';

export const passwordsRoutes = new Hono<AppBindings>();

/** GET /api/passwords */
passwordsRoutes.get('/', async (c) => c.json(await passwordsService.list(c.env)));

/** POST /api/passwords */
passwordsRoutes.post('/', async (c) => {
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

/** PATCH /api/passwords/:id */
passwordsRoutes.patch('/:id', async (c) => {
  const body = await c.req
    .json<UpdatePasswordInput>()
    .catch(() => ({}) as UpdatePasswordInput);

  const updated = await passwordsService.update(c.env, c.req.param('id'), body);
  return c.json(updated);
});

/** DELETE /api/passwords/:id */
passwordsRoutes.delete('/:id', async (c) => {
  await passwordsService.remove(c.env, c.req.param('id'));
  return c.body(null, 204);
});

/** POST /api/passwords/import */
passwordsRoutes.post('/import', async (c) => {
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

/** POST /api/passwords/verify-export */
passwordsRoutes.post('/verify-export', async (c) => {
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

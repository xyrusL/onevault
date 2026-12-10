import { Hono } from 'hono';
import { HttpError } from '../lib/http-error';
import {
  backupService,
  type ImportConflictMode,
  type ResetVaultScope,
} from '../services/backup.service';
import type { AppBindings } from '../types/env.types';

export const backupRoutes = new Hono<AppBindings>();

/** GET /api/backup/stats - Item counts across all vault collections */
backupRoutes.get('/stats', async (c) => {
  const stats = await backupService.getVaultStats(c.env);
  return c.json(stats);
});

/** GET /api/backup/export - Complete vault bundle */
backupRoutes.get('/export', async (c) => {
  const url = new URL(c.req.url);
  const hostname = url.hostname || 'onevault.app';
  const data = await backupService.exportVault(c.env, hostname);
  return c.json(data);
});

/** POST /api/backup/import - Smart merge / skip / replace incoming vault data */
backupRoutes.post('/import', async (c) => {
  const body = await c.req
    .json<{ data?: any; collections?: any; conflictMode?: ImportConflictMode }>()
    .catch(() => ({} as { data?: any; collections?: any; conflictMode?: ImportConflictMode }));

  if (!body || (!body.data && !body.collections)) {
    throw new HttpError(400, 'Invalid import request. Missing vault collections payload.');
  }

  const conflictMode: ImportConflictMode =
    body.conflictMode === 'skip' || body.conflictMode === 'replace' ? body.conflictMode : 'merge';
  const payload = body.data || body;
  const result = await backupService.importVault(c.env, payload, conflictMode);
  return c.json(result);
});

/** POST /api/backup/reset - Danger zone vault reset */
backupRoutes.post('/reset', async (c) => {
  const email = c.get('userEmail') || c.env.ADMIN_EMAIL || 'admin@admin.com';
  const body = await c.req
    .json<{ currentPassword?: string; scope?: ResetVaultScope; confirmText?: string }>()
    .catch(() => ({} as { currentPassword?: string; scope?: ResetVaultScope; confirmText?: string }));

  const result = await backupService.resetVault(c.env, email, {
    currentPassword: body.currentPassword || '',
    scope: body.scope || 'all',
    confirmText: body.confirmText || '',
  });
  return c.json(result);
});

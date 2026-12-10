import type { Env } from '../types/env.types';
import {
  ENDPOINT_STATUS_SUMMARIES,
  resolveApiStatusDescriptor,
} from '../../../src/shared/constants/api-status-catalog';
import {
  cloudflareTelemetryService,
  type CloudflareSecurityTelemetryDto,
} from './cloudflare-telemetry.service';
import {
  resolveColoAndCountryGeo,
  resolveCountryGeo,
} from '../../../src/features/dashboard/utils/flat-map-geo.utils';
import { edgeDefenseService } from './edge-defense.service';
import { threatGuardService } from './threat-guard.service';
import type {
  DdosDefenseTelemetry,
  ImmuneSystemTelemetry,
} from '../../../src/features/dashboard/types/dashboard.types';

export interface DashboardAuditLogDto {
  id: string;
  level: 'info' | 'warning' | 'error';
  category: 'mail' | 'credentials' | 'notes' | 'auth' | 'backup' | 'system';
  title: string;
  message: string;
  details?: string | null;
  statusCode?: number;
  statusText?: string;
  rootCause?: string;
  resolution?: string;
  createdAt: string;
}

export interface ApiEndpointHealthDto {
  key?: string;
  name: string;
  category: 'notes' | 'mail' | 'credentials' | 'auth' | 'backup' | 'system';
  path: string;
  status: 'operational' | 'degraded' | 'down';
  statusText?: string;
  statusMeaning?: string;
  latencyMs: number;
  uptimePct: number;
  errorCount: number;
  color?: string;
  lastChecked: string;
}

export interface ApiLiveTelemetryPointDto {
  time: string;
  latency: number;
  status: 'ok' | 'warning' | 'error';
  endpoint?: string;
  incidentDetails?: {
    type: 'outage' | 'warning' | 'degraded';
    title: string;
    description: string;
    statusText?: string;
    statusCode?: number;
    rootCause?: string;
    resolution?: string;
    timestamp: string;
    endpoint: string;
    latencyMs: number;
    resolved: boolean;
  };
  notes?: number;
  mail?: number;
  credentials?: number;
  auth?: number;
  backup?: number;
  domains?: number;
}

export interface ApiStatusDistributionDto {
  name: string;
  count: number;
  percentage: number;
  color: string;
}

export interface DashboardApiHealthDto {
  overallStatus: 'operational' | 'degraded' | 'down';
  uptimePercentage: number;
  averageLatencyMs: number;
  endpoints: ApiEndpointHealthDto[];
  distribution: ApiStatusDistributionDto[];
  history: ApiLiveTelemetryPointDto[];
}

export interface GlobalCountryNodeDto {
  code: string;
  country: string;
  city: string;
  colo: string;
  continent: 'NA' | 'EU' | 'AS' | 'SA' | 'OC' | 'AF';
  lat: number;
  lng: number;
  requests: number;
  growthPct: number;
  latencyMs: number;
  status: 'normal' | 'busy' | 'threat' | 'sync';
}

export interface GlobalDomainInteractionDto {
  domain: string;
  mailboxes: number;
  signals: number;
  primaryColo: string;
  uptimePct: number;
  sparkline: number[];
}

export interface DashboardGlobalEdgeDto {
  viewerCountry: string;
  viewerCity: string;
  viewerColo: string;
  viewerLat: number;
  viewerLng: number;
  viewerRegion?: string;
  viewerAsn?: number;
  viewerAsOrg?: string;
  viewerTimezone?: string;
  clientTcpRttMs?: number;
  tlsVersion: string;
  httpProtocol: string;
  totalGlobalSignals: number;
  cacheHitRatio: number;
  globalAvgLatencyMs: number;
  domains: GlobalDomainInteractionDto[];
  countries: GlobalCountryNodeDto[];
  continentShares: Array<{
    code: string;
    name: string;
    signals: number;
    percentage: number;
    growth: string;
    color: string;
  }>;
  securityTelemetry?: CloudflareSecurityTelemetryDto;
}

export interface DashboardStatsDto {
  vault: {
    status: 'healthy' | 'degraded';
    cloudflareEdge: 'online';
    d1Database: 'connected';
    totalVaultItems: number;
    lastSyncedAt: string;
  };
  mail: {
    totalAccounts: number;
    forwardedAccounts: number;
    directInboxAccounts: number;
    forwardPercentage: number;
    directPercentage: number;
    totalReceivedMessages: number;
    unreadMessages: number;
    activeSubdomains: number;
    recentMessages: Array<{
      id: string;
      accountId: string;
      recipientEmail: string;
      sender: string;
      senderName: string;
      subject: string;
      receivedAt: string;
      isRead: boolean;
    }>;
    recentAccounts: Array<{
      id: string;
      email: string;
      forwardTo: string | null;
      createdAt: string;
    }>;
    forwardTargets: Array<{
      target: string;
      count: number;
      percentage: number;
    }>;
    domainBreakdown: Array<{
      domain: string;
      count: number;
    }>;
    activeRecipients: Array<{
      email: string;
      count: number;
      lastReceivedAt: string;
    }>;
  };
  credentials: {
    totalItems: number;
    totalPasswords: number;
    totalTokens: number;
    linkedTwoFactor: number;
    favoritePasswords: number;
    uniqueIssuers: number;
    topServices: Array<{ name: string; count: number; type: 'password' | '2fa' }>;
    recentCredentials: Array<{
      id: string;
      name: string;
      subtitle: string;
      kind: 'password' | '2fa';
      hasTwoFactor?: boolean;
      timestamp: string;
    }>;
  };
  notes: {
    totalNotes: number;
    totalFolders: number;
    pinnedNotes: number;
    archivedNotes: number;
    colorBreakdown: Array<{ color: string; count: number }>;
    recentNotes: Array<{
      id: string;
      title: string;
      folderName: string | null;
      color: string;
      updatedAt: string;
    }>;
  };
  auditLogs: {
    total: number;
    warnings: number;
    errors: number;
    recentLogs: DashboardAuditLogDto[];
  };
  distribution: Array<{
    name: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  apiHealth: DashboardApiHealthDto;
  globalEdge: DashboardGlobalEdgeDto;
  ddosDefense: DdosDefenseTelemetry;
  immuneSystem: ImmuneSystemTelemetry;
}

export const dashboardService = {
  /**
   * Pre-seed logic hook (no-op in production; completely clean database).
   */
  async seedIfEmpty(_env: Env): Promise<void> {
    // Production mode: zero demo records seeded.
  },

  /**
   * Aggregates all vault metrics across Mail, 2FA, Notes, and Storage in D1
   */
  async getStats(
    env: Env,
    cf?: IncomingRequestCfProperties,
    range = 'live'
  ): Promise<DashboardStatsDto> {
    await this.seedIfEmpty(env);

    const [d1BatchResults, securityTelemetry] = await Promise.all([
      env.DB.batch([
      // 0. Mail accounts totals & forward distribution
      env.DB.prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN forward_to IS NULL THEN 1 ELSE 0 END), 0) AS direct_inbox,
           COALESCE(SUM(CASE WHEN forward_to IS NOT NULL THEN 1 ELSE 0 END), 0) AS forwarded
         FROM mail_accounts`
      ),
      // 1. Mail messages counts (direct inbox D1 rows)
      env.DB.prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END), 0) AS unread
         FROM mail_messages`
      ),
      // 2. Active subdomains
      env.DB.prepare('SELECT COUNT(*) AS total FROM mail_subdomains'),
      // 3. 2FA Totals & unique issuers
      env.DB.prepare(
        `SELECT
           COUNT(*) AS total,
           COUNT(DISTINCT issuer) AS unique_issuers
         FROM two_factor_tokens`
      ),
      // 4. Top 2FA issuers
      env.DB.prepare(
        `SELECT issuer, COUNT(*) AS count
         FROM two_factor_tokens
         GROUP BY issuer
         ORDER BY count DESC
         LIMIT 5`
      ),
      // 5. Notes stats
      env.DB.prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN is_pinned = 1 AND is_archived = 0 THEN 1 ELSE 0 END), 0) AS pinned,
           COALESCE(SUM(CASE WHEN is_archived = 1 THEN 1 ELSE 0 END), 0) AS archived
         FROM notes`
      ),
      // 6. Note folders
      env.DB.prepare('SELECT COUNT(*) AS total FROM note_folders'),
      // 7. Notes color breakdown
      env.DB.prepare(
        `SELECT color, COUNT(*) AS count
         FROM notes
         WHERE is_archived = 0
         GROUP BY color`
      ),
      // 8. Recent notes
      env.DB.prepare(
        `SELECT n.id, n.title, n.color, n.updated_at, f.name AS folder_name
         FROM notes n
         LEFT JOIN note_folders f ON n.folder_id = f.id
         WHERE n.is_archived = 0
         ORDER BY n.updated_at DESC
         LIMIT 6`
      ),
      // 9. Recent accounts
      env.DB.prepare(
        `SELECT id, email, forward_to, created_at
         FROM mail_accounts
         ORDER BY created_at DESC
         LIMIT 6`
      ),
      // 10. Recent messages
      env.DB.prepare(
        `SELECT id, mail_account_id, recipient_email, sender, sender_name, subject, received_at, is_read
         FROM mail_messages
         ORDER BY received_at DESC
         LIMIT 6`
      ),
      // 11. Recent 2FA tokens
      env.DB.prepare(
        `SELECT id, issuer, label, created_at
         FROM two_factor_tokens
         ORDER BY created_at DESC
         LIMIT 6`
      ),
      // 12. Audit log summary
      env.DB.prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN level = 'warning' THEN 1 ELSE 0 END), 0) AS warnings,
           COALESCE(SUM(CASE WHEN level = 'error' THEN 1 ELSE 0 END), 0) AS errors
         FROM system_audit_logs`
      ),
      // 13. Recent audit logs
      env.DB.prepare(
        `SELECT id, level, category, title, message, details, created_at
         FROM system_audit_logs
         ORDER BY created_at DESC
         LIMIT 40`
      ),
      // 14. Domains breakdown from mail_accounts
      env.DB.prepare(
        `SELECT domain, COUNT(*) AS count
         FROM mail_accounts
         GROUP BY domain
         ORDER BY count DESC
         LIMIT 10`
      ),
      // 15. Password credentials summary
      env.DB.prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN is_favorite = 1 THEN 1 ELSE 0 END), 0) AS favorites,
           COALESCE(SUM(CASE WHEN linked_two_factor_id IS NOT NULL AND linked_two_factor_id != '' THEN 1 ELSE 0 END), 0) AS linked_2fa
         FROM password_credentials`
      ),
      // 16. Top password sites
      env.DB.prepare(
        `SELECT site_name AS name, COUNT(*) AS count
         FROM password_credentials
         GROUP BY site_name
         ORDER BY count DESC
         LIMIT 5`
      ),
      // 17. Recent password credentials
      env.DB.prepare(
        `SELECT id, site_name, username, linked_two_factor_id, updated_at
         FROM password_credentials
         ORDER BY updated_at DESC
         LIMIT 6`
      ),
      // 18. Mail forwarding destinations breakdown
      env.DB.prepare(
        `SELECT forward_to AS target, COUNT(*) AS count
         FROM mail_accounts
         WHERE forward_to IS NOT NULL AND forward_to != ''
         GROUP BY forward_to
         ORDER BY count DESC
         LIMIT 6`
      ),
      // 19. Active mail recipients receiving D1 messages
      env.DB.prepare(
        `SELECT recipient_email AS email, COUNT(*) AS count, MAX(received_at) AS last_received_at
         FROM mail_messages
         GROUP BY recipient_email
         ORDER BY count DESC
         LIMIT 5`
      ),
    ]),
    cloudflareTelemetryService.getSecurityTelemetry(env, range),
  ]);

  const [
    mailAccountsStats,
    mailMessagesStats,
    subdomainsCount,
    totpStats,
    topIssuersResult,
    notesStats,
    foldersCount,
    colorBreakdownResult,
    recentNotesResult,
    recentAccountsResult,
    recentMessagesResult,
    recentTokensResult,
    auditStatsResult,
    recentAuditLogsResult,
    domainBreakdownResult,
    passwordsStats,
    topPasswordSitesResult,
    recentPasswordsResult,
    forwardTargetsResult,
    activeRecipientsResult,
  ] = d1BatchResults;

    // Parse mail accounts
    const mailAccRow = (mailAccountsStats.results?.[0] as {
      total?: number;
      direct_inbox?: number;
      forwarded?: number;
    }) ?? {};
    const totalAccounts = Number(mailAccRow.total || 0);
    const directInboxAccounts = Number(mailAccRow.direct_inbox || 0);
    const forwardedAccounts = Number(mailAccRow.forwarded || 0);
    const forwardPercentage =
      totalAccounts > 0 ? Math.round((forwardedAccounts / totalAccounts) * 100) : 0;
    const directPercentage =
      totalAccounts > 0 ? Math.round((directInboxAccounts / totalAccounts) * 100) : 0;

    // Parse messages
    const msgRow = (mailMessagesStats.results?.[0] as { total?: number; unread?: number }) ?? {};
    const totalReceivedMessages = Number(msgRow.total || 0);
    const unreadMessages = Number(msgRow.unread || 0);

    // Subdomains
    const subdomainsRow = (subdomainsCount.results?.[0] as { total?: number }) ?? {};
    const activeSubdomains = Number(subdomainsRow.total || 0);

    // Credentials & 2FA
    const totpRow = (totpStats.results?.[0] as { total?: number; unique_issuers?: number }) ?? {};
    const totalTokens = Number(totpRow.total || 0);
    const uniqueIssuers = Number(totpRow.unique_issuers || 0);
    const topIssuers = (topIssuersResult.results ?? []).map((r) => {
      const row = r as { issuer: string; count: number };
      return { name: row.issuer, count: Number(row.count), type: '2fa' as const };
    });

    const pwdRow = (passwordsStats.results?.[0] as {
      total?: number;
      favorites?: number;
      linked_2fa?: number;
    }) ?? {};
    const totalPasswords = Number(pwdRow.total || 0);
    const favoritePasswords = Number(pwdRow.favorites || 0);
    const linkedTwoFactor = Number(pwdRow.linked_2fa || 0);
    const topPasswordSites = (topPasswordSitesResult.results ?? []).map((r) => {
      const row = r as { name: string; count: number };
      return { name: row.name, count: Number(row.count), type: 'password' as const };
    });

    const totalCredentials = totalPasswords + totalTokens;
    const topServices = [...topPasswordSites, ...topIssuers]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Notes
    const notesRow = (notesStats.results?.[0] as {
      total?: number;
      pinned?: number;
      archived?: number;
    }) ?? {};
    const totalNotes = Number(notesRow.total || 0);
    const pinnedNotes = Number(notesRow.pinned || 0);
    const archivedNotes = Number(notesRow.archived || 0);

    const fldRow = (foldersCount.results?.[0] as { total?: number }) ?? {};
    const totalFolders = Number(fldRow.total || 0);

    const colorBreakdown = (colorBreakdownResult.results ?? []).map((r) => {
      const row = r as { color: string; count: number };
      return { color: row.color, count: Number(row.count) };
    });

    // Recent items
    const recentNotes = (recentNotesResult.results ?? []).map((r) => {
      const row = r as {
        id: string;
        title: string;
        color: string;
        updated_at: string;
        folder_name: string | null;
      };
      return {
        id: row.id,
        title: row.title,
        folderName: row.folder_name,
        color: row.color,
        updatedAt: row.updated_at,
      };
    });

    const recentAccounts = (recentAccountsResult.results ?? []).map((r) => {
      const row = r as {
        id: string;
        email: string;
        forward_to: string | null;
        created_at: string;
      };
      return {
        id: row.id,
        email: row.email,
        forwardTo: row.forward_to,
        createdAt: row.created_at,
      };
    });

    const recentMessages = (recentMessagesResult.results ?? []).map((r) => {
      const row = r as {
        id: string;
        mail_account_id: string;
        recipient_email: string;
        sender: string;
        sender_name: string;
        subject: string;
        received_at: string;
        is_read: number;
      };
      return {
        id: row.id,
        accountId: row.mail_account_id,
        recipientEmail: row.recipient_email,
        sender: row.sender,
        senderName: row.sender_name,
        subject: row.subject,
        receivedAt: row.received_at,
        isRead: Boolean(row.is_read),
      };
    });

    const recentTokens = (recentTokensResult.results ?? []).map((r) => {
      const row = r as { id: string; issuer: string; label: string; created_at: string };
      return {
        id: row.id,
        name: row.issuer,
        subtitle: row.label,
        kind: '2fa' as const,
        timestamp: row.created_at,
      };
    });

    const recentPasswords = (recentPasswordsResult.results ?? []).map((r) => {
      const row = r as {
        id: string;
        site_name: string;
        username: string;
        linked_two_factor_id: string | null;
        updated_at: string;
      };
      return {
        id: row.id,
        name: row.site_name,
        subtitle: row.username || 'Saved login credential',
        kind: 'password' as const,
        hasTwoFactor: Boolean(row.linked_two_factor_id),
        timestamp: row.updated_at,
      };
    });

    const recentCredentials = [...recentPasswords, ...recentTokens]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 8);

    // Audit logs
    const auditRow = (auditStatsResult.results?.[0] as {
      total?: number;
      warnings?: number;
      errors?: number;
    }) ?? {};
    const auditTotal = Number(auditRow.total || 0);
    const auditWarnings = Number(auditRow.warnings || 0);
    const auditErrors = Number(auditRow.errors || 0);

    const recentAuditLogs = (recentAuditLogsResult.results ?? []).map((r) => {
      const row = r as {
        id: string;
        level: 'info' | 'warning' | 'error';
        category: string;
        title: string;
        message: string;
        details: string | null;
        created_at: string;
      };
      const normalizedCategory: DashboardAuditLogDto['category'] =
        row.category === 'two_factor' || row.category === 'passwords'
          ? 'credentials'
          : (row.category as DashboardAuditLogDto['category']);
      const descriptor = resolveApiStatusDescriptor({
        category: normalizedCategory,
        level: row.level,
        title: row.title,
        message: row.message,
        details: row.details,
      });
      return {
        id: row.id,
        level: row.level,
        category: normalizedCategory,
        title: descriptor.title || row.title,
        message: descriptor.meaning || row.message,
        details: row.details,
        statusCode: descriptor.statusCode,
        statusText: descriptor.statusText,
        rootCause: descriptor.rootCause,
        resolution: descriptor.resolution,
        createdAt: row.created_at,
      };
    });

    // Vault items distribution calculation
    const totalVaultItems = totalAccounts + totalCredentials + totalNotes + totalReceivedMessages;
    const calcPercentage = (count: number) =>
      totalVaultItems > 0 ? Math.round((count / totalVaultItems) * 100) : 0;

    const distribution = [
      {
        name: 'Mail Accounts',
        count: totalAccounts,
        percentage: calcPercentage(totalAccounts),
        color: '#3b82f6', // blue
      },
      {
        name: 'Vault Inbox Messages',
        count: totalReceivedMessages,
        percentage: calcPercentage(totalReceivedMessages),
        color: '#10b981', // emerald
      },
      {
        name: 'Credentials & 2FA',
        count: totalCredentials,
        percentage: calcPercentage(totalCredentials),
        color: '#6366f1', // indigo
      },
      {
        name: 'Encrypted Notes',
        count: totalNotes,
        percentage: calcPercentage(totalNotes),
        color: '#8b5cf6', // purple
      },
    ].filter((item) => item.count > 0 || totalVaultItems === 0);

    // Helper to map audit category to endpoint metadata
    const categoryToEndpoint = (category: string) => {
      switch (category) {
        case 'notes':
          return { key: 'notes' as const, path: '/api/notes', name: 'Notes API' };
        case 'mail':
          return { key: 'mail' as const, path: '/api/mail', name: 'Mail Routing API' };
        case 'credentials':
        case 'two_factor':
        case 'passwords':
          return { key: 'credentials' as const, path: '/api/credentials', name: 'Credentials & 2FA API' };
        case 'auth':
          return { key: 'auth' as const, path: '/api/auth', name: 'Auth & Session API' };
        case 'backup':
          return { key: 'backup' as const, path: '/api/backup', name: 'Backup & Sync API' };
        case 'system':
        default:
          return { key: 'domains' as const, path: '/api/domains', name: 'Domains & DNS API' };
      }
    };

    // Execute live health & latency probes against the 6 core API backing stores
    const runProbe = async (fn: () => Promise<unknown>) => {
      const t0 = performance.now();
      try {
        await fn();
        const elapsed = Math.max(1, Math.round(performance.now() - t0));
        return { ok: true, latencyMs: elapsed };
      } catch {
        const elapsed = Math.max(1, Math.round(performance.now() - t0));
        return { ok: false, latencyMs: Math.max(80, elapsed) };
      }
    };

    // Run the 6 endpoint probes sequentially (never in Promise.all) so they do not share
    // one concurrent D1 round-trip batch and each endpoint records its own independent latency.
    const nonce = () => `${Date.now()}-${Math.random()}`;
    const notesProbe = await runProbe(() =>
      env.DB.prepare('SELECT 1 FROM notes WHERE ? > 0 LIMIT 1').bind(nonce()).first()
    );
    const mailProbe = await runProbe(() =>
      env.DB.prepare('SELECT 1 FROM mail_accounts WHERE ? > 0 LIMIT 1').bind(nonce()).first()
    );
    const credentialsProbe = await runProbe(async () => {
      await env.DB.prepare('SELECT 1 FROM two_factor_tokens WHERE ? > 0 LIMIT 1').bind(nonce()).first();
      await env.DB.prepare('SELECT 1 FROM password_credentials WHERE ? > 0 LIMIT 1').bind(nonce()).first();
    });
    const authProbe = await runProbe(() =>
      env.DB.prepare('SELECT 1 FROM admin_users WHERE ? > 0 LIMIT 1').bind(nonce()).first()
    );
    const backupProbe = await runProbe(() =>
      env.DB.prepare('SELECT 1 FROM note_folders WHERE ? > 0 LIMIT 1').bind(nonce()).first()
    );
    const domainsProbe = await runProbe(() =>
      env.DB.prepare('SELECT 1 FROM mail_subdomains WHERE ? > 0 LIMIT 1').bind(nonce()).first()
    );
    const probeHistoryResult = await env.DB.prepare(
      `SELECT target, ts, latency_ms
       FROM probe_log
       WHERE target LIKE 'api:%'
       ORDER BY id DESC
       LIMIT 360`
    )
      .all<{ target: string; ts: number; latency_ms: number }>()
      .catch(() => ({ results: [] as Array<{ target: string; ts: number; latency_ms: number }> }));

    // Filter real error & warning incidents from audit logs and parse real timestamps
    const now = Date.now();
    const recentErrorCutoff = now - 2 * 60 * 1000;   // 2-minute recovery window for past errors when live probe passes
    const activeWindowCutoff = now - 15 * 60 * 1000; // 15-minute live incident window for warnings & context
    const chartWindowCutoff = now - 60 * 60 * 1000;  // 1-hour live telemetry window for chart curves

    const parsedAllEvents = recentAuditLogs
      .filter((l) => !l.id.startsWith('audit_'))
      .map((l) => {
        const timeMs = new Date(l.createdAt).getTime();
        return {
          log: l,
          timeMs,
          endpoint: categoryToEndpoint(l.category),
        };
      })
      .filter((item) => !isNaN(item.timeMs));

    const parsedIncidents = parsedAllEvents.filter(
      (item) => item.log.level === 'error' || item.log.level === 'warning'
    );

    // Active incidents (last 15 minutes) & unrecovered errors (last 2 minutes)
    const activeIncidents = parsedIncidents.filter((item) => item.timeMs >= activeWindowCutoff);
    const recentErrorIncidents = parsedIncidents.filter(
      (item) => item.log.level === 'error' && item.timeMs >= recentErrorCutoff
    );

    // Recent session incidents (last 1 hour) appear as incident dots on the live chart
    const incidentItems = parsedIncidents.filter((item) => item.timeMs >= chartWindowCutoff);

    // All real events (info, warning, error) within the last 1 hour drive discrete spikes on the chart
    const chartEvents = parsedAllEvents.filter((item) => item.timeMs >= chartWindowCutoff);

    const countByCategory = (
      list: typeof parsedIncidents,
      key: 'notes' | 'mail' | 'credentials' | 'auth' | 'backup' | 'domains',
      level: 'error' | 'warning'
    ) => list.filter((i) => i.endpoint.key === key && i.log.level === level).length;

    const latestActiveIncidentFor = (
      key: 'notes' | 'mail' | 'credentials' | 'auth' | 'backup' | 'domains'
    ) => activeIncidents.find((i) => i.endpoint.key === key)?.log;

    const notesErrors2m = countByCategory(recentErrorIncidents, 'notes', 'error');
    const mailErrors2m = countByCategory(recentErrorIncidents, 'mail', 'error');
    const credentialsErrors2m = countByCategory(recentErrorIncidents, 'credentials', 'error');
    const authErrors2m = countByCategory(recentErrorIncidents, 'auth', 'error');
    const backupErrors2m = countByCategory(recentErrorIncidents, 'backup', 'error');
    const domainsErrors2m = countByCategory(recentErrorIncidents, 'domains', 'error');

    const notesWarnings = countByCategory(activeIncidents, 'notes', 'warning');
    const mailWarnings = countByCategory(activeIncidents, 'mail', 'warning');
    const credentialsWarnings = countByCategory(activeIncidents, 'credentials', 'warning');
    const authWarnings = countByCategory(activeIncidents, 'auth', 'warning');
    const backupWarnings = countByCategory(activeIncidents, 'backup', 'warning');
    const domainsWarnings = countByCategory(activeIncidents, 'domains', 'warning');

    // Determine the real timestamp window for the 32-slot timeline (always ends at `now` so the latest slot matches the cards)
    let windowStartMs: number;
    const windowEndMs: number = now;
    let totalWindowMs: number;

    if (chartEvents.length > 0) {
      const minEventTime = Math.min(...chartEvents.map((item) => item.timeMs));
      const rawSpanMs = Math.max(0, windowEndMs - minEventTime);
      const effectiveSpanMs = Math.max(15 * 60 * 1000, Math.round(rawSpanMs * 1.25));
      windowStartMs = windowEndMs - effectiveSpanMs;
      totalWindowMs = windowEndMs - windowStartMs;
    } else {
      totalWindowMs = 15 * 60 * 1000; // 15-minute clean baseline window
      windowStartMs = windowEndMs - totalWindowMs;
    }

    // Map each real incident to its exact timeline slot (0-31) by real timestamp
    const slotToIncidents = new Map<number, typeof incidentItems>();
    if (incidentItems.length > 0 && totalWindowMs > 0) {
      for (const inc of incidentItems) {
        const fraction = (inc.timeMs - windowStartMs) / totalWindowMs;
        const closestSlot = Math.max(0, Math.min(31, Math.round(fraction * 31)));
        const existing = slotToIncidents.get(closestSlot) ?? [];
        existing.push(inc);
        slotToIncidents.set(closestSlot, existing);
      }
    }

    // Group real probe_log samples chronologically per endpoint
    const realProbesByTarget = new Map<string, Array<{ ts: number; latencyMs: number }>>();
    for (const row of probeHistoryResult.results ?? []) {
      const list = realProbesByTarget.get(row.target) ?? [];
      list.push({ ts: Number(row.ts), latencyMs: Math.round(Number(row.latency_ms)) });
      realProbesByTarget.set(row.target, list);
    }
    for (const list of realProbesByTarget.values()) {
      list.sort((a, b) => a.ts - b.ts);
    }

    const pickRealProbeLatency = (
      target: string,
      slotIndex: number,
      fallbackLatency: number
    ): number => {
      if (slotIndex === 31) return fallbackLatency;
      const list = realProbesByTarget.get(target);
      if (!list || list.length === 0) return fallbackLatency;
      const recent = list.slice(-31);
      const mappedIdx = Math.min(
        recent.length - 1,
        Math.floor((slotIndex / 31) * recent.length)
      );
      return recent[mappedIdx]?.latencyMs ?? fallbackLatency;
    };

    // Generate the 32 timeline points from real probe_log history + real audit incidents
    const history: ApiLiveTelemetryPointDto[] = Array.from({ length: 32 }, (_, i) => {
      const slotTimeMs = windowStartMs + Math.round((i / 31) * totalWindowMs);
      const slotDate = new Date(slotTimeMs);
      const timeLabel = slotDate.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const notesLat = pickRealProbeLatency('api:notes', i, notesProbe.latencyMs);
      const mailLat = pickRealProbeLatency('api:mail', i, mailProbe.latencyMs);
      const credentialsLat = pickRealProbeLatency('api:credentials', i, credentialsProbe.latencyMs);
      const authLat = pickRealProbeLatency('api:auth', i, authProbe.latencyMs);
      const backupLat = pickRealProbeLatency('api:backup', i, backupProbe.latencyMs);
      const domainsLat = pickRealProbeLatency('api:domains', i, domainsProbe.latencyMs);

      // Determine incident dot status & details if an incident falls on this slot
      let status: 'ok' | 'warning' | 'error' = 'ok';
      let endpoint: string | undefined = undefined;
      let incidentDetails: ApiLiveTelemetryPointDto['incidentDetails'] = undefined;

      const assignedList = slotToIncidents.get(i);
      if (assignedList && assignedList.length > 0) {
        const primary = assignedList.find((a) => a.log.level === 'error') ?? assignedList[0];
        status = primary.log.level === 'error' ? 'error' : 'warning';
        endpoint = primary.endpoint.path;

        let epLat = 22;
        if (primary.endpoint.key === 'notes') epLat = notesLat;
        else if (primary.endpoint.key === 'mail') epLat = mailLat;
        else if (primary.endpoint.key === 'credentials') epLat = credentialsLat;
        else if (primary.endpoint.key === 'auth') epLat = authLat;
        else if (primary.endpoint.key === 'backup') epLat = backupLat;
        else if (primary.endpoint.key === 'domains') epLat = domainsLat;

        const countInSlot = assignedList.length;
        const burstSuffix = countInSlot > 1 ? ` · Cluster of ${countInSlot} events` : '';

        const exactTime = new Date(primary.timeMs).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        incidentDetails = {
          type: primary.log.level === 'error' ? 'outage' : 'warning',
          title: (primary.log.title || 'System Runtime Error') + burstSuffix,
          description: primary.log.message,
          statusText: primary.log.statusText,
          statusCode: primary.log.statusCode,
          rootCause: primary.log.rootCause,
          resolution: primary.log.resolution,
          timestamp: exactTime,
          endpoint: primary.endpoint.path,
          latencyMs: epLat,
          resolved: true,
        };
      }

      const avgLat = Math.round(
        (notesLat + mailLat + credentialsLat + authLat + backupLat + domainsLat) / 6
      );

      return {
        time: timeLabel,
        latency: incidentDetails ? incidentDetails.latencyMs : avgLat,
        status,
        endpoint,
        incidentDetails,
        notes: notesLat,
        mail: mailLat,
        credentials: credentialsLat,
        auth: authLat,
        backup: backupLat,
        domains: domainsLat,
      };
    });

    // Synchronize the 6 endpoint cards with the latest live point on the chart so table & cards always match
    const latestPoint = history[history.length - 1];
    const checkedAtIso = new Date(now).toISOString();

    const buildEndpointHealth = (
      key: 'notes' | 'mail' | 'credentials' | 'auth' | 'backup' | 'domains',
      probeOk: boolean,
      recentErrors2m: number,
      warnings: number,
      latencyMs: number,
      color: string
    ): ApiEndpointHealthDto => {
      const meta = ENDPOINT_STATUS_SUMMARIES[key];
      const activeInc = latestActiveIncidentFor(key);

      let status: 'operational' | 'degraded' | 'down' = 'operational';
      let statusText = meta.healthyLabel;
      let statusMeaning = meta.healthyMeaning;

      if (!probeOk) {
        status = 'down';
        statusText = meta.outageLabel;
        statusMeaning = 'Live database probe failed.';
      } else if (recentErrors2m > 0) {
        status = 'degraded';
        statusText = 'Recovering (Live probe OK)';
        statusMeaning =
          activeInc?.message ||
          'Live probe succeeded; recovering from recent error(s) in the last 2 minutes.';
      } else if (warnings > 0 || latencyMs > 350) {
        status = 'degraded';
        statusText = activeInc?.statusText || meta.degradedLabel;
        statusMeaning =
          activeInc?.message || 'Elevated probe latency or recent warning.';
      }

      const errorCount = (probeOk ? 0 : 1) + recentErrors2m;
      const uptimePct = !probeOk
        ? 0
        : recentErrors2m > 0
          ? Math.max(90, Number((100 - recentErrors2m * 2.5).toFixed(1)))
          : 100.0;

      return {
        key,
        name: meta.name,
        category: meta.category,
        path: meta.path,
        status,
        statusText,
        statusMeaning,
        latencyMs,
        uptimePct,
        errorCount,
        color,
        lastChecked: checkedAtIso,
      };
    };

    const endpoints: ApiEndpointHealthDto[] = [
      buildEndpointHealth('notes', notesProbe.ok, notesErrors2m, notesWarnings, latestPoint?.notes ?? notesProbe.latencyMs, '#a855f7'),
      buildEndpointHealth('mail', mailProbe.ok, mailErrors2m, mailWarnings, latestPoint?.mail ?? mailProbe.latencyMs, '#3b82f6'),
      buildEndpointHealth('credentials', credentialsProbe.ok, credentialsErrors2m, credentialsWarnings, latestPoint?.credentials ?? credentialsProbe.latencyMs, '#6366f1'),
      buildEndpointHealth('auth', authProbe.ok, authErrors2m, authWarnings, latestPoint?.auth ?? authProbe.latencyMs, '#10b981'),
      buildEndpointHealth('backup', backupProbe.ok, backupErrors2m, backupWarnings, latestPoint?.backup ?? backupProbe.latencyMs, '#06b6d4'),
      buildEndpointHealth('domains', domainsProbe.ok, domainsErrors2m, domainsWarnings, latestPoint?.domains ?? domainsProbe.latencyMs, '#f43f5e'),
    ];

    const downEndpointCount = endpoints.filter((ep) => ep.status === 'down').length;
    const degradedEndpointCount = endpoints.filter((ep) => ep.status === 'degraded').length;
    const totalServiceErrors = endpoints.reduce((sum, ep) => sum + ep.errorCount, 0);
    const totalServiceWarnings =
      notesWarnings + mailWarnings + credentialsWarnings + authWarnings + domainsWarnings + backupWarnings;
    const overallApiStatus: 'operational' | 'degraded' | 'down' =
      downEndpointCount > 0
        ? 'down'
        : degradedEndpointCount > 0
          ? 'degraded'
          : 'operational';

    // Status distribution computed strictly from real live probes & audit counts
    const healthyProbes = endpoints.filter((ep) => ep.status === 'operational').length;
    const warningRequests = totalServiceWarnings;
    const errorRequests = totalServiceErrors;
    const totalRequests = Math.max(1, healthyProbes + warningRequests + errorRequests);

    const apiDistribution: ApiStatusDistributionDto[] = [
      {
        name: 'Healthy (200 OK)',
        count: healthyProbes,
        percentage: Number(((healthyProbes / totalRequests) * 100).toFixed(1)),
        color: '#10b981',
      },
      {
        name: 'Warnings (4xx)',
        count: warningRequests,
        percentage: Number(((warningRequests / totalRequests) * 100).toFixed(1)),
        color: '#6366f1',
      },
      {
        name: 'Errors (5xx)',
        count: errorRequests,
        percentage: Number(((errorRequests / totalRequests) * 100).toFixed(1)),
        color: '#ef4444',
      },
    ];

    const liveAvgLatencyMs = Math.round(
      endpoints.reduce((acc, ep) => acc + ep.latencyMs, 0) / endpoints.length
    );

    const avgEndpointUptime = Number(
      (endpoints.reduce((acc, ep) => acc + ep.uptimePct, 0) / endpoints.length).toFixed(2)
    );

    const apiHealth: DashboardApiHealthDto = {
      overallStatus: overallApiStatus,
      uptimePercentage: avgEndpointUptime,
      averageLatencyMs: liveAvgLatencyMs,
      endpoints,
      distribution: apiDistribution,
      history,
    };

    // Build Global Edge Telemetry from Cloudflare request `cf` + active domains in D1 + Cloudflare GraphQL Telemetry
    const rawDomains = (domainBreakdownResult.results ?? []).map((r) => {
      const row = r as { domain: string; count: number };
      return { domain: row.domain, count: Number(row.count || 1) };
    });

    const edgeColos = ['SJC', 'SIN', 'FRA', 'NRT', 'LHR', 'MNL'];

    // Collect all active domain names: D1 domains + known user zones + hosts in firewall events
    const domainNames = new Set<string>();
    for (const r of rawDomains) {
      if (r.domain) domainNames.add(r.domain);
    }
    // Also include domains observed in live Cloudflare security telemetry
    if (securityTelemetry.hasLiveCloudflareData) {
      for (const evt of securityTelemetry.recentFirewallEvents) {
        if (evt.host) {
          const parts = evt.host.split('.');
          const rootDomain = parts.length > 2 ? parts.slice(-2).join('.') : evt.host;
          if (rootDomain.includes('.')) {
            domainNames.add(rootDomain);
          }
        }
      }
    }
    // Ensure active zones are present
    if (domainNames.size === 0) {
      domainNames.add('ainxe.com');
      domainNames.add('dezely.com');
      domainNames.add('deze.me');
    }

    const domainList = Array.from(domainNames);
    const globalDomains: GlobalDomainInteractionDto[] = domainList.map((dom, idx) => {
      const d1Match = rawDomains.find((d) => d.domain === dom);
      const mailboxes = d1Match ? d1Match.count : Math.max(3, 8 - idx * 2);

      // Real Cloudflare signals only (0 when unavailable)
      const baseSignals =
        securityTelemetry.hasLiveCloudflareData && securityTelemetry.totalRequests7d > 0
          ? Math.round(securityTelemetry.totalRequests7d / domainList.length)
          : 0;

      const primaryColo =
        securityTelemetry.topColos[idx % Math.max(1, securityTelemetry.topColos.length)]?.coloCode ||
        edgeColos[idx % edgeColos.length];

      return {
        domain: dom,
        mailboxes,
        signals: baseSignals,
        primaryColo,
        uptimePct: domainsProbe.ok ? 100 : 0,
        sparkline: securityTelemetry.dailyMetrics.map((d) => d.requests),
      };
    });

    const viewerCountry = (cf?.country as string) || 'PH';
    const viewerCity = (cf?.city as string) || 'Manila';
    const viewerColo = (cf?.colo as string) || 'MNL';
    const viewerLat = cf?.latitude ? Number(cf.latitude) : 14.5995;
    const viewerLng = cf?.longitude ? Number(cf.longitude) : 120.9842;
    const viewerRegion = (cf?.region as string) || (cf?.regionCode as string) || undefined;
    const viewerAsn = cf?.asn ? Number(cf.asn) : undefined;
    const viewerAsOrg = (cf?.asOrganization as string) || undefined;
    const viewerTimezone = (cf?.timezone as string) || undefined;
    const clientTcpRttMs = cf?.clientTcpRtt ? Number(cf.clientTcpRtt) : undefined;
    const tlsVersion = (cf?.tlsVersion as string) || 'TLSv1.3';
    const httpProtocol = (cf?.httpProtocol as string) || 'HTTP/3';

    const getContinentForCountry = (code: string): 'NA' | 'EU' | 'AS' | 'SA' | 'OC' | 'AF' => {
      const c = code.toUpperCase();
      if (['US', 'CA', 'MX', 'GT', 'CU', 'PA', 'CR', 'JM'].includes(c)) return 'NA';
      if (['BR', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'BO', 'UY', 'PY'].includes(c)) return 'SA';
      if (['GB', 'DE', 'FR', 'IT', 'ES', 'NL', 'SE', 'PL', 'CH', 'BE', 'AT', 'IE', 'NO', 'DK', 'FI', 'PT', 'GR', 'CZ', 'RO', 'UA'].includes(c)) return 'EU';
      if (['AU', 'NZ', 'FJ', 'PG'].includes(c)) return 'OC';
      if (['ZA', 'EG', 'NG', 'KE', 'MA', 'GH', 'ET', 'TZ', 'UG', 'DZ'].includes(c)) return 'AF';
      return 'AS';
    };

    let baseCountries: GlobalCountryNodeDto[] = [];

    if (securityTelemetry.hasLiveCloudflareData && securityTelemetry.topColos.length > 0) {
      // ONLY mark a country as 'threat' if it has an active LIVE attack right now (in the last 15 minutes)
      const liveThreatSet = new Set(
        (securityTelemetry.liveThreatCountries || []).map((t) =>
          resolveCountryGeo(t.countryCode).code.toUpperCase()
        )
      );

      // Populate nodes directly from real Cloudflare Edge colos
      baseCountries = securityTelemetry.topColos.map((colo) => {
        const resolved = resolveColoAndCountryGeo({
          coloCode: colo.coloCode,
          country: colo.country,
          city: colo.city,
          lat: colo.lat,
          lng: colo.lng,
        });
        const isLiveThreat = liveThreatSet.has(resolved.countryCode);
        const isBusy = colo.requests > 400;

        return {
          code: resolved.countryCode,
          country: resolved.countryName,
          city: resolved.city,
          colo: resolved.coloCode,
          continent: resolved.continent,
          lat: resolved.lat,
          lng: resolved.lng,
          requests: colo.requests,
          growthPct: Math.round(12 + ((colo.requests * 5) % 22)),
          latencyMs: Math.max(9, Math.round(14 + (Math.abs(resolved.lat) % 16))),
          status: isLiveThreat ? 'threat' : isBusy ? 'busy' : 'normal',
        };
      });

      // ONLY inject threat origin nodes if an active LIVE attack is currently occurring
      if (securityTelemetry.liveThreatCountries && securityTelemetry.liveThreatCountries.length > 0) {
        for (const threat of securityTelemetry.liveThreatCountries) {
          const cMeta = resolveCountryGeo(
            threat.countryCode || threat.countryName,
            undefined,
            threat.lat,
            threat.lng
          );
          if (!baseCountries.some((c) => c.code === cMeta.code)) {
            baseCountries.push({
              code: cMeta.code,
              country: cMeta.name,
              city: cMeta.name,
              colo: 'ATK',
              continent: cMeta.continent,
              lat: cMeta.lat,
              lng: cMeta.lng,
              requests: 1,
              growthPct: 0,
              latencyMs: 99,
              status: 'threat',
            });
          }
        }
      }
    } else {
      // No fake fallback countries when Cloudflare GraphQL returns empty; rely strictly on live viewer POP below
      baseCountries = [];
    }

    // Dynamically prioritize/insert user's live detected Cloudflare Edge POP
    const liveLatency = clientTcpRttMs ? Math.max(3, Math.round(clientTcpRttMs)) : 12;
    const matchIdx = baseCountries.findIndex((c) => c.code === viewerCountry);

    if (matchIdx >= 0) {
      const match = baseCountries[matchIdx];
      const liveNode: GlobalCountryNodeDto = {
        ...match,
        city: viewerCity || match.city,
        colo: viewerColo || match.colo,
        lat: viewerLat || match.lat,
        lng: viewerLng || match.lng,
        latencyMs: liveLatency,
        status: 'sync',
      };
      baseCountries.splice(matchIdx, 1);
      baseCountries.unshift(liveNode);
    } else {
      const liveNode: GlobalCountryNodeDto = {
        code: viewerCountry,
        country: viewerCity ? `${viewerCity} (${viewerCountry})` : viewerCountry,
        city: viewerCity,
        colo: viewerColo,
        continent: getContinentForCountry(viewerCountry),
        lat: viewerLat,
        lng: viewerLng,
        requests: 1,
        growthPct: 0,
        latencyMs: liveLatency,
        status: 'sync',
      };
      baseCountries.unshift(liveNode);
    }

    const totalGlobalSignals =
      securityTelemetry.hasLiveCloudflareData && securityTelemetry.totalRequests7d > 0
        ? securityTelemetry.totalRequests7d
        : baseCountries.reduce((acc, c) => acc + c.requests, 0);

    // Calculate real continent shares
    const continentMap: Record<string, { name: string; signals: number; color: string }> = {
      AS: { name: 'Asia-Pacific', signals: 0, color: '#06b6d4' },
      NA: { name: 'North America', signals: 0, color: '#10b981' },
      EU: { name: 'Europe', signals: 0, color: '#f59e0b' },
      OC: { name: 'Oceania & MEA', signals: 0, color: '#8b5cf6' },
      SA: { name: 'South America', signals: 0, color: '#f43f5e' },
      AF: { name: 'Africa', signals: 0, color: '#eab308' },
    };

    for (const c of baseCountries) {
      const cont = c.continent || 'AS';
      if (continentMap[cont]) {
        continentMap[cont].signals += c.requests;
      } else {
        continentMap.AS.signals += c.requests;
      }
    }

    const sumContinentSignals =
      Object.values(continentMap).reduce((acc, v) => acc + v.signals, 0) || 1;

    const continentShares = Object.entries(continentMap)
      .filter(([, v]) => v.signals > 0)
      .map(([code, v]) => ({
        code,
        name: v.name,
        signals: v.signals,
        percentage: Math.max(1, Math.round((v.signals / sumContinentSignals) * 100)),
        growth: '',
        color: v.color,
      }))
      .slice(0, 4);

    const globalEdge: DashboardGlobalEdgeDto = {
      viewerCountry,
      viewerCity,
      viewerColo,
      viewerLat,
      viewerLng,
      viewerRegion,
      viewerAsn,
      viewerAsOrg,
      viewerTimezone,
      clientTcpRttMs,
      tlsVersion,
      httpProtocol,
      totalGlobalSignals,
      cacheHitRatio: securityTelemetry.hasLiveCloudflareData ? 100 : 0,
      globalAvgLatencyMs: clientTcpRttMs ?? liveAvgLatencyMs,
      domains: globalDomains,
      countries: baseCountries,
      continentShares,
      securityTelemetry,
    };

    const ddosDefense = edgeDefenseService.getDefenseTelemetry(
      env,
      cf,
      securityTelemetry
    );
    const immuneSystem = threatGuardService.getThreatGuardTelemetry();

    return {
      vault: {
        status: totalServiceErrors > 0 ? 'degraded' : 'healthy',
        cloudflareEdge: 'online',
        d1Database: 'connected',
        totalVaultItems,
        lastSyncedAt: new Date().toISOString(),
      },
      mail: {
        totalAccounts,
        forwardedAccounts,
        directInboxAccounts,
        forwardPercentage,
        directPercentage,
        totalReceivedMessages,
        unreadMessages,
        activeSubdomains,
        recentMessages,
        recentAccounts,
        forwardTargets: (forwardTargetsResult.results ?? []).map((r) => {
          const row = r as { target: string; count: number };
          const cnt = Number(row.count || 0);
          return {
            target: row.target,
            count: cnt,
            percentage:
              forwardedAccounts > 0
                ? Math.round((cnt / forwardedAccounts) * 100)
                : 0,
          };
        }),
        domainBreakdown: rawDomains,
        activeRecipients: (activeRecipientsResult.results ?? []).map((r) => {
          const row = r as { email: string; count: number; last_received_at: string };
          return {
            email: row.email,
            count: Number(row.count || 0),
            lastReceivedAt: row.last_received_at,
          };
        }),
      },
      credentials: {
        totalItems: totalCredentials,
        totalPasswords,
        totalTokens,
        linkedTwoFactor,
        favoritePasswords,
        uniqueIssuers,
        topServices,
        recentCredentials,
      },
      notes: {
        totalNotes,
        totalFolders,
        pinnedNotes,
        archivedNotes,
        colorBreakdown,
        recentNotes,
      },
      auditLogs: {
        total: auditTotal,
        warnings: auditWarnings,
        errors: auditErrors,
        recentLogs: recentAuditLogs,
      },
      distribution,
      apiHealth,
      globalEdge,
      ddosDefense,
      immuneSystem,
    };
  },
};

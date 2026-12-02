import React, { useEffect, useMemo, useState } from 'react';
import {
  Pulse,
  ShieldCheck,
  ShieldWarning,
  WarningOctagon,
  UsersThree,
} from '@phosphor-icons/react';
import type {
  ImmuneActionState,
  ImmuneActorRecord,
  ImmuneSystemTelemetry,
} from '../../types/dashboard.types';
import {
  ThreatVelocityChart,
  type ThreatVelocityDataPoint,
} from './ThreatVelocityChart';
import { ThreatIncidentModal } from './ThreatIncidentModal';

interface ThreatDefenseViewProps {
  telemetry: ImmuneSystemTelemetry;
  onTelemetryChange?: (updated: ImmuneSystemTelemetry) => void;
}

function getActionBadge(action: ImmuneActionState): {
  label: string;
  classes: string;
} {
  switch (action) {
    case 'PENETRATION_BLOCK':
      return {
        label: 'BLOCK 403',
        classes: 'border-error/40 bg-error-container/60 text-error',
      };
    case 'TEMP_QUARANTINE':
      return {
        label: 'QUARANTINE 10M',
        classes: 'border-tertiary/40 bg-on-tertiary/60 text-tertiary',
      };
    case 'RATE_LIMITED':
      return {
        label: 'RATE LIMIT 429',
        classes: 'border-secondary/40 bg-on-secondary/60 text-secondary',
      };
    case 'ALLOW':
    default:
      return {
        label: 'ALLOW',
        classes: 'border-primary/40 bg-on-primary/60 text-primary',
      };
  }
}

export const ThreatDefenseView: React.FC<ThreatDefenseViewProps> = ({
  telemetry,
}) => {
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());
  const [selectedIncident, setSelectedIncident] = useState<ImmuneActorRecord | null>(null);

  // Keep live time ticking every 30 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Compute live rolling 24-hour timeline strictly from real actors & timestamps (zero synthetic curves)
  const velocityChartData = useMemo<ThreatVelocityDataPoint[]>(() => {
    const now = currentTime.getTime();
    const sliceStepMs = 3 * 3600 * 1000;
    const windowMs = 24 * 3600 * 1000;
    const points: ThreatVelocityDataPoint[] = [];

    const legitBySlice = new Map<number, number>();
    const scansBySlice = new Map<number, number>();
    const exploitsBySlice = new Map<number, number>();
    const assignedIncidents = new Map<number, ImmuneActorRecord>();

    for (const actor of telemetry.recentActors) {
      const actorTime = new Date(actor.lastSeenAt).getTime();
      if (isNaN(actorTime) || now - actorTime > windowMs || actorTime > now + 60_000) {
        continue;
      }

      const ageMs = Math.max(0, now - actorTime);
      const sliceIndex = Math.max(0, Math.min(8, Math.round(ageMs / sliceStepMs)));
      const reqCount = Math.max(1, actor.requestCount || 0);

      if (actor.action === 'PENETRATION_BLOCK') {
        exploitsBySlice.set(sliceIndex, (exploitsBySlice.get(sliceIndex) ?? 0) + reqCount);
        assignedIncidents.set(sliceIndex, actor);
      } else if (actor.action === 'TEMP_QUARANTINE' || actor.action === 'RATE_LIMITED') {
        scansBySlice.set(sliceIndex, (scansBySlice.get(sliceIndex) ?? 0) + reqCount);
        if (!assignedIncidents.has(sliceIndex)) {
          assignedIncidents.set(sliceIndex, actor);
        }
      } else {
        legitBySlice.set(sliceIndex, (legitBySlice.get(sliceIndex) ?? 0) + reqCount);
      }
    }

    // Generate 9 time slices across the past 24 hours (every 3 hours)
    for (let i = 8; i >= 0; i--) {
      const pointTime = new Date(now - i * sliceStepMs);
      const timeStr =
        i === 0
          ? 'Now'
          : pointTime.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            });

      const legitCount =
        legitBySlice.get(i) ?? (i === 0 ? telemetry.legitimateActorsAllowed : 0);
      const scanCount = scansBySlice.get(i) ?? 0;
      const exploitCount = exploitsBySlice.get(i) ?? 0;
      const matchedActor = assignedIncidents.get(i);

      points.push({
        time: timeStr,
        timestamp: pointTime.getTime(),
        legitimate: legitCount,
        scans: scanCount,
        exploits: exploitCount,
        incident: matchedActor,
      });
    }

    return points;
  }, [currentTime, telemetry.recentActors, telemetry.legitimateActorsAllowed]);

  // Compute live threat vector breakdown strictly from real telemetry
  const threatVectorBars = useMemo(() => {
    const raw404 = telemetry.pageScansIntercepted ?? 0;
    const honeypot = telemetry.honeypotTrapsTriggered ?? 0;
    const sqli = telemetry.penetrationAttemptsBlocked ?? 0;
    const ua = telemetry.recentActors.filter((a) =>
      /scanner|user-agent|signature/i.test(a.detectionVector)
    ).length;
    const credential = telemetry.activeRateLimitedIps ?? 0;

    const total = raw404 + honeypot + sqli + ua + credential;
    const calcPct = (count: number) => (total > 0 ? Math.round((count / total) * 100) : 0);

    return [
      {
        name: '404 Route Scans',
        count: raw404,
        pct: calcPct(raw404),
        color: 'bg-tertiary',
      },
      {
        name: 'Honeypot Hits',
        count: honeypot,
        pct: calcPct(honeypot),
        color: 'bg-error',
      },
      {
        name: 'Exploit Attempts',
        count: sqli,
        pct: calcPct(sqli),
        color: 'bg-error',
      },
      {
        name: 'Scanner Agents',
        count: ua,
        pct: calcPct(ua),
        color: 'bg-tertiary',
      },
      {
        name: 'Rate-Limit Bursts',
        count: credential,
        pct: calcPct(credential),
        color: 'bg-secondary',
      },
    ];
  }, [
    telemetry.pageScansIntercepted,
    telemetry.honeypotTrapsTriggered,
    telemetry.penetrationAttemptsBlocked,
    telemetry.recentActors,
    telemetry.activeRateLimitedIps,
  ]);

  return (
    <div className="space-y-4 font-sans text-fg-primary">
      {/* Incident Detail Modal for interactive curve node clicks */}
      <ThreatIncidentModal
        isOpen={Boolean(selectedIncident)}
        onClose={() => setSelectedIncident(null)}
        incident={selectedIncident}
      />

      {/* 1. Security Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-default bg-surface-low">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-on-secondary text-secondary border border-secondary/35">
            <Pulse size={18} weight="bold" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-[15px] sm:text-base font-semibold text-fg-primary tracking-tight">
                Security
              </h2>
              {telemetry.activeQuarantinedIps > 0 || telemetry.activeRateLimitedIps > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-error-container/60 text-error text-[10px] font-mono font-semibold border border-error/40 tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-error animate-pulse" />
                  {telemetry.activeQuarantinedIps + telemetry.activeRateLimitedIps} Active Blocks
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-on-primary text-primary text-[10px] font-mono font-semibold border border-primary/35">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                  All Clear
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-fg-secondary mt-0.5 flex-wrap">
              <span>Cloudflare Edge</span>
              <span>·</span>
              <span className="tabular-nums">
                {telemetry.penetrationAttemptsBlocked} Blocked · {telemetry.pageScansIntercepted} Scans
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Real Operational Security Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="p-3.5 rounded-lg bg-surface-low border border-default flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] text-error uppercase tracking-wider">
            <span>Blocked Requests</span>
            <WarningOctagon size={14} className="text-error" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-semibold text-error mt-1 tabular-nums">
            {telemetry.penetrationAttemptsBlocked}
          </div>
          <div className="text-[10px] text-fg-muted mt-0.5 tabular-nums">
            {telemetry.honeypotTrapsTriggered} Honeypot hits
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-surface-low border border-default flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] text-tertiary uppercase tracking-wider">
            <span>Route Scans</span>
            <ShieldWarning size={14} className="text-tertiary" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-semibold text-tertiary mt-1 tabular-nums">
            {telemetry.pageScansIntercepted}
          </div>
          <div className="text-[10px] text-fg-muted mt-0.5">
            404 path probes
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-surface-low border border-default flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] text-tertiary uppercase tracking-wider">
            <span>Quarantined IPs</span>
            <ShieldWarning size={14} className="text-tertiary" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-semibold text-tertiary mt-1 tabular-nums">
            {telemetry.activeQuarantinedIps}
          </div>
          <div className="text-[10px] text-fg-muted mt-0.5">
            Temporary 403 block
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-surface-low border border-default flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] text-secondary uppercase tracking-wider">
            <span>Rate-Limited IPs</span>
            <ShieldCheck size={14} className="text-secondary" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-semibold text-secondary mt-1 tabular-nums">
            {telemetry.activeRateLimitedIps}
          </div>
          <div className="text-[10px] text-fg-muted mt-0.5">
            HTTP 429 throttled
          </div>
        </div>
      </div>

      {/* 3. Graphs Section: 24h Traffic + Threat Types */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 rounded-lg border border-default bg-surface-low p-4 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Pulse size={15} className="text-primary" />
              <h3 className="font-display text-sm font-semibold text-fg-primary tracking-tight">
                Traffic &amp; Threats (24h)
              </h3>
            </div>

            <div className="flex items-center gap-3 text-[10px] font-mono">
              <span className="inline-flex items-center gap-1.5 text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Normal
              </span>
              <span className="inline-flex items-center gap-1.5 text-tertiary">
                <span className="h-1.5 w-1.5 rounded-full bg-tertiary" /> Scans / 429
              </span>
              <span className="inline-flex items-center gap-1.5 text-error">
                <span className="h-1.5 w-1.5 rounded-full bg-error" /> Blocked (403)
              </span>
            </div>
          </div>

          <ThreatVelocityChart
            data={velocityChartData}
            onSelectIncident={(actor) => setSelectedIncident(actor)}
          />
        </div>

        {/* Right: Threat Types Breakdown */}
        <div className="rounded-lg border border-default bg-surface-low p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <WarningOctagon size={15} className="text-error" />
              <h3 className="font-display text-sm font-semibold text-fg-primary tracking-tight">
                Threat Types
              </h3>
            </div>
            <span className="text-[10px] font-mono text-fg-secondary tabular-nums">
              Total: {threatVectorBars.reduce((acc, v) => acc + v.count, 0)}
            </span>
          </div>

          <div className="space-y-2.5 pt-0.5">
            {threatVectorBars.map((v) => (
              <div key={v.name} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="truncate max-w-[75%] text-fg-secondary">{v.name}</span>
                  <span className="font-semibold text-fg-primary shrink-0 tabular-nums">{v.count} ({v.pct}%)</span>
                </div>
                <div className="h-1.5 w-full bg-surface-highest rounded-full overflow-hidden">
                  <div
                    className={`h-full ${v.color} rounded-full`}
                    style={{ width: `${v.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Recent Blocked IPs */}
      <div className="rounded-lg border border-default bg-surface-low p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-default pb-2.5 flex-wrap">
          <div className="flex items-center gap-2">
            <UsersThree size={15} weight="duotone" className="text-secondary" />
            <h3 className="font-display text-sm font-semibold text-fg-primary">
              Recent Blocked IPs
            </h3>
          </div>
          <span className="text-[11px] font-mono text-primary">
            ● Edge Protection Active
          </span>
        </div>

        <div className="space-y-1.5">
          {telemetry.recentActors.length === 0 ? (
            <div className="rounded-md border border-default bg-surface-lowest p-6 text-center space-y-1.5">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-md bg-on-primary border border-primary/40 text-primary">
                <ShieldCheck size={18} weight="duotone" />
              </div>
              <h4 className="font-display text-sm font-semibold text-fg-primary">
                No threats detected
              </h4>
              <p className="text-xs text-fg-secondary max-w-md mx-auto">
                Traffic is normal. Blocked or rate-limited IPs will appear here.
              </p>
            </div>
          ) : (
            telemetry.recentActors.map((actor) => {
              const badge = getActionBadge(actor.action);
              return (
                <div
                  key={actor.id}
                  onClick={() => setSelectedIncident(actor)}
                  className="rounded-md border border-default bg-surface-lowest p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:border-secondary/60 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex h-6 w-8 shrink-0 items-center justify-center rounded-sm border border-default bg-surface-container text-[10px] font-mono font-semibold text-fg-primary">
                      {actor.countryCode}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold font-mono text-fg-primary group-hover:text-secondary transition-colors">
                          {actor.actorIp}
                        </span>
                        <span className="text-[11px] text-fg-muted truncate">
                          · {actor.countryName} ({actor.asnOrg})
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-mono text-fg-muted">
                        <span className="text-fg-secondary font-medium">{actor.detectionVector}</span>
                        <span>·</span>
                        <span className="truncate max-w-[240px] text-secondary">
                          {actor.targetPaths.join(', ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono text-fg-muted tabular-nums">
                      Score: <strong className="text-fg-primary">{actor.riskScore}</strong>
                    </span>
                    <span
                      className={`rounded-sm border px-2 py-0.5 text-[9.5px] font-mono font-semibold whitespace-nowrap ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

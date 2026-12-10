import React, { useMemo } from 'react';
import { ClockCounterClockwise } from '@phosphor-icons/react';
import {
  HEALTH_STATES,
  computeProbeIncidents,
  fmtClock,
  fmtDuration,
  type EndpointRowItem,
  type LatencyThresholds,
} from './api-health-status.utils';
import { HealthStatusBadge } from './HealthStatusBadge';

interface RecentIncidentsCardProps {
  items: EndpointRowItem[];
  thresholds: LatencyThresholds;
  nowMs: number;
  onSelectEndpoint: (key: string) => void;
}

export const RecentIncidentsCard: React.FC<RecentIncidentsCardProps> = ({
  items,
  thresholds,
  nowMs,
  onSelectEndpoint,
}) => {
  const incidents = useMemo(() => {
    const all = items.flatMap((item) =>
      computeProbeIncidents(
        item.checks,
        item.key,
        item.endpoint.name,
        thresholds,
        nowMs
      )
    );
    return all.sort((a, b) => b.startedTs - a.startedTs);
  }, [items, thresholds, nowMs]);

  const ongoingIncidents = useMemo(
    () => incidents.filter((inc) => inc.recoveredTs === null),
    [incidents]
  );
  const ongoingCount = ongoingIncidents.length;
  const ongoingState = ongoingIncidents[0]?.toState ?? null;

  const longestMs = useMemo(
    () => (incidents.length > 0 ? Math.max(...incidents.map((inc) => inc.durationMs)) : null),
    [incidents]
  );

  return (
    <div className="h-full rounded-md border border-default bg-surface-lowest p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between min-h-[20px] shrink-0">
        <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
          <ClockCounterClockwise size={13} className="text-fg-secondary" />
          <span>Recent incidents</span>
        </span>
        <span className="font-mono text-[10px] text-fg-muted tabular-nums">
          {incidents.length}
        </span>
      </div>

      {incidents.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-4 text-center font-mono text-[11px] text-fg-muted">
          No incidents in this range
        </div>
      ) : (
        <div className="flex-1 min-h-0 max-h-[210px] overflow-y-auto divide-y divide-default pr-0.5">
          {incidents.slice(0, 12).map((inc) => (
            <button
              key={inc.id}
              type="button"
              onClick={() => onSelectEndpoint(inc.endpointKey)}
              className="w-full py-1.5 text-left hover:bg-surface-container/40 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="font-sans text-[11px] font-medium text-fg-primary truncate">
                  {inc.endpointName}
                </div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[10px] text-fg-muted">
                  <HealthStatusBadge state={inc.fromState} variant="inline" />
                  <span aria-hidden="true">→</span>
                  <HealthStatusBadge state={inc.toState} variant="inline" />
                </div>
              </div>
              <div className="text-right font-mono text-[10px] text-fg-muted tabular-nums shrink-0">
                <div>{fmtClock(inc.startedTs)}</div>
                <div>{inc.recoveredTs ? fmtDuration(inc.durationMs) : 'Ongoing'}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Footer summary row inside the card */}
      <div className="shrink-0 border-t border-default pt-2 flex items-center justify-between gap-2 font-mono text-[10px] text-fg-muted tabular-nums">
        <span>In range: <strong className="text-fg-secondary">{incidents.length}</strong></span>
        <span className="inline-flex items-center gap-1.5">
          {ongoingCount > 0 && ongoingState && (
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: HEALTH_STATES[ongoingState].hex }}
              aria-hidden="true"
            />
          )}
          <span>
            Ongoing: <strong className="text-fg-secondary">{ongoingCount}</strong>
          </span>
        </span>
        <span>Longest: <strong className="text-fg-secondary">{longestMs !== null ? fmtDuration(longestMs) : '—'}</strong></span>
      </div>
    </div>
  );
};

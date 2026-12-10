import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldSlash,
  ShieldWarning,
  X,
} from '@phosphor-icons/react';
import type { MapGeoProtectionSummary } from '../../types/dashboard.types';
import { MAP_FLOW_VISUALS } from '../../utils/map-hud.utils';

interface MapProtectionBadgeProps {
  protection: MapGeoProtectionSummary;
  pulseNonce: number;
  onOpenSecurity?: () => void;
}

export const MapProtectionBadge: React.FC<MapProtectionBadgeProps> = ({
  protection,
  pulseNonce,
  onOpenSecurity,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [flashing, setFlashing] = useState(false);
  const prevNonceRef = useRef(pulseNonce);

  useEffect(() => {
    if (pulseNonce > prevNonceRef.current) {
      prevNonceRef.current = pulseNonce;
      setFlashing(true);
      const t = window.setTimeout(() => setFlashing(false), 750);
      return () => window.clearTimeout(t);
    }
  }, [pulseNonce]);

  const isUnderAttack = protection.state === 'under_attack';
  const isCheck = protection.state === 'check_protection';

  const label = isUnderAttack
    ? 'Under attack, mitigating'
    : isCheck
      ? 'Check protection'
      : 'Protection active';

  const toneClasses = isUnderAttack
    ? 'border-error/60 bg-error-container/70 text-error'
    : isCheck
      ? 'border-tertiary/60 bg-on-tertiary/70 text-tertiary'
      : 'border-primary/50 bg-on-primary/60 text-primary';

  const handleClick = () => {
    if (onOpenSecurity) {
      onOpenSecurity();
    } else {
      setPopoverOpen((v) => !v);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleClick}
        title={protection.reason}
        className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10px] uppercase tracking-wider cursor-pointer transition-all ${toneClasses} ${
          flashing ? 'ring-2 ring-error/80' : ''
        }`}
      >
        {isUnderAttack ? (
          <ShieldWarning size={13} />
        ) : isCheck ? (
          <ShieldWarning size={13} />
        ) : (
          <ShieldCheck size={13} />
        )}
        <span className="font-semibold">{label}</span>
      </button>

      {popoverOpen && !onOpenSecurity && (
        <div className="absolute left-0 top-full mt-1.5 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-default bg-[#0a0f0d]/95 overflow-hidden">
          <div className="px-3 py-2 border-b border-subtle flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-primary font-semibold">
              Recent Firewall Events ({protection.recentEvents.length})
            </span>
            <button
              type="button"
              onClick={() => setPopoverOpen(false)}
              aria-label="Close events popover"
              className="text-fg-muted hover:text-fg-primary cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
          {protection.recentEvents.length === 0 ? (
            <div className="p-4 text-center font-mono text-[11px] text-fg-muted">
              No firewall events in this range.
            </div>
          ) : (
            <div className="divide-y divide-subtle max-h-56 overflow-y-auto">
              {protection.recentEvents.slice(0, 10).map((ev) => (
                <div
                  key={ev.id}
                  className="px-2.5 py-1.5 flex items-center justify-between gap-2 font-mono text-[10px]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: MAP_FLOW_VISUALS[ev.category].color }}
                    />
                    {ev.category === 'blocked' ? (
                      <ShieldSlash size={11} className="text-error shrink-0" />
                    ) : (
                      <ShieldWarning size={11} className="text-tertiary shrink-0" />
                    )}
                    <span className="text-fg-primary uppercase shrink-0">
                      {ev.countryCode}
                    </span>
                    <span className="text-fg-secondary truncate">{ev.host || ev.source}</span>
                  </div>
                  <span className="text-fg-muted shrink-0">
                    {new Date(ev.datetime).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

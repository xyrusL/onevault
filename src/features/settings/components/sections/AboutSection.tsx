import React from 'react';

const ABOUT_ROWS = [
  { label: 'Application', value: 'OneVault' },
  { label: 'Primary Engine', value: 'Cloudflare D1' },
  { label: 'Storage Namespace', value: 'onevault-storage' },
  { label: 'Deployment Mode', value: 'Edge Distributed' },
  { label: 'Session Lifetime', value: '7 days' },
  { label: 'Backup Encryption', value: 'AES-256-GCM · PBKDF2-SHA256' },
];

export const AboutSection: React.FC = () => {
  return (
    <div className="space-y-2.5 h-full flex flex-col">
      <div>
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-fg-muted">
          About
        </h2>
      </div>

      <div className="rounded-lg bg-surface-low border border-default overflow-hidden grid grid-cols-1 sm:grid-cols-2 gap-px bg-subtle">
        {ABOUT_ROWS.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4 px-4 py-3 text-xs bg-surface-low"
          >
            <span className="text-fg-secondary">{row.label}</span>
            <span className="font-mono font-semibold text-fg-primary text-right">
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

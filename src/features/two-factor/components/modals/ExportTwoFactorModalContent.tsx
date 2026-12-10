import React, { useState } from 'react';
import { Check, Copy, DownloadSimple, Warning } from '@phosphor-icons/react';
import type { TwoFactorTokenItem, TwoFactorTokenMeta } from '../../types/two-factor.types';
import {
  downloadTextFile,
  exportTokensAsJson,
  exportTokensAsOtpauthUris,
} from '../../utils/two-factor-import-export.utils';

interface ExportTwoFactorModalContentProps {
  tokens: TwoFactorTokenItem[];
  metaMap: Record<string, TwoFactorTokenMeta>;
  onClose: () => void;
}

export const ExportTwoFactorModalContent: React.FC<
  ExportTwoFactorModalContentProps
> = ({ tokens, metaMap, onClose }) => {
  const [format, setFormat] = useState<'json' | 'uri'>('json');
  const [copied, setCopied] = useState(false);

  const payload =
    format === 'json'
      ? exportTokensAsJson(tokens, metaMap)
      : exportTokensAsOtpauthUris(tokens);

  const handleDownload = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      downloadTextFile(`onevault-2fa-${stamp}.json`, payload, 'application/json');
    } else {
      downloadTextFile(`onevault-2fa-${stamp}.txt`, payload, 'text/plain');
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(payload).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs text-fg-primary">
        <Warning size={16} weight="fill" className="text-amber-500 shrink-0 mt-0.5" />
        <span>
          Exports contain unencrypted 2FA secrets. Store the file securely and delete it
          once imported elsewhere.
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setFormat('json')}
          className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
            format === 'json'
              ? 'border-primary bg-primary/10 text-fg-primary'
              : 'border-default bg-surface-container text-fg-secondary hover:text-fg-primary'
          }`}
        >
          <div className="font-semibold">OneVault JSON</div>
          <div className="text-[11px] text-fg-muted mt-0.5">Includes notes & metadata</div>
        </button>

        <button
          type="button"
          onClick={() => setFormat('uri')}
          className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
            format === 'uri'
              ? 'border-primary bg-primary/10 text-fg-primary'
              : 'border-default bg-surface-container text-fg-secondary hover:text-fg-primary'
          }`}
        >
          <div className="font-semibold">otpauth:// URI list</div>
          <div className="text-[11px] text-fg-muted mt-0.5">Plain text, universal</div>
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-subtle">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
        >
          {copied ? (
            <>
              <Check size={13} weight="bold" className="text-primary" />
              <span className="text-primary">Copied</span>
            </>
          ) : (
            <>
              <Copy size={13} />
              <span>Copy to clipboard</span>
            </>
          )}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <DownloadSimple size={14} weight="bold" />
            <span>Download ({tokens.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

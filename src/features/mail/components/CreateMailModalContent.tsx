import React, { useEffect, useMemo, useState } from 'react';
import {
  At,
  CaretDown,
  CaretRight,
  Check,
  CheckCircle,
  Clock,
  DiceFive,
  EnvelopeSimple,
  Globe,
  MinusCircle,
  NotePencil,
  Plus,
  SquaresFour,
  Stack,
  WarningCircle,
} from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../shared/components/forms';
import { useTheme } from '../../../theme';
import { preferencesService } from '../../settings/services/preferences.service';
import { getBrandIconCandidates } from '../../two-factor/utils/two-factor-icon.utils';
import {
  NO_FORWARD,
  type CreateMailPayload,
  type ForwardTarget,
  type MailAccountItem,
  type MailDomain,
} from '../types/mail.types';
import {
  generateRandomAliasLocalPart,
  getDomainAccent,
} from '../utils/mail-intelligence.utils';
import { AutoGrowNoteInput } from './AutoGrowNoteInput';

export type ExpiryPreset = 'never' | '24h' | '7d' | '30d';

export interface CreateMailSubmitOptions {
  copyAfter?: boolean;
  addAnother?: boolean;
  expiresPreset?: ExpiryPreset;
  createPasswordForService?: string;
  batchCount?: number;
}

interface CreateMailModalContentProps {
  domains: MailDomain[];
  accounts: MailAccountItem[];
  forwardTargets: ForwardTarget[];
  initialDomain?: string;
  onCancel: () => void;
  onCreate: (
    payload: CreateMailPayload,
    options?: CreateMailSubmitOptions
  ) => Promise<void>;
}

const SERVICE_NAMES: Array<{ value: string; label: string; domain?: string }> = [
  { value: '', label: 'None' },
  { value: 'Google', label: 'Google', domain: 'google.com' },
  { value: 'GitHub', label: 'GitHub', domain: 'github.com' },
  { value: 'Spotify', label: 'Spotify', domain: 'spotify.com' },
  { value: 'Discord', label: 'Discord', domain: 'discord.com' },
  { value: 'Amazon', label: 'Amazon', domain: 'amazon.com' },
  { value: 'Netflix', label: 'Netflix', domain: 'netflix.com' },
  { value: 'Apple', label: 'Apple', domain: 'apple.com' },
  { value: 'Microsoft', label: 'Microsoft', domain: 'microsoft.com' },
];

const ServiceSelectIcon: React.FC<{ name: string; domain?: string; isDark: boolean }> = ({
  name,
  domain,
  isDark,
}) => {
  const candidates = useMemo(
    () => (name ? getBrandIconCandidates(name, isDark, domain) : []),
    [name, isDark, domain]
  );
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [candidates]);

  if (!name) {
    return <MinusCircle size={14} className="text-fg-muted shrink-0" />;
  }

  const url = idx < candidates.length ? candidates[idx] : null;
  if (url) {
    return (
      <img
        src={url}
        alt=""
        width={14}
        height={14}
        loading="lazy"
        onError={() => setIdx((p) => p + 1)}
        className="w-3.5 h-3.5 rounded-[3px] object-contain shrink-0"
      />
    );
  }

  return (
    <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] bg-surface-high font-mono text-[9px] font-bold text-fg-secondary shrink-0">
      {name.charAt(0).toUpperCase()}
    </span>
  );
};

const EXPIRY_PILLS: Array<{ id: ExpiryPreset; label: string }> = [
  { id: 'never', label: 'Never' },
  { id: '24h', label: '24h' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
];

export const CreateMailModalContent: React.FC<CreateMailModalContentProps> = ({
  domains,
  accounts,
  forwardTargets,
  initialDomain,
  onCancel,
  onCreate,
}) => {
  const { mode } = useTheme();
  const isDark = mode === 'dark';

  const serviceOptions = useMemo<SelectOption[]>(
    () =>
      SERVICE_NAMES.map((s) => ({
        value: s.value,
        label: s.label,
        icon: <ServiceSelectIcon name={s.value} domain={s.domain} isDark={isDark} />,
      })),
    [isDark]
  );

  const domainOptions = useMemo<SelectOption[]>(() => {
    const names = domains.map((d) => d.name.toLowerCase());
    const roots = names
      .filter((n) => !names.some((o) => o !== n && n.endsWith(`.${o}`)))
      .sort();

    const ordered: string[] = [];
    for (const r of roots) {
      ordered.push(r);
      const subs = names.filter((n) => n !== r && n.endsWith(`.${r}`)).sort();
      ordered.push(...subs);
    }
    for (const n of names) {
      if (!ordered.includes(n)) ordered.push(n);
    }

    return ordered.map((name) => {
      const accent = getDomainAccent(name);
      return {
        value: name,
        label: name,
        icon: <span className={`w-2 h-2 rounded-full ${accent.dot}`} />,
        badge: accent.isSubdomain ? 'Subdomain' : 'Root',
      };
    });
  }, [domains]);

  const [selectedDomain, setSelectedDomain] = useState(
    () => initialDomain || domains[0]?.name || ''
  );
  const [localPart, setLocalPart] = useState('');
  const [service, setService] = useState('');
  const [createPasswordToo, setCreatePasswordToo] = useState(false);

  const [forwardTo, setForwardTo] = useState(() => {
    const preferred = preferencesService.getPreferences().defaultForwardTarget;
    if (preferred === NO_FORWARD) return NO_FORWARD;
    if (preferred && forwardTargets.some((t) => t.email === preferred)) {
      return preferred;
    }
    return forwardTargets[0]?.email || NO_FORWARD;
  });
  const [expiresPreset, setExpiresPreset] = useState<ExpiryPreset>('never');
  const [note, setNote] = useState('');
  const [showBatch, setShowBatch] = useState(false);
  const [batchCount, setBatchCount] = useState(3);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const forwardOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = forwardTargets.map((t) => ({
      value: t.email,
      label: t.email,
    }));
    opts.push({
      value: NO_FORWARD,
      label: 'Vault Inbox',
    });
    return opts;
  }, [forwardTargets]);

  const selectedAccent = getDomainAccent(selectedDomain);
  const cleanLocal = localPart.trim().toLowerCase();
  const fullEmail =
    cleanLocal && selectedDomain ? `${cleanLocal}@${selectedDomain}` : '';
  const isValidLocal = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/.test(cleanLocal);

  const alreadyExists = useMemo(
    () =>
      Boolean(
        fullEmail &&
          accounts.some((a) => a.email.toLowerCase() === fullEmail.toLowerCase())
      ),
    [fullEmail, accounts]
  );

  const canSubmit = Boolean(
    cleanLocal && selectedDomain && isValidLocal && !alreadyExists && !isSubmitting
  );

  const handleSubmit = async (opts: CreateMailSubmitOptions) => {
    if (!canSubmit) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const combinedNote = service
        ? note.trim()
          ? `${service} · ${note.trim()}`
          : service
        : note.trim();

      await onCreate(
        {
          localPart: cleanLocal,
          domain: selectedDomain,
          forwardTo,
          note: combinedNote || undefined,
        },
        {
          ...opts,
          expiresPreset,
          createPasswordForService:
            createPasswordToo && service ? service : undefined,
          batchCount: showBatch ? Math.max(2, Math.min(10, batchCount)) : undefined,
        }
      );

      if (opts.addAnother) {
        setLocalPart('');
        setNote('');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to create alias.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit({});
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          void handleSubmit({ copyAfter: true });
        }
      }}
      className="space-y-2.5"
    >
      {/* 1. Domain */}
      <div className="space-y-1">
        <label className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
          <Globe size={12} className="text-fg-muted shrink-0" />
          <span>Domain</span>
        </label>
        <CustomSelect
          value={selectedDomain}
          onChange={setSelectedDomain}
          options={domainOptions}
          compact
        />
      </div>

      {/* 2. Alias Name + Random + Live Preview */}
      <div className="space-y-1">
        <label className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
          <At size={12} className="text-fg-muted shrink-0" />
          <span>Alias Name</span>
        </label>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={localPart}
            onChange={(e) => setLocalPart(e.target.value)}
            placeholder="alias-name"
            autoFocus
            className="flex-1 min-w-0 h-[34px] rounded-md border border-default bg-surface-container px-2.5 font-mono text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setLocalPart(generateRandomAliasLocalPart())}
            className="inline-flex items-center gap-1.5 h-[34px] rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 text-xs font-semibold text-fg-primary shrink-0 cursor-pointer"
          >
            <DiceFive size={14} weight="duotone" className="text-primary" />
            <span>Random</span>
          </button>
        </div>

        {cleanLocal.length > 0 && (
          <div className="mt-1.5 font-mono text-[11px] flex items-center justify-between gap-3 rounded-md bg-surface-container border border-subtle px-2.5 py-1.5">
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${selectedAccent.dot}`} />
              <span className="truncate">
                <span className="text-fg-primary font-semibold">{cleanLocal}</span>
                <span className={selectedAccent.text}>@{selectedDomain}</span>
              </span>
            </span>
            {!isValidLocal ? (
              <span className="inline-flex items-center gap-1.5 text-[10px] text-tertiary shrink-0">
                <WarningCircle size={10} weight="fill" />
                <span>Invalid chars</span>
              </span>
            ) : alreadyExists ? (
              <span className="inline-flex items-center gap-1.5 text-[10px] text-error shrink-0">
                <WarningCircle size={10} weight="fill" />
                <span>Exists</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[10px] text-primary shrink-0">
                <CheckCircle size={10} weight="fill" />
                <span>Available</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* 3. Service + Forward To on One Line */}
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
              <SquaresFour size={12} className="text-fg-muted shrink-0" />
              <span>Service</span>
            </label>
            <CustomSelect
              value={service}
              onChange={setService}
              options={serviceOptions}
              compact
            />
          </div>

          <div className="space-y-1">
            <label className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
              <EnvelopeSimple size={12} className="text-fg-muted shrink-0" />
              <span>Forward to</span>
            </label>
            <CustomSelect
              value={forwardTo}
              onChange={setForwardTo}
              options={forwardOptions}
              compact
            />
          </div>
        </div>

        {service && (
          <label className="flex items-center gap-2 text-xs text-fg-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={createPasswordToo}
              onChange={(e) => setCreatePasswordToo(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-default accent-primary"
            />
            <span>Also create a password entry for {service} using this alias</span>
          </label>
        )}
      </div>

      {/* 4. Expires Segmented Control */}
      <div className="space-y-1">
        <label className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
          <Clock size={12} className="text-fg-muted shrink-0" />
          <span>Expires</span>
        </label>
        <div className="grid grid-cols-4 h-[34px] items-center rounded-md border border-default bg-surface-container p-0.5 divide-x divide-subtle">
          {EXPIRY_PILLS.map((p) => {
            const isSelected = expiresPreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setExpiresPreset(p.id)}
                className={`h-full rounded-sm font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-primary/15 text-primary'
                    : 'text-fg-secondary hover:text-fg-primary'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Note + Collapsible Batch */}
      <div className="space-y-2">
        <AutoGrowNoteInput
          label="Note (optional)"
          icon={<NotePencil size={13} />}
          value={note}
          onChange={setNote}
          placeholder="Why do you need this email? e.g. Spotify billing"
          compact
        />

        <div className="rounded-md border border-default bg-surface-container overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBatch((b) => !b)}
            className="w-full h-[34px] px-2.5 flex items-center gap-2 text-xs font-medium text-fg-secondary hover:text-fg-primary hover:bg-surface-high/60 cursor-pointer transition-colors"
          >
            {showBatch ? <CaretDown size={11} /> : <CaretRight size={11} />}
            <Stack size={13} className="text-fg-muted" />
            <span>Create multiple aliases at once</span>
          </button>

          {showBatch && (
            <div className="border-t border-subtle px-3 py-2 flex items-center gap-2 text-xs">
              <span className="text-fg-secondary">Count:</span>
              <input
                type="number"
                min={2}
                max={10}
                value={batchCount}
                onChange={(e) => setBatchCount(Number(e.target.value) || 2)}
                className="w-16 rounded border border-default bg-surface-low px-2 py-1 font-mono text-xs text-fg-primary"
              />
              <span className="font-mono text-[11px] text-fg-muted truncate">
                {cleanLocal ? `${cleanLocal}-1 … ${cleanLocal}-${batchCount}` : 'prefix-1 … prefix-N'}
              </span>
            </div>
          )}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-md border border-error/40 bg-error-container/50 px-3 py-2 text-xs text-error"
        >
          {errorMessage}
        </div>
      )}

      {/* Footer Actions */}
      <div className="-mx-3 -mb-3 mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--modal-border)] bg-[var(--modal-footer-bg)] px-4 py-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-secondary cursor-pointer"
        >
          Cancel
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleSubmit({ addAnother: true })}
            className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus size={12} weight="bold" />
            <span>Another</span>
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check size={12} weight="bold" />
            <span>{isSubmitting ? 'Creating...' : 'Create'}</span>
          </button>
        </div>
      </div>
    </form>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, MagnifyingGlass, Plus, Question, X } from '@phosphor-icons/react';
import { useTheme } from '../../../theme';
import { getBrandIconCandidates } from '../../two-factor/utils/two-factor-icon.utils';
import {
  getAllKnownServiceNames,
  type CustomServiceDef,
  type ResolvedServiceTag,
  type UserServiceRule,
} from '../utils/mail-service-rules.utils';

interface ServiceTagChipWithPopoverProps {
  tag: ResolvedServiceTag;
  extraCount?: number;
  matchTarget: { type: 'sender' | 'account'; value: string };
  customServices: CustomServiceDef[];
  onSaveRule: (rule: UserServiceRule) => void;
  onCreateCustomService: (def: CustomServiceDef) => void;
}

export const ServiceTagChipWithPopover: React.FC<ServiceTagChipWithPopoverProps> = ({
  tag,
  extraCount = 0,
  matchTarget,
  customServices,
  onSaveRule,
  onCreateCustomService,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isChanging, setIsChanging] = useState(tag.state === 'unknown');
  const [search, setSearch] = useState('');
  const [alwaysApply, setAlwaysApply] = useState(true);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customDomain, setCustomDomain] = useState(tag.senderDomain || tag.domain || '');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [isOpen]);

  const allServices = useMemo(
    () => getAllKnownServiceNames(customServices),
    [customServices]
  );

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allServices;
    return allServices.filter((s) => s.toLowerCase().includes(q));
  }, [allServices, search]);

  const applyService = (serviceName: string, domain?: string) => {
    if (alwaysApply || matchTarget.type === 'account') {
      onSaveRule({
        id: `rule_${Date.now()}`,
        matchType: matchTarget.type,
        matchValue: matchTarget.value,
        serviceName,
        domain: domain || tag.senderDomain || tag.domain,
      });
    }
    setIsOpen(false);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    const cleanName = customName.trim();
    const cleanDom = customDomain.trim().toLowerCase();
    onCreateCustomService({ name: cleanName, domain: cleanDom });
    applyService(cleanName, cleanDom);
    setShowCustomForm(false);
    setCustomName('');
  };

  const chipStyle =
    tag.state === 'confirmed'
      ? 'border-solid border-primary/40 bg-on-primary/40 text-fg-primary'
      : tag.state === 'detected'
        ? 'border-solid border-default bg-surface-container text-fg-primary'
        : tag.state === 'guessed'
          ? 'border-dashed border-tertiary/60 bg-on-tertiary/20 text-tertiary'
          : 'border-solid border-default bg-surface-lowest text-fg-muted';

  const { mode } = useTheme();
  const isDark = mode === 'dark';

  const iconCandidates = useMemo(
    () =>
      tag.state === 'unknown'
        ? []
        : getBrandIconCandidates(tag.name, isDark, tag.domain || tag.senderDomain),
    [tag.name, tag.state, tag.domain, tag.senderDomain, isDark]
  );
  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [iconCandidates]);

  const currentIconUrl =
    candidateIdx < iconCandidates.length ? iconCandidates[candidateIdx] : null;

  const initialLetter = (tag.name || '?').charAt(0).toUpperCase();

  return (
    <div
      ref={rootRef}
      onClick={(e) => e.stopPropagation()}
      className="relative inline-flex items-center shrink-0"
    >
      <button
        type="button"
        onClick={() => {
          setIsChanging(tag.state === 'unknown');
          setIsOpen((prev) => !prev);
        }}
        title={
          tag.state === 'confirmed'
            ? `${tag.name} (Confirmed · click to change)`
            : tag.state === 'detected'
              ? `${tag.name} (Detected · Not right?)`
              : tag.state === 'guessed'
                ? `${tag.name}? (Guessed · click to confirm)`
                : `${tag.name} (Unknown · Name this service)`
        }
        className={`inline-flex items-center gap-1 rounded border font-mono text-[10px] font-semibold transition-colors cursor-pointer hover:border-strong ${
          currentIconUrl ? 'p-1' : 'px-1.5 py-0.5'
        } ${chipStyle}`}
      >
        {currentIconUrl ? (
          <img
            src={currentIconUrl}
            alt={tag.name}
            width={14}
            height={14}
            loading="lazy"
            onError={() => setCandidateIdx((p) => p + 1)}
            className="w-3.5 h-3.5 rounded-[3px] object-contain shrink-0"
          />
        ) : (
          <>
            <span
              className={`w-3.5 h-3.5 rounded-sm flex items-center justify-center text-[9px] font-bold shrink-0 ${
                tag.state === 'unknown'
                  ? 'bg-surface-high text-fg-secondary'
                  : tag.state === 'guessed'
                    ? 'bg-tertiary/20 text-tertiary'
                    : 'bg-primary/20 text-primary'
              }`}
            >
              {initialLetter}
            </span>
            <span className="truncate max-w-[90px]">{tag.name}</span>
          </>
        )}
        {tag.state === 'guessed' && <Question size={10} weight="bold" />}
        {extraCount > 0 && (
          <span className="text-[9px] text-fg-muted font-normal">+{extraCount}</span>
        )}
      </button>

      {isOpen && (
        <div className="ov-dropdown-menu absolute left-0 top-full mt-1 z-50 w-64 rounded-lg border border-default bg-surface-low p-2.5 shadow-card space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-xs font-semibold text-fg-primary truncate">
              {tag.state === 'unknown'
                ? 'Name this service'
                : `Is this ${tag.name}?`}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-fg-muted hover:text-fg-primary cursor-pointer"
            >
              <X size={12} weight="bold" />
            </button>
          </div>

          {!isChanging && tag.state !== 'unknown' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyService(tag.name, tag.domain)}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-primary hover:bg-primary-container text-on-primary px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Check size={12} weight="bold" />
                <span>Yes</span>
              </button>
              <button
                type="button"
                onClick={() => setIsChanging(true)}
                className="flex-1 rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 py-1 text-xs font-semibold text-fg-primary cursor-pointer"
              >
                Change…
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {!showCustomForm ? (
                <>
                  <div className="relative">
                    <MagnifyingGlass
                      size={12}
                      className="text-fg-muted absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search service..."
                      autoFocus
                      className="w-full pl-7 pr-2 py-1 rounded border border-default bg-surface-lowest text-xs text-fg-primary focus:border-focus focus:outline-none"
                    />
                  </div>

                  <div className="max-h-36 overflow-y-auto divide-y divide-subtle rounded border border-subtle bg-surface-lowest">
                    {filteredServices.slice(0, 20).map((svc) => (
                      <button
                        key={svc}
                        type="button"
                        onClick={() => applyService(svc)}
                        className="w-full px-2.5 py-1.5 text-left text-xs text-fg-primary hover:bg-surface-container cursor-pointer flex items-center justify-between"
                      >
                        <span>{svc}</span>
                        {svc.toLowerCase() === tag.name.toLowerCase() && (
                          <Check size={11} className="text-primary" />
                        )}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowCustomForm(true)}
                    className="w-full inline-flex items-center justify-center gap-1 rounded border border-dashed border-default hover:bg-surface-container py-1 text-[11px] font-semibold text-secondary cursor-pointer"
                  >
                    <Plus size={11} weight="bold" />
                    <span>Create custom service</span>
                  </button>
                </>
              ) : (
                <form onSubmit={handleCreateCustom} className="space-y-1.5">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Service name (e.g. Acme)"
                    autoFocus
                    className="w-full rounded border border-default bg-surface-lowest px-2 py-1 text-xs text-fg-primary"
                  />
                  <input
                    type="text"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    placeholder="Sender domain (e.g. acme.com)"
                    className="w-full rounded border border-default bg-surface-lowest px-2 py-1 font-mono text-[11px] text-fg-primary"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowCustomForm(false)}
                      className="px-2 py-1 text-[11px] text-fg-secondary cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={!customName.trim()}
                      className="rounded bg-primary text-on-primary px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Persistent Zero-Knowledge Sender Rule Checkbox */}
          <button
            type="button"
            role="checkbox"
            aria-checked={alwaysApply}
            onClick={() => setAlwaysApply((v) => !v)}
            className="w-full flex items-start gap-2 pt-2 border-t border-subtle text-[10px] text-fg-secondary text-left cursor-pointer"
          >
            <span
              className={`mt-0.5 w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center transition-colors shrink-0 ${
                alwaysApply
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-default bg-surface-lowest'
              }`}
            >
              {alwaysApply && <Check size={9} weight="bold" />}
            </span>
            <span>Always label mail from this sender this way</span>
          </button>
        </div>
      )}
    </div>
  );
};

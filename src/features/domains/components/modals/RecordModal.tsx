import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CircleNotch,
  Copy,
  Lock,
  PencilSimple,
  Plus,
  Warning,
} from '@phosphor-icons/react';
import { ApiError } from '../../../../shared/services/api-client.service';
import { CustomSelect } from '../../../../shared/components/forms';
import { BaseModal } from '../../../../shared/components/modals';
import { getDomainsThemeVars } from '../../config/domains-theme.tokens';
import {
  RECORD_TEMPLATES,
  RECORD_TYPE_DESCRIPTIONS,
  type RecordTemplate,
} from '../../config/record-templates.config';
import type {
  CreateRecordPayload,
  DnsRecordType,
  DomainItem,
  DomainRecordItem,
  UpdateRecordPayload,
} from '../../types/domains.types';
import { validateDnsRecord } from '../../utils/dns-validation.utils';
import { ManagedBadge, RecordTypeBadge } from '../shared/HudPrimitives';

export type RecordModalMode = 'add' | 'edit' | 'view';

export interface RecordModalPrefill {
  templateId?: RecordTemplate['id'];
  subdomain?: string;
  type?: DnsRecordType;
  content?: string;
  priority?: number;
  proxied?: boolean;
  ttl?: number;
  comment?: string;
}

interface RecordModalProps {
  isOpen: boolean;
  mode: RecordModalMode;
  domain: DomainItem | null;
  allDomains?: DomainItem[];
  recordsByDomain?: Record<string, DomainRecordItem[]>;
  record?: DomainRecordItem | null;
  prefill?: RecordModalPrefill | null;
  existingRecords: DomainRecordItem[];
  onClose: () => void;
  onCreate: (domainName: string, payload: CreateRecordPayload) => Promise<void>;
  onUpdate: (domainName: string, recordId: string, payload: UpdateRecordPayload) => Promise<void>;
  onRequestDelete?: (record: DomainRecordItem) => void;
}

const LAST_TYPE_STORAGE_KEY = 'onevault.domains.lastType';
const MODAL_SELECT_TRIGGER_CLASS =
  '!rounded-sm !border-[var(--dom-border)] !bg-[var(--dom-canvas)] hover:!border-[var(--dom-accent)] !text-[var(--dom-text-primary)]';

function readLastUsedType(): DnsRecordType {
  try {
    const val = localStorage.getItem(LAST_TYPE_STORAGE_KEY);
    return (val as DnsRecordType) || 'A';
  } catch {
    return 'A';
  }
}

const RECORD_TYPE_OPTIONS: Array<{ value: DnsRecordType; label: string; description: string }> = [
  { value: 'A', label: 'A', description: RECORD_TYPE_DESCRIPTIONS.A },
  { value: 'AAAA', label: 'AAAA', description: RECORD_TYPE_DESCRIPTIONS.AAAA },
  { value: 'CNAME', label: 'CNAME', description: RECORD_TYPE_DESCRIPTIONS.CNAME },
  { value: 'MX', label: 'MX', description: RECORD_TYPE_DESCRIPTIONS.MX },
  { value: 'TXT', label: 'TXT', description: RECORD_TYPE_DESCRIPTIONS.TXT },
  { value: 'NS', label: 'NS', description: RECORD_TYPE_DESCRIPTIONS.NS },
  { value: 'SRV', label: 'SRV', description: RECORD_TYPE_DESCRIPTIONS.SRV },
  { value: 'CAA', label: 'CAA', description: RECORD_TYPE_DESCRIPTIONS.CAA },
];

const TTL_OPTIONS = [
  { value: '1', label: 'Auto' },
  { value: '120', label: '2 min' },
  { value: '300', label: '5 min' },
  { value: '900', label: '15 min' },
  { value: '3600', label: '1 hr' },
  { value: '86400', label: '1 day' },
];

export const RecordModal: React.FC<RecordModalProps> = ({
  isOpen,
  mode,
  domain,
  allDomains = [],
  recordsByDomain,
  record,
  prefill,
  existingRecords,
  onClose,
  onCreate,
  onUpdate,
  onRequestDelete,
}) => {
  const [selectedTargetDomain, setSelectedTargetDomain] = useState<string>(
    () => domain?.name || allDomains[0]?.name || ''
  );
  const domainName =
    mode === 'add'
      ? selectedTargetDomain || domain?.name || allDomains[0]?.name || ''
      : record?.domainName || domain?.name || '';
  const themeVars = useMemo(() => getDomainsThemeVars(), []);

  const [type, setType] = useState<DnsRecordType>('A');
  const [subdomain, setSubdomain] = useState('@');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<string>('10');
  const [proxied, setProxied] = useState(true);
  const [ttl, setTtl] = useState<number>(1);
  const [comment, setComment] = useState('');
  const [templateHint, setTemplateHint] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ message: string; details?: string } | null>(null);
  const [showErrorDetails, setShowErrorDetails] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [touchedFields, setTouchedFields] = useState<Set<string>>(new Set());

  const markTouched = (field: string) => {
    setTouchedFields((prev) => {
      if (prev.has(field)) return prev;
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  };

  const firstInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSaveError(null);
    setShowErrorDetails(false);
    setConfirmDiscardOpen(false);
    setTemplateHint(null);
    setTouchedFields(new Set());

    if ((mode === 'edit' || mode === 'view') && record) {
      setSelectedTargetDomain(record.domainName);
      setType(record.type);
      setSubdomain(record.subdomain || '@');
      setContent(record.content || '');
      setPriority(String(record.priority ?? 10));
      setProxied(Boolean(record.proxied));
      setTtl(record.ttl || 1);
      setComment(record.comment || '');
    } else {
      setSelectedTargetDomain(domain?.name || allDomains[0]?.name || '');
      const tpl = prefill?.templateId
        ? RECORD_TEMPLATES.find((t) => t.id === prefill.templateId)
        : undefined;
      const initialType = prefill?.type || tpl?.type || readLastUsedType();
      setType(initialType);
      setSubdomain(prefill?.subdomain ?? tpl?.subdomain ?? '@');
      setContent(prefill?.content ?? tpl?.content ?? '');
      setPriority(String(prefill?.priority ?? tpl?.priority ?? 10));
      setProxied(
        prefill?.proxied ??
          tpl?.proxied ??
          ['A', 'AAAA', 'CNAME'].includes(initialType.toUpperCase())
      );
      setTtl(prefill?.ttl ?? 1);
      setComment(prefill?.comment ?? '');
      if (tpl) setTemplateHint(tpl.hint);
    }

    const timer = window.setTimeout(() => firstInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [isOpen, mode, record, prefill]);

  const isView = mode === 'view';
  const isEdit = mode === 'edit';
  const isAdd = mode === 'add';
  const upperType = type.toUpperCase();
  const supportsProxy = ['A', 'AAAA', 'CNAME'].includes(upperType);

  const handleTypeChange = (nextType: DnsRecordType) => {
    setType(nextType);
    const nextUpper = nextType.toUpperCase();
    setProxied(['A', 'AAAA', 'CNAME'].includes(nextUpper));
    try {
      localStorage.setItem(LAST_TYPE_STORAGE_KEY, nextType);
    } catch {
      // Ignore storage errors
    }
  };

  const domainExistingRecords = useMemo(() => {
    if (recordsByDomain && domainName) {
      return recordsByDomain[domainName.toLowerCase()] || [];
    }
    return existingRecords;
  }, [recordsByDomain, domainName, existingRecords]);

  const validation = useMemo(() => {
    return validateDnsRecord(
      {
        domainName,
        subdomain,
        type,
        content,
        priority: upperType === 'MX' ? Number(priority) : undefined,
        ttl: supportsProxy && proxied ? 1 : ttl,
        proxied: supportsProxy ? proxied : false,
        comment,
        recordId: record?.id,
      },
      domainExistingRecords
    );
  }, [
    domainName,
    subdomain,
    type,
    upperType,
    content,
    priority,
    ttl,
    proxied,
    supportsProxy,
    comment,
    record?.id,
    domainExistingRecords,
  ]);

  const isDirty = useMemo(() => {
    if (isView) return false;
    if (isAdd) {
      return content.trim() !== '' || subdomain !== '@' || comment.trim() !== '';
    }
    if (!record) return false;
    return (
      subdomain !== (record.subdomain || '@') ||
      content !== (record.content || '') ||
      (upperType === 'MX' && Number(priority) !== (record.priority ?? 10)) ||
      (supportsProxy && proxied !== Boolean(record.proxied)) ||
      ttl !== (record.ttl || 1) ||
      comment !== (record.comment || '')
    );
  }, [isView, isAdd, content, subdomain, comment, record, upperType, priority, supportsProxy, proxied, ttl]);

  const changesSummary = useMemo(() => {
    if (!isEdit || !record) return [];
    const list: Array<{ label: string; from: string; to: string }> = [];
    if (subdomain !== (record.subdomain || '@')) {
      list.push({ label: 'Name', from: record.subdomain || '@', to: subdomain || '@' });
    }
    if (content !== (record.content || '')) {
      list.push({ label: 'Content', from: record.content, to: content });
    }
    if (upperType === 'MX' && Number(priority) !== (record.priority ?? 10)) {
      list.push({ label: 'Priority', from: String(record.priority ?? 10), to: priority });
    }
    if (supportsProxy && proxied !== Boolean(record.proxied)) {
      list.push({
        label: 'Proxy status',
        from: record.proxied ? 'Proxied' : 'DNS only',
        to: proxied ? 'Proxied' : 'DNS only',
      });
    }
    if (ttl !== (record.ttl || 1)) {
      list.push({ label: 'TTL', from: String(record.ttl), to: String(ttl) });
    }
    return list;
  }, [isEdit, record, subdomain, content, upperType, priority, supportsProxy, proxied, ttl]);

  const previewSentence = useMemo(() => {
    const full = validation.fullName || domainName;
    const target = content.trim() || '...';
    if (upperType === 'MX') {
      return `Mail for anything@${full} is delivered to ${target}, priority ${priority || '10'}.`;
    }
    if (upperType === 'A' || upperType === 'AAAA') {
      return `Requests to ${full} go to ${target}${proxied ? ' through Cloudflare' : ' directly'}.`;
    }
    if (upperType === 'CNAME') {
      return `${full} points to ${target}${proxied ? ' through Cloudflare' : ' directly'}.`;
    }
    if (upperType === 'TXT') {
      if (target.toLowerCase().startsWith('v=spf1')) {
        return `Authorized email senders for ${full} are defined by this SPF policy.`;
      }
      if (target.toLowerCase().startsWith('v=dmarc1')) {
        return `Receivers check DMARC policy on ${full} to handle unauthenticated mail.`;
      }
      return `TXT record on ${full} publishes "${target.slice(0, 60)}${target.length > 60 ? '…' : ''}".`;
    }
    return `${upperType} record on ${full} resolves to ${target}.`;
  }, [validation.fullName, domainName, content, upperType, priority, proxied]);

  const contentFieldLabel =
    upperType === 'A'
      ? 'IPv4 address'
      : upperType === 'AAAA'
        ? 'IPv6 address'
        : upperType === 'CNAME'
          ? 'Target'
          : upperType === 'MX'
            ? 'Mail server'
            : upperType === 'TXT'
              ? 'Text value'
              : 'Content';

  const contentPlaceholder =
    upperType === 'A'
      ? '203.0.113.10'
      : upperType === 'AAAA'
        ? '2001:db8::1'
        : upperType === 'CNAME'
          ? 'target.example.com'
          : upperType === 'MX'
            ? 'mail.example.com'
            : upperType === 'TXT'
              ? 'v=spf1 mx ~all'
              : 'Value';

  const handleRequestClose = () => {
    if (isDirty && !isSaving) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  const handleReset = () => {
    if (!record) return;
    setSubdomain(record.subdomain || '@');
    setContent(record.content || '');
    setPriority(String(record.priority ?? 10));
    setProxied(Boolean(record.proxied));
    setTtl(record.ttl || 1);
    setComment(record.comment || '');
    setSaveError(null);
  };

  const handleSubmit = async (addAnother = false) => {
    if (!validation.valid || isView || isSaving || !domainName) return;
    setIsSaving(true);
    setSaveError(null);

    try {
      if (isAdd) {
        try {
          localStorage.setItem(LAST_TYPE_STORAGE_KEY, type);
        } catch {
          // Ignore
        }
        await onCreate(domainName, {
          subdomain: validation.normalizedSubdomain,
          type,
          content: content.trim(),
          priority: upperType === 'MX' ? Number(priority) : undefined,
          ttl: supportsProxy && proxied ? 1 : ttl,
          proxied: supportsProxy ? proxied : false,
          comment: validation.sanitizedComment ?? undefined,
        });
        if (addAnother) {
          setContent('');
          setComment('');
          firstInputRef.current?.focus();
        } else {
          onClose();
        }
      } else if (isEdit && record) {
        await onUpdate(domainName, record.id, {
          subdomain: validation.normalizedSubdomain,
          type: record.type,
          content: content.trim(),
          priority: upperType === 'MX' ? Number(priority) : undefined,
          ttl: supportsProxy && proxied ? 1 : ttl,
          proxied: supportsProxy ? proxied : false,
          comment: validation.sanitizedComment ?? undefined,
        });
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const details =
        err instanceof ApiError
          ? [err.code ? `Code: ${err.code}` : '', err.details || ''].filter(Boolean).join(' · ')
          : undefined;
      setSaveError({
        message: `Couldn't save the record. Cloudflare said: ${msg}`,
        details: details || undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyField = (key: string, val: string) => {
    void navigator.clipboard.writeText(val);
    setCopiedField(key);
    window.setTimeout(() => setCopiedField(null), 1500);
  };

  const firstErrorReason = Object.values(validation.fieldErrors)[0] || null;
  const headerTitle =
    mode === 'add' ? 'Add record' : mode === 'edit' ? 'Edit record' : 'Record details';
  const headerIcon =
    mode === 'add' ? (
      <Plus size={15} weight="bold" />
    ) : mode === 'edit' ? (
      <PencilSimple size={15} weight="regular" />
    ) : (
      <Lock size={15} weight="regular" />
    );

  const modalFooter = isView ? (
    <div className="flex justify-end" style={themeVars}>
      <button
        type="button"
        onClick={onClose}
        className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-3.5 py-1.5 text-xs font-semibold text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] cursor-pointer"
      >
        Close
      </button>
    </div>
  ) : (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" style={themeVars}>
      <div className="flex items-center gap-2">
        {isEdit && record && !record.locked && onRequestDelete && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestDelete(record);
            }}
            className="rounded-sm px-2.5 py-1.5 text-xs font-semibold text-[var(--dom-status-missing)] hover:bg-[var(--dom-status-missing)] hover:text-[var(--dom-text-primary)] transition-colors duration-120 cursor-pointer"
          >
            Delete record
          </button>
        )}
        {isEdit && isDirty && (
          <button
            type="button"
            onClick={handleReset}
            className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2.5 py-1.5 text-xs font-medium text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {!validation.valid && firstErrorReason && (
          <span className="font-mono text-[11px] text-[var(--dom-text-secondary)]">
            {firstErrorReason}
          </span>
        )}
        <button
          type="button"
          onClick={handleRequestClose}
          className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-3 py-1.5 text-xs font-medium text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] cursor-pointer"
        >
          Cancel
        </button>
        {isAdd && (
          <button
            type="button"
            disabled={!validation.valid || isSaving}
            onClick={() => void handleSubmit(true)}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-3 py-1.5 text-xs font-semibold text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Save and add another</span>
          </button>
        )}
        <button
          type="button"
          disabled={!validation.valid || isSaving}
          onClick={() => void handleSubmit(false)}
          className="inline-flex items-center gap-1.5 rounded-sm bg-[var(--dom-text-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--dom-canvas)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          {isSaving && <CircleNotch size={13} className="animate-spin" />}
          <span>Save</span>
        </button>
      </div>
    </div>
  );

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={handleRequestClose}
      title={headerTitle}
      subtitle={domainName}
      icon={headerIcon}
      iconTone="default"
      maxWidthClass="max-w-xl max-sm:max-w-none max-sm:h-full"
      bodyClassName="p-4 space-y-3.5"
      footer={modalFooter}
    >
      <div style={themeVars} className="space-y-3.5">
        {confirmDiscardOpen && (
          <div
            className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] p-3 flex items-center justify-between gap-2"
            style={{ borderLeftWidth: '3px', borderLeftColor: 'var(--dom-status-attention)' }}
          >
            <span className="text-xs text-[var(--dom-text-primary)]">
              Discard unsaved changes to this record?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2.5 py-1 text-xs text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-sm bg-[var(--dom-status-missing)] px-2.5 py-1 text-xs font-semibold text-[var(--dom-text-primary)] cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit(false);
          }}
          className="space-y-3.5"
        >
          {/* Domain selector (Add mode) */}
          {isAdd && allDomains.length > 0 && (
            <div className="space-y-1">
              <label className="block font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
                Domain
              </label>
              <CustomSelect
                compact
                value={domainName}
                onChange={(val) => setSelectedTargetDomain(val)}
                options={allDomains.map((d) => ({ value: d.name, label: d.name }))}
                triggerClassName={MODAL_SELECT_TRIGGER_CLASS}
              />
            </div>
          )}

          {/* View mode managed notice */}
          {isView && (
            <div
              className="flex items-start gap-2.5 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] p-2.5 text-xs text-[var(--dom-text-secondary)]"
              style={{ borderLeftWidth: '3px', borderLeftColor: 'var(--dom-status-managed)' }}
            >
              <span className="mt-0.5 shrink-0">
                <ManagedBadge reason={record?.lockReason} />
              </span>
              <span>
                Managed by Cloudflare. Editing and deleting are disabled.
              </span>
            </div>
          )}

          {/* Plain-language preview sentence with left accent bar */}
          <div
            className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] px-3 py-2 text-xs text-[var(--dom-text-primary)]"
            style={{ borderLeftWidth: '3px', borderLeftColor: 'var(--dom-accent)' }}
          >
            {previewSentence}
          </div>

          {templateHint && (
            <div className="rounded-sm bg-[var(--dom-control)] px-3 py-1.5 text-[11px] text-[var(--dom-text-secondary)]">
              {templateHint}
            </div>
          )}

          {/* 1. Type */}
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
                Type
              </label>
              <RecordTypeBadge type={type} />
            </div>
            {isAdd ? (
              <CustomSelect
                compact
                value={type}
                onChange={handleTypeChange}
                options={RECORD_TYPE_OPTIONS}
                triggerClassName={MODAL_SELECT_TRIGGER_CLASS}
              />
            ) : (
              <div
                title="Delete and create a new record to change the type"
                className="flex h-[34px] items-center justify-between rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2.5 font-mono text-xs text-[var(--dom-text-secondary)]"
              >
                <span className="text-[var(--dom-text-primary)]">{type}</span>
                <span className="text-[10px]">
                  Delete and create a new record to change the type
                </span>
              </div>
            )}
            {RECORD_TYPE_DESCRIPTIONS[upperType] && (
              <p className="text-[11px] text-[var(--dom-text-secondary)]">
                {RECORD_TYPE_DESCRIPTIONS[upperType]}
              </p>
            )}
          </div>

          {/* 2. Name */}
          <div className="space-y-1">
            <label
              htmlFor="record-subdomain-input"
              className="block font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]"
            >
              Name
            </label>
            <div className="flex items-center gap-1">
              <div className="flex h-[34px] flex-1 items-center rounded-sm border border-[var(--dom-border)] bg-[var(--dom-canvas)] focus-within:border-[var(--dom-accent)] overflow-hidden">
                <input
                  ref={firstInputRef}
                  id="record-subdomain-input"
                  type="text"
                  disabled={isView}
                  value={subdomain}
                  onChange={(e) => {
                    markTouched('subdomain');
                    setSubdomain(e.target.value);
                  }}
                  onBlur={() => markTouched('subdomain')}
                  placeholder="@ or subdomain (e.g. www)"
                  className="h-full flex-1 bg-transparent px-2.5 font-mono text-xs text-[var(--dom-text-primary)] placeholder:text-fg-placeholder outline-hidden disabled:opacity-70"
                />
                <span className="flex h-full items-center border-l border-[var(--dom-border-subtle)] bg-[var(--dom-control)] px-2.5 font-mono text-xs text-[var(--dom-text-secondary)] shrink-0">
                  .{domainName}
                </span>
              </div>
              {isView && (
                <button
                  type="button"
                  onClick={() => handleCopyField('name', validation.fullName)}
                  aria-label="Copy record name"
                  className="p-1.5 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
                >
                  {copiedField === 'name' ? (
                    <Check size={13} style={{ color: 'var(--dom-status-good)' }} />
                  ) : (
                    <Copy size={13} />
                  )}
                </button>
              )}
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono text-[var(--dom-text-secondary)]">
                Full name:{' '}
                <span className="text-[var(--dom-text-primary)]">{validation.fullName}</span>
              </span>
              {touchedFields.has('subdomain') && validation.fieldErrors.subdomain && (
                <span style={{ color: 'var(--dom-status-missing)' }}>
                  {validation.fieldErrors.subdomain}
                </span>
              )}
            </div>
          </div>

          {/* 3. Content (+ Priority for MX) */}
          {upperType === 'MX' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="record-priority-input"
                  className="font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]"
                >
                  Priority
                </label>
                {!isView && (
                  <div className="flex items-center gap-1">
                    {['10', '20'].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`rounded-sm px-1.5 py-0.2 font-mono text-[10px] cursor-pointer ${
                          priority === p
                            ? 'bg-[var(--dom-text-primary)] text-[var(--dom-canvas)] font-semibold'
                            : 'bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input
                id="record-priority-input"
                type="number"
                min={0}
                max={65535}
                disabled={isView}
                value={priority}
                onChange={(e) => {
                  markTouched('priority');
                  setPriority(e.target.value);
                }}
                onBlur={() => markTouched('priority')}
                className="h-[34px] w-full rounded-sm border border-[var(--dom-border)] bg-[var(--dom-canvas)] px-2.5 font-mono text-xs text-[var(--dom-text-primary)] focus:border-[var(--dom-accent)] outline-hidden disabled:opacity-70"
              />
              {touchedFields.has('priority') && validation.fieldErrors.priority && (
                <p className="text-[11px]" style={{ color: 'var(--dom-status-missing)' }}>
                  {validation.fieldErrors.priority}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="record-content-input"
                className="font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]"
              >
                {contentFieldLabel}
              </label>
              {upperType === 'TXT' && (
                <span className="font-mono text-[10px] text-[var(--dom-text-secondary)] tabular-nums">
                  {content.length} / 2048
                </span>
              )}
            </div>

            {upperType === 'TXT' ? (
              <div className="space-y-1.5">
                <div className="flex items-start gap-1">
                  <textarea
                    id="record-content-input"
                    rows={3}
                    disabled={isView}
                    value={content}
                    onChange={(e) => {
                      markTouched('content');
                      setContent(e.target.value);
                    }}
                    onBlur={() => markTouched('content')}
                    placeholder={contentPlaceholder}
                    className="h-[34px] flex-1 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-canvas)] px-2.5 font-mono text-xs text-[var(--dom-text-primary)] placeholder:text-fg-placeholder focus:border-[var(--dom-accent)] outline-hidden disabled:opacity-70"
                  />
                  {isView && (
                    <button
                      type="button"
                      onClick={() => handleCopyField('content', content)}
                      aria-label="Copy record content"
                      className="p-1.5 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
                    >
                      {copiedField === 'content' ? (
                        <Check size={13} style={{ color: 'var(--dom-status-good)' }} />
                      ) : (
                        <Copy size={13} />
                      )}
                    </button>
                  )}
                </div>

                {!isView && (subdomain === '_dmarc' || content.toLowerCase().startsWith('v=dmarc1')) && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-mono text-[10px] text-[var(--dom-text-secondary)]">
                      Policy:
                    </span>
                    {(['none', 'quarantine', 'reject'] as const).map((pol) => (
                      <button
                        key={pol}
                        type="button"
                        onClick={() =>
                          setContent(`v=DMARC1; p=${pol}; pct=100; adkim=r; aspf=r`)
                        }
                        className="rounded-sm bg-[var(--dom-control)] px-2 py-0.5 font-mono text-[10px] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] cursor-pointer"
                      >
                        p={pol}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <input
                  id="record-content-input"
                  type="text"
                  disabled={isView}
                  value={content}
                  onChange={(e) => {
                    markTouched('content');
                    setContent(e.target.value);
                  }}
                  onBlur={() => markTouched('content')}
                  placeholder={contentPlaceholder}
                  className="h-[34px] flex-1 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-canvas)] px-2.5 font-mono text-xs text-[var(--dom-text-primary)] placeholder:text-fg-placeholder focus:border-[var(--dom-accent)] outline-hidden disabled:opacity-70"
                />
                {isView && (
                  <button
                    type="button"
                    onClick={() => handleCopyField('content', content)}
                    aria-label="Copy record content"
                    className="p-1.5 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
                  >
                    {copiedField === 'content' ? (
                      <Check size={13} style={{ color: 'var(--dom-status-good)' }} />
                    ) : (
                      <Copy size={13} />
                    )}
                  </button>
                )}
              </div>
            )}
            {touchedFields.has('content') && validation.fieldErrors.content && (
              <p className="text-[11px]" style={{ color: 'var(--dom-status-missing)' }}>
                {validation.fieldErrors.content}
              </p>
            )}
          </div>

          {/* 4. Proxy status & 5. TTL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {supportsProxy && (
              <div className="space-y-1">
                <span className="block font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
                  Proxy status
                </span>
                <button
                  type="button"
                  disabled={isView}
                  onClick={() => setProxied((p) => !p)}
                  className="flex h-[34px] w-full items-center justify-between rounded-sm border border-[var(--dom-border)] bg-[var(--dom-canvas)] px-2.5 text-xs text-[var(--dom-text-primary)] hover:border-[var(--dom-accent)] disabled:opacity-70 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: proxied
                          ? 'var(--dom-proxied)'
                          : 'var(--dom-dns-only)',
                      }}
                    />
                    <span>{proxied ? 'Proxied' : 'DNS only'}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[var(--dom-text-secondary)]">
                    {proxied ? 'CDN + SSL' : 'Direct'}
                  </span>
                </button>
              </div>
            )}

            <div className={`space-y-1 ${!supportsProxy ? 'sm:col-span-2' : ''}`}>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
                TTL
              </label>
              <CustomSelect
                compact
                value={String(supportsProxy && proxied ? 1 : ttl)}
                onChange={(val) => setTtl(Number(val))}
                disabled={isView || (supportsProxy && proxied)}
                options={TTL_OPTIONS}
                triggerClassName={MODAL_SELECT_TRIGGER_CLASS}
              />
            </div>
          </div>

          {/* 6. Comment */}
          <div className="space-y-1">
            <label
              htmlFor="record-comment-input"
              className="block font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]"
            >
              Comment (optional)
            </label>
            <input
              id="record-comment-input"
              type="text"
              disabled={isView}
              maxLength={200}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Note for this record"
              className="h-[34px] w-full rounded-sm border border-[var(--dom-border)] bg-[var(--dom-canvas)] px-2.5 text-xs text-[var(--dom-text-primary)] placeholder:text-fg-placeholder focus:border-[var(--dom-accent)] outline-hidden disabled:opacity-70"
            />
          </div>

          {validation.warnings.length > 0 && !isView && (
            <div
              className="space-y-1 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] px-3 py-2"
              style={{ borderLeftWidth: '3px', borderLeftColor: 'var(--dom-status-attention)' }}
            >
              {validation.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-1.5 text-[11px]"
                  style={{ color: 'var(--dom-status-attention)' }}
                >
                  <Warning size={13} className="mt-0.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {isEdit && changesSummary.length > 0 && (
            <div className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] px-3 py-2 space-y-1">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
                Changes
              </div>
              {changesSummary.map((ch) => (
                <div
                  key={ch.label}
                  className="font-mono text-[11px] text-[var(--dom-text-secondary)] truncate"
                >
                  <span>{ch.label}:</span>{' '}
                  <span className="line-through">{ch.from}</span> →{' '}
                  <span className="text-[var(--dom-text-primary)]">{ch.to}</span>
                </div>
              ))}
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] px-3 py-2 text-xs space-y-1"
              style={{
                borderLeftWidth: '3px',
                borderLeftColor: 'var(--dom-status-missing)',
                color: 'var(--dom-status-missing)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span>{saveError.message}</span>
                {saveError.details && (
                  <button
                    type="button"
                    onClick={() => setShowErrorDetails((s) => !s)}
                    className="underline font-mono text-[11px] shrink-0 cursor-pointer"
                  >
                    {showErrorDetails ? 'Hide details' : 'Show details'}
                  </button>
                )}
              </div>
              {showErrorDetails && saveError.details && (
                <pre className="font-mono text-[10px] whitespace-pre-wrap break-all opacity-90">
                  {saveError.details}
                </pre>
              )}
            </div>
          )}
        </form>
      </div>
    </BaseModal>
  );
};

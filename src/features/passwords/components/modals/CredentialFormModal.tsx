import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowsClockwise,
  Eye,
  EyeSlash,
  Key,
  PencilSimple,
  Plus,
} from '@phosphor-icons/react';
import {
  CustomCheckbox,
  CustomSelect,
  SelectOption,
} from '../../../../shared/components/forms';
import {
  BaseModal,
  ModalAlert,
  ModalButton,
} from '../../../../shared/components/modals';
import type { MailAccountItem } from '../../../mail/types/mail.types';
import type { TwoFactorTokenItem } from '../../../two-factor/types/two-factor.types';
import type {
  CreatePasswordPayload,
  PasswordCredential,
} from '../../types/passwords.types';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
} from '../../utils/password-strength.utils';

interface CredentialFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit' | 'rotate';
  initialCredential?: PasswordCredential | null;
  initialPassword?: string;
  twoFactorTokens: TwoFactorTokenItem[];
  mailAccounts: MailAccountItem[];
  guidedProgress?: { current: number; total: number } | null;
  onClose: () => void;
  onSave: (payload: CreatePasswordPayload, existingId?: string) => Promise<void>;
}

const NO_2FA_VALUE = '__none__';

export const CredentialFormModal: React.FC<CredentialFormModalProps> = ({
  isOpen,
  mode,
  initialCredential,
  initialPassword,
  twoFactorTokens,
  mailAccounts,
  guidedProgress,
  onClose,
  onSave,
}) => {
  const [siteName, setSiteName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [notes, setNotes] = useState('');
  const [linkedTwoFactorId, setLinkedTwoFactorId] = useState<string>(NO_2FA_VALUE);
  const [isFavorite, setIsFavorite] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setShowPassword(mode !== 'create');

    if (initialCredential) {
      setSiteName(initialCredential.siteName);
      setWebsiteUrl(initialCredential.websiteUrl);
      setUsername(initialCredential.username);
      setPassword(
        mode === 'rotate'
          ? generateSecurePassword({
              length: 24,
              uppercase: true,
              lowercase: true,
              numbers: true,
              symbols: true,
            })
          : initialCredential.password
      );
      setNotes(initialCredential.notes);
      setLinkedTwoFactorId(initialCredential.linkedTwoFactorId ?? NO_2FA_VALUE);
      setIsFavorite(initialCredential.isFavorite);
    } else {
      setSiteName('');
      setWebsiteUrl('');
      setUsername('');
      setPassword(initialPassword ?? '');
      setNotes('');
      setLinkedTwoFactorId(NO_2FA_VALUE);
      setIsFavorite(false);
    }
  }, [isOpen, mode, initialCredential, initialPassword]);

  const twoFactorOptions: SelectOption<string>[] = useMemo(() => {
    const base: SelectOption<string>[] = [{ value: NO_2FA_VALUE, label: 'None' }];
    for (const token of twoFactorTokens) {
      base.push({
        value: token.id,
        label: token.issuer ? `${token.issuer} (${token.label})` : token.label,
        badge: `${token.digits}d`,
      });
    }
    return base;
  }, [twoFactorTokens]);

  const strength = useMemo(
    () => (password ? evaluatePasswordStrength(password) : null),
    [password]
  );

  const handleGenerateInline = () => {
    setPassword(
      generateSecurePassword({
        length: 24,
        uppercase: true,
        lowercase: true,
        numbers: true,
        symbols: true,
      })
    );
    setShowPassword(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!siteName.trim() || !password) {
      setErrorMsg('Service name and password are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave(
        {
          siteName: siteName.trim(),
          websiteUrl: websiteUrl.trim(),
          username: username.trim(),
          password,
          notes: notes.trim(),
          linkedTwoFactorId:
            linkedTwoFactorId === NO_2FA_VALUE ? null : linkedTwoFactorId,
          isFavorite,
        },
        initialCredential?.id
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save credential.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const title =
    mode === 'create'
      ? 'New Credential'
      : mode === 'rotate'
        ? 'Rotate Password'
        : 'Edit Credential';

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={
        guidedProgress
          ? `Guided Fix ${guidedProgress.current} of ${guidedProgress.total} · Update on site and save`
          : mode === 'rotate'
            ? 'Replace weak or reused password with a high-entropy secret'
            : 'Stored in encrypted OneVault D1 storage'
      }
      iconTone={mode === 'create' ? 'primary' : 'secondary'}
      icon={
        mode === 'create' ? (
          <Plus size={15} weight="bold" />
        ) : mode === 'rotate' ? (
          <ArrowsClockwise size={15} weight="bold" />
        ) : (
          <PencilSimple size={15} weight="bold" />
        )
      }
      maxWidthClass="max-w-lg"
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="primary"
            type="submit"
            form="credential-form"
            disabled={isSubmitting}
          >
            {isSubmitting
              ? 'Saving...'
              : guidedProgress
                ? guidedProgress.current < guidedProgress.total
                  ? 'Save & Next'
                  : 'Save & Finish'
                : mode === 'create'
                  ? 'Save to Vault'
                  : 'Save Changes'}
          </ModalButton>
        </>
      }
    >
      <form id="credential-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        {errorMsg && <ModalAlert tone="error">{errorMsg}</ModalAlert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg-muted">
              Service Name
            </span>
            <input
              type="text"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="e.g. GitHub"
              required
              className="rounded-md bg-surface-lowest border border-default px-3 py-1.5 text-xs text-fg-primary focus:border-focus focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg-muted">
              Website URL
            </span>
            <input
              type="text"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://github.com"
              className="rounded-md bg-surface-lowest border border-default px-3 py-1.5 font-mono text-xs text-fg-primary focus:border-focus focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg-muted">
              Username or OneVault Alias
            </span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="xyrus@ainxe.com"
              className="rounded-md bg-surface-lowest border border-default px-3 py-1.5 font-mono text-xs text-fg-primary focus:border-focus focus:outline-none"
            />
          </label>
          {mailAccounts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <span className="font-mono text-xs text-fg-muted">Aliases:</span>
              {mailAccounts.slice(0, 3).map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setUsername(acc.email)}
                  className="rounded-sm border border-default bg-surface-container hover:bg-surface-high px-1.5 py-0.5 font-mono text-xs text-fg-secondary hover:text-fg-primary cursor-pointer"
                >
                  {acc.email}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg-muted">
              Password
            </span>
            {strength && (
              <span
                className={`font-mono text-xs font-semibold ${
                  strength.level === 'weak' ? 'text-error' : 'text-primary'
                }`}
              >
                {strength.reason}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter or generate password"
                required
                className="w-full rounded-md bg-surface-lowest border border-default pl-3 pr-8 py-1.5 font-mono text-xs text-primary focus:border-focus focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary cursor-pointer"
              >
                {showPassword ? <EyeSlash size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <button
              type="button"
              onClick={handleGenerateInline}
              title="Generate strong password"
              className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer shrink-0"
            >
              <ArrowsClockwise size={13} weight="bold" className="text-secondary" />
              <span>Generate</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg-muted">
            Link 2FA Authenticator
          </span>
          <CustomSelect
            value={linkedTwoFactorId}
            options={twoFactorOptions}
            onChange={setLinkedTwoFactorId}
            icon={<Key size={14} weight="duotone" />}
            placeholder="None"
          />
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg-muted">
            Notes (Optional)
          </span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Recovery hint, workspace ID, or billing contact..."
            className="rounded-md bg-surface-lowest border border-default px-3 py-1.5 text-xs text-fg-primary focus:border-focus focus:outline-none resize-none"
          />
        </label>

        <CustomCheckbox
          id="cred-fav-checkbox"
          checked={isFavorite}
          onChange={setIsFavorite}
          label="Pin to Favorites"
        />
      </form>
    </BaseModal>
  );
};

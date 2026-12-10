import React, { useEffect, useState } from 'react';
import { Moon, SlidersHorizontal, Sun } from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../../shared/components/forms';
import { useTheme } from '../../../../theme';
import type { FontScale } from '../../../../theme/theme.config';
import { mailService } from '../../../mail/services/mail.service';
import type { ForwardTarget } from '../../../mail/types/mail.types';
import { NO_FORWARD } from '../../../mail/types/mail.types';
import { twoFactorService } from '../../../two-factor/services/two-factor.service';
import { preferencesService } from '../../services/preferences.service';
import type {
  AutoLockMinutes,
  ClipboardClearSeconds,
  UserPreferences,
} from '../../types/settings.types';

const AUTO_LOCK_OPTIONS: SelectOption<string>[] = [
  { value: '5', label: '5 minutes' },
  { value: '15', label: '15 minutes' },
  { value: '30', label: '30 minutes' },
  { value: '60', label: '1 hour' },
  { value: '0', label: 'Off (stay signed in)' },
];

const CLIPBOARD_OPTIONS: SelectOption<string>[] = [
  { value: '15', label: 'After 15 seconds' },
  { value: '30', label: 'After 30 seconds' },
  { value: '60', label: 'After 60 seconds' },
  { value: '0', label: 'Never clear' },
];

const SCALE_OPTIONS: SelectOption<FontScale>[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'default', label: 'Default' },
  { value: 'comfortable', label: 'Comfortable' },
];

export const PreferencesSection: React.FC = () => {
  const { mode, setMode, scale, setScale } = useTheme();
  const [prefs, setPrefs] = useState<UserPreferences>(() =>
    preferencesService.getPreferences()
  );
  const [hide2faCodes, setHide2faCodes] = useState<boolean>(
    () => twoFactorService.getSettings().hideCodesUntilClicked
  );
  const [forwardTargets, setForwardTargets] = useState<ForwardTarget[]>(
    () => mailService.getCached()?.forwardTargets ?? []
  );

  useEffect(() => {
    mailService
      .listForwardTargets()
      .then(setForwardTargets)
      .catch(() => {});

    const onPrefChange = () => setPrefs(preferencesService.getPreferences());
    window.addEventListener('onevault-preferences-updated', onPrefChange);
    return () => window.removeEventListener('onevault-preferences-updated', onPrefChange);
  }, []);

  const forwardOptions: SelectOption<string>[] = [
    { value: '', label: 'Auto (first verified target)' },
    ...forwardTargets.map((t) => ({ value: t.email, label: t.email })),
    { value: NO_FORWARD, label: 'Vault Inbox' },
  ];

  const handleToggleHide2fa = () => {
    const next = twoFactorService.updateSettings({
      hideCodesUntilClicked: !hide2faCodes,
    });
    setHide2faCodes(next.hideCodesUntilClicked);
    window.dispatchEvent(new CustomEvent('onevault-twofactor-settings-updated', { detail: next }));
  };

  return (
    <div className="space-y-1.5 flex flex-col">
      <div>
        <h2 className="font-display text-[11px] font-semibold uppercase tracking-wider text-fg-muted flex items-center gap-1.5">
          <SlidersHorizontal size={13} weight="duotone" className="text-primary shrink-0" />
          <span>Preferences</span>
        </h2>
      </div>

      <div className="rounded-lg bg-surface-low border border-default divide-y divide-subtle">
        {/* Auto-lock */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">Auto-lock</div>
            <div className="text-[11px] text-fg-muted mt-0.5">
              Lock your vault automatically after inactivity
            </div>
          </div>
          <div className="w-full sm:w-52 shrink-0">
            <CustomSelect
              compact
              value={String(prefs.autoLockMinutes)}
              options={AUTO_LOCK_OPTIONS}
              onChange={(val) =>
                setPrefs(
                  preferencesService.updatePreferences({
                    autoLockMinutes: Number(val) as AutoLockMinutes,
                  })
                )
              }
            />
          </div>
        </div>

        {/* Clear copied passwords */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">
              Clear copied passwords
            </div>
            <div className="text-[11px] text-fg-muted mt-0.5">
              Automatically wipe clipboard after copying a password
            </div>
          </div>
          <div className="w-full sm:w-52 shrink-0">
            <CustomSelect
              compact
              value={String(prefs.clipboardClearSeconds)}
              options={CLIPBOARD_OPTIONS}
              onChange={(val) =>
                setPrefs(
                  preferencesService.updatePreferences({
                    clipboardClearSeconds: Number(val) as ClipboardClearSeconds,
                  })
                )
              }
            />
          </div>
        </div>

        {/* Hide 2FA codes until clicked */}
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">
              Hide 2FA codes until clicked
            </div>
            <div className="text-[11px] text-fg-muted mt-0.5">
              Mask live authenticator codes until you click to reveal or copy
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hide2faCodes}
            onClick={handleToggleHide2fa}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              hide2faCodes
                ? 'bg-primary border-primary'
                : 'bg-surface-container border-default'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                hide2faCodes
                  ? 'translate-x-4 bg-on-primary'
                  : 'translate-x-0.5 bg-fg-muted'
              }`}
            />
          </button>
        </div>

        {/* Default Mail forward target */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">
              Default forward target for Mail
            </div>
            <div className="text-[11px] text-fg-muted mt-0.5">
              Pre-selected destination when creating new mail aliases
            </div>
          </div>
          <div className="w-full sm:w-52 shrink-0">
            <CustomSelect
              compact
              value={prefs.defaultForwardTarget}
              options={forwardOptions}
              onChange={(val) =>
                setPrefs(
                  preferencesService.updatePreferences({ defaultForwardTarget: val })
                )
              }
            />
          </div>
        </div>

        {/* Theme */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">Theme</div>
            <div className="text-[11px] text-fg-muted mt-0.5">
              Choose appearance mode and interface density
            </div>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto shrink-0">
            <div className="inline-flex h-7 items-center rounded-md border border-default bg-surface-lowest p-0.5">
              <button
                type="button"
                onClick={() => setMode('light')}
                className={`inline-flex h-full items-center gap-1 px-2 rounded-sm text-[11px] font-medium cursor-pointer transition-colors ${
                  mode === 'light'
                    ? 'bg-fg-primary text-canvas font-semibold'
                    : 'text-fg-secondary hover:text-fg-primary'
                }`}
              >
                <Sun size={12} weight="duotone" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('dark')}
                className={`inline-flex h-full items-center gap-1 px-2 rounded-sm text-[11px] font-medium cursor-pointer transition-colors ${
                  mode === 'dark'
                    ? 'bg-fg-primary text-canvas font-semibold'
                    : 'text-fg-secondary hover:text-fg-primary'
                }`}
              >
                <Moon size={12} weight="duotone" />
                <span>Dark</span>
              </button>
            </div>

            <div className="w-24 shrink-0">
              <CustomSelect
                compact
                triggerClassName="!h-7 !px-2 text-[11px]"
                value={scale}
                options={SCALE_OPTIONS}
                onChange={setScale}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowsClockwise, Check, Copy } from '@phosphor-icons/react';
import { CustomCheckbox } from '../../../../shared/components/forms';
import {
  BaseModal,
  ModalButton,
  ModalWell,
} from '../../../../shared/components/modals';
import type {
  PassphraseGeneratorOptions,
  PasswordGeneratorMode,
  PasswordGeneratorOptions,
} from '../../types/passwords.types';
import {
  calculateCharsetSize,
  calculateEntropyBits,
  calculatePassphraseEntropyBits,
  generateSecurePassphrase,
  generateSecurePassword,
} from '../../utils/password-strength.utils';

interface GeneratePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUsePassword?: (password: string) => void;
}

const DEFAULT_RANDOM_OPTIONS: PasswordGeneratorOptions = {
  length: 24,
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbols: true,
};

const DEFAULT_PASSPHRASE_OPTIONS: PassphraseGeneratorOptions = {
  wordCount: 4,
  capitalize: true,
  includeNumber: true,
  separator: '@',
};

const SEPARATOR_OPTIONS: Array<{
  value: PassphraseGeneratorOptions['separator'];
  label: string;
}> = [
  { value: '@', label: '@' },
  { value: '-', label: '-' },
  { value: '.', label: '.' },
  { value: '_', label: '_' },
  { value: '', label: 'None' },
];

export const GeneratePasswordModal: React.FC<GeneratePasswordModalProps> = ({
  isOpen,
  onClose,
  onUsePassword,
}) => {
  const [mode, setMode] = useState<PasswordGeneratorMode>('random');
  const [randomOptions, setRandomOptions] = useState<PasswordGeneratorOptions>(
    DEFAULT_RANDOM_OPTIONS
  );
  const [passphraseOptions, setPassphraseOptions] =
    useState<PassphraseGeneratorOptions>(DEFAULT_PASSPHRASE_OPTIONS);
  const [generated, setGenerated] = useState<string>(() =>
    generateSecurePassword(DEFAULT_RANDOM_OPTIONS)
  );
  const [copied, setCopied] = useState(false);

  const regenerate = (
    targetMode: PasswordGeneratorMode,
    rOpts = randomOptions,
    pOpts = passphraseOptions
  ) => {
    setGenerated(
      targetMode === 'random'
        ? generateSecurePassword(rOpts)
        : generateSecurePassphrase(pOpts)
    );
  };

  useEffect(() => {
    if (isOpen) {
      regenerate(mode, randomOptions, passphraseOptions);
      setCopied(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleModeChange = (nextMode: PasswordGeneratorMode) => {
    setMode(nextMode);
    regenerate(nextMode, randomOptions, passphraseOptions);
  };

  const updateRandomOptions = (patch: Partial<PasswordGeneratorOptions>) => {
    const next = { ...randomOptions, ...patch };
    if (!next.uppercase && !next.lowercase && !next.numbers && !next.symbols) {
      next.lowercase = true;
    }
    setRandomOptions(next);
    if (mode === 'random') {
      setGenerated(generateSecurePassword(next));
    }
  };

  const updatePassphraseOptions = (
    patch: Partial<PassphraseGeneratorOptions>
  ) => {
    const next = { ...passphraseOptions, ...patch };
    setPassphraseOptions(next);
    if (mode === 'passphrase') {
      setGenerated(generateSecurePassphrase(next));
    }
  };

  const entropyBits =
    mode === 'random'
      ? calculateEntropyBits(generated, calculateCharsetSize(randomOptions))
      : calculatePassphraseEntropyBits(passphraseOptions);

  const handleCopyAndUse = async () => {
    try {
      await navigator.clipboard.writeText(generated);
      setCopied(true);
    } catch {
      // Ignore clipboard errors
    }
    onUsePassword?.(generated);
    onClose();
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Generate Password"
      subtitle="Cryptographically random client-side generator"
      iconTone="secondary"
      icon={<ArrowsClockwise size={16} weight="bold" />}
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose}>
            Cancel
          </ModalButton>
          <ModalButton variant="primary" onClick={() => void handleCopyAndUse()}>
            {copied ? <Check size={14} weight="bold" /> : <Copy size={14} />}
            <span>{onUsePassword ? 'Copy & Use' : 'Copy Password'}</span>
          </ModalButton>
        </>
      }
    >
      <div className="space-y-3">
        {/* Mode Toggle: Random vs Word Pass */}
        <div className="grid grid-cols-2 gap-1 rounded-md border border-default bg-surface-lowest p-1">
          <button
            type="button"
            onClick={() => handleModeChange('random')}
            className={`py-1.5 rounded-sm font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'random'
                ? 'bg-fg-primary text-canvas'
                : 'text-fg-secondary hover:text-fg-primary'
            }`}
          >
            Random Characters
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('passphrase')}
            className={`py-1.5 rounded-sm font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'passphrase'
                ? 'bg-fg-primary text-canvas'
                : 'text-fg-secondary hover:text-fg-primary'
            }`}
          >
            Word Pass (Memorable)
          </button>
        </div>

        <ModalWell className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-medium text-primary truncate select-all">
            {generated}
          </span>
          <button
            type="button"
            onClick={() => regenerate(mode)}
            aria-label="Regenerate password"
            className="p-1.5 rounded-md border border-default bg-surface-container text-fg-secondary hover:text-fg-primary cursor-pointer shrink-0"
          >
            <ArrowsClockwise size={14} weight="bold" />
          </button>
        </ModalWell>

        {mode === 'random' ? (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-fg-secondary">
                  Length:{' '}
                  <strong className="text-fg-primary">{randomOptions.length}</strong>
                </span>
                <span className="font-mono text-[11px] text-primary">
                  {entropyBits}-bit entropy ·{' '}
                  {entropyBits >= 80 ? 'Strong' : 'Good'}
                </span>
              </div>
              <input
                type="range"
                min={12}
                max={48}
                value={randomOptions.length}
                onChange={(e) =>
                  updateRandomOptions({ length: Number(e.target.value) })
                }
                aria-label="Password length"
                className="w-full accent-[var(--primary)] cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-md border border-default bg-surface-container p-2.5">
                <CustomCheckbox
                  id="gen-upper"
                  checked={randomOptions.uppercase}
                  onChange={(checked) =>
                    updateRandomOptions({ uppercase: checked })
                  }
                  label="Uppercase (A–Z)"
                />
              </div>
              <div className="rounded-md border border-default bg-surface-container p-2.5">
                <CustomCheckbox
                  id="gen-lower"
                  checked={randomOptions.lowercase}
                  onChange={(checked) =>
                    updateRandomOptions({ lowercase: checked })
                  }
                  label="Lowercase (a–z)"
                />
              </div>
              <div className="rounded-md border border-default bg-surface-container p-2.5">
                <CustomCheckbox
                  id="gen-numbers"
                  checked={randomOptions.numbers}
                  onChange={(checked) =>
                    updateRandomOptions({ numbers: checked })
                  }
                  label="Numbers (0–9)"
                />
              </div>
              <div className="rounded-md border border-default bg-surface-container p-2.5">
                <CustomCheckbox
                  id="gen-symbols"
                  checked={randomOptions.symbols}
                  onChange={(checked) =>
                    updateRandomOptions({ symbols: checked })
                  }
                  label="Symbols (!@#$)"
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-fg-secondary">
                  Words:{' '}
                  <strong className="text-fg-primary">
                    {passphraseOptions.wordCount}
                  </strong>
                </span>
                <span className="font-mono text-[11px] text-primary">
                  {entropyBits}-bit entropy ·{' '}
                  {entropyBits >= 35 ? 'Strong' : 'Good'}
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={6}
                value={passphraseOptions.wordCount}
                onChange={(e) =>
                  updatePassphraseOptions({ wordCount: Number(e.target.value) })
                }
                aria-label="Word count"
                className="w-full accent-[var(--primary)] cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-fg-secondary">
                Separator
              </span>
              <div className="inline-flex rounded-md border border-default bg-surface-lowest p-0.5">
                {SEPARATOR_OPTIONS.map((sep) => (
                  <button
                    key={sep.label}
                    type="button"
                    onClick={() =>
                      updatePassphraseOptions({ separator: sep.value })
                    }
                    className={`px-2.5 py-1 rounded-sm font-mono text-[11px] font-semibold cursor-pointer ${
                      passphraseOptions.separator === sep.value
                        ? 'bg-fg-primary text-canvas'
                        : 'text-fg-secondary hover:text-fg-primary'
                    }`}
                  >
                    {sep.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-md border border-default bg-surface-container p-2.5">
                <CustomCheckbox
                  id="gen-word-cap"
                  checked={passphraseOptions.capitalize}
                  onChange={(checked) =>
                    updatePassphraseOptions({ capitalize: checked })
                  }
                  label="Capitalize Words"
                />
              </div>
              <div className="rounded-md border border-default bg-surface-container p-2.5">
                <CustomCheckbox
                  id="gen-word-num"
                  checked={passphraseOptions.includeNumber}
                  onChange={(checked) =>
                    updatePassphraseOptions({ includeNumber: checked })
                  }
                  label="Include Number"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </BaseModal>
  );
};

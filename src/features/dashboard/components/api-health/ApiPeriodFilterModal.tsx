import React, { useEffect, useState } from 'react';
import { CalendarBlank } from '@phosphor-icons/react';
import {
  BaseModal,
  ModalAlert,
  ModalButton,
  ModalSection,
  ModalWell,
} from '../../../../shared/components/modals';

export const MONTH_NAMES: Record<string, string> = {
  '01': 'Jan',
  '02': 'Feb',
  '03': 'Mar',
  '04': 'Apr',
  '05': 'May',
  '06': 'Jun',
  '07': 'Jul',
  '08': 'Aug',
  '09': 'Sep',
  '10': 'Oct',
  '11': 'Nov',
  '12': 'Dec',
};

export const MONTH_OPTIONS = [
  { value: '01', label: 'Jan' },
  { value: '02', label: 'Feb' },
  { value: '03', label: 'Mar' },
  { value: '04', label: 'Apr' },
  { value: '05', label: 'May' },
  { value: '06', label: 'Jun' },
  { value: '07', label: 'Jul' },
  { value: '08', label: 'Aug' },
  { value: '09', label: 'Sep' },
  { value: '10', label: 'Oct (Current)' },
  { value: '11', label: 'Nov' },
  { value: '12', label: 'Dec' },
];

export const YEAR_OPTIONS = ['2026'];

interface ApiPeriodFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  streamType?: 'telemetry' | 'distribution';
  isHistorical: boolean;
  initialMonth: string;
  initialYear?: string;
  onApply: (mode: 'live' | 'archive', month: string, year: string) => void;
  onResetToLive: () => void;
}

export const ApiPeriodFilterModal: React.FC<ApiPeriodFilterModalProps> = ({
  isOpen,
  onClose,
  title = 'Time Range',
  subtitle = 'View live data or a past month',
  isHistorical,
  initialMonth,
  initialYear: _initialYear = '2026',
  onApply,
  onResetToLive,
}) => {
  const [tempMode, setTempMode] = useState<'live' | 'archive'>(
    isHistorical ? 'archive' : 'live'
  );
  const [tempMonth, setTempMonth] = useState(initialMonth);
  const tempYear = '2026';

  useEffect(() => {
    if (isOpen) {
      setTempMode(isHistorical ? 'archive' : 'live');
      setTempMonth(initialMonth);
    }
  }, [isOpen, isHistorical, initialMonth]);

  const handleApply = () => {
    onApply(tempMode, tempMonth, tempYear);
    onClose();
  };

  const handleReset = () => {
    onResetToLive();
    onClose();
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      iconTone="secondary"
      icon={<CalendarBlank size={17} weight="bold" />}
      maxWidthClass="max-w-md"
      footer={
        <div className="flex items-center justify-between w-full">
          <ModalButton variant="secondary" size="sm" onClick={handleReset}>
            Reset
          </ModalButton>
          <div className="flex items-center gap-2">
            <ModalButton variant="ghost" onClick={onClose}>
              Cancel
            </ModalButton>
            <ModalButton variant="primary" onClick={handleApply}>
              Apply
            </ModalButton>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Mode Selector */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-mono font-semibold text-fg-secondary uppercase tracking-wider">
            Mode
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTempMode('live')}
              className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                tempMode === 'live'
                  ? 'border-primary bg-on-primary/50 text-primary'
                  : 'border-[var(--modal-border)] bg-[var(--modal-section-bg)] text-fg-secondary hover:bg-surface-high'
              }`}
            >
              <div className="font-semibold text-xs text-fg-primary flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-primary" />
                Live
              </div>
              <div className="text-[10.5px] text-fg-muted font-mono mt-1">
                Real-time updates
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTempMode('archive')}
              className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                tempMode === 'archive'
                  ? 'border-tertiary bg-on-tertiary/50 text-tertiary'
                  : 'border-[var(--modal-border)] bg-[var(--modal-section-bg)] text-fg-secondary hover:bg-surface-high'
              }`}
            >
              <div className="font-semibold text-xs text-fg-primary flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-tertiary" />
                Past Month
              </div>
              <div className="text-[10.5px] text-fg-muted font-mono mt-1">
                Monthly archive
              </div>
            </button>
          </div>
        </div>

        {/* Month & Year Selectors */}
        {tempMode === 'archive' ? (
          <ModalSection className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono font-semibold text-fg-primary">
                Month
              </span>
              <span className="text-[10.5px] font-mono text-tertiary font-semibold">
                {MONTH_NAMES[tempMonth] || tempMonth} {tempYear}
              </span>
            </div>

            <ModalWell className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-36 overflow-y-auto p-1.5">
              {MONTH_OPTIONS.map((m) => {
                const isSelected = tempMonth === m.value;
                const isCurrent = m.value === '10';
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setTempMonth(m.value)}
                    className={`px-2 py-1.5 rounded-sm text-xs font-mono text-center transition-colors cursor-pointer border ${
                      isSelected
                        ? 'bg-on-tertiary text-tertiary border-tertiary font-semibold'
                        : 'bg-[var(--modal-section-bg)] border-[var(--modal-border)] text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                    }`}
                  >
                    <span className="block leading-none font-medium">{m.label.replace(' (Current)', '')}</span>
                    <span
                      className={`block text-[9px] mt-0.5 leading-none ${
                        isCurrent ? 'text-primary font-semibold' : 'text-fg-muted'
                      }`}
                    >
                      {isCurrent ? 'Current' : m.value}
                    </span>
                  </button>
                );
              })}
            </ModalWell>
          </ModalSection>
        ) : (
          <ModalAlert tone="success" title="Live Mode">
            Showing current real-time data.
          </ModalAlert>
        )}
      </div>
    </BaseModal>
  );
};

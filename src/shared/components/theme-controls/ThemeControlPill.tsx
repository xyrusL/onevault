import React from 'react';
import { Moon, Sun } from '@phosphor-icons/react';
import { useTheme } from '../../../theme';

export const ThemeControlPill: React.FC = () => {
  const { mode, toggleMode } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleMode}
      aria-label="Toggle color theme"
      title={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`}
      className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-surface-container border border-default text-fg-secondary hover:text-fg-primary hover:bg-surface-high transition-colors duration-100 cursor-pointer"
    >
      {mode === 'light' ? (
        <Moon size={14} weight="duotone" />
      ) : (
        <Sun size={14} weight="duotone" />
      )}
    </button>
  );
};

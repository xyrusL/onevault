import React from 'react';
import { HalftoneTriangleBg } from '../../shared/components/backgrounds/HalftoneTriangleBg';
import { OneVaultLogo } from '../../shared/components/brand/OneVaultLogo';
import { ThemeControlPill } from '../../shared/components/theme-controls/ThemeControlPill';
import { SignInForm } from './components/SignInForm';
import { AuthSession } from './types/auth.types';

interface SignInPageProps {
  onSignInSuccess: (session: AuthSession) => void;
}

export const SignInPage: React.FC<SignInPageProps> = ({ onSignInSuccess }) => {
  return (
    <div className="relative min-h-dvh w-full flex flex-col items-center px-4 py-4 sm:py-6 overflow-x-hidden bg-canvas text-fg-primary">
      <HalftoneTriangleBg />

      <div className="fixed top-3 right-3 sm:top-5 sm:right-5 z-20">
        <ThemeControlPill />
      </div>

      <main className="relative z-10 my-auto w-full max-w-[360px] sm:max-w-[380px]">
        <div className="rounded-xl bg-surface-low border border-default shadow-card p-5 sm:p-6 transition-all duration-200">
          <div className="flex flex-col items-center text-center mb-3.5 sm:mb-4">
            <OneVaultLogo size="lg" className="mb-2 sm:mb-2.5 h-10 w-10 sm:h-11 sm:w-11" />

            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-fg-primary">
              OneVault
            </h1>
            <p className="mt-0.5 sm:mt-1 text-sm text-fg-secondary">
              Enter your credentials to unlock your vault
            </p>
          </div>

          <SignInForm onSuccess={onSignInSuccess} />
        </div>
      </main>
    </div>
  );
};

import React from 'react';
import { ShieldAlert, LogOut, Lock, Languages, Sun, Moon } from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { AUTHORIZED_OWNER_EMAIL } from '../types/ledger';
import { isFirebaseConfigured } from '../lib/firebase';
import { BrandLogo } from './PhoneFrame';
import { PWAInstallButton } from './PWAInstallButton';

export function AuthGate() {
  const {
    user,
    isAuthorized,
    authLoading,
    authError,
    signInWithGoogle,
    signOut,
    enterSampleMode,
    language,
    setLanguage,
    theme,
    setTheme,
    t,
  } = useLedger();

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'));

  const toggleLanguage = () => {
    void setLanguage(language === 'en' ? 'bn' : 'en');
  };

  const toggleTheme = () => {
    void setTheme(isDark ? 'light' : 'dark');
  };

  // Signed in, but with an unauthorized Gmail account
  if (user && !isAuthorized) {
    return (
      <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center p-5 animate-view-enter">
        <div className="w-full bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-3xl p-6 space-y-5 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#DC2626]/10 text-[#DC2626] dark:text-[#FB7185] flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.auth.unauthorizedTitle}
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {t.auth.unauthorizedBody}
            </p>
            <div className="p-3.5 rounded-2xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] text-sm space-y-1">
              <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] break-all">
                {user.email || 'Unknown account'}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {t.auth.authorizedAccountLabel}{' '}
                <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  {AUTHORIZED_OWNER_EMAIL}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] active:scale-[0.98] text-white text-sm font-semibold transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t.auth.signOut}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar animate-view-enter">
      {/* Compact phone top bar */}
      <header className="px-4 py-3.5 pt-safe sm:pt-3.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <BrandLogo size="sm" />
          <span className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
            {t.app.name}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="min-w-[36px] min-h-[36px] rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-[#475569] dark:text-[#94A3B8] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-[#FBBF24]" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label="Switch language"
            className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] inline-flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            {language === 'en' ? 'বাংলা' : 'EN'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center px-4 py-5 space-y-4">
        <div className="bg-gradient-to-br from-[#F0FDFA]/85 via-white to-white dark:from-[#0B2324]/75 dark:via-[#151920] dark:to-[#151920] border border-[#0F766E]/20 dark:border-[#2DD4BF]/20 rounded-3xl p-5 space-y-5 shadow-[0_8px_28px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <BrandLogo size="lg" />
              <div>
                <p className="text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  {t.app.name}
                </p>
                <p className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                  {t.app.subtitle}
                </p>
              </div>
            </div>
            <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight pt-1">
              {t.auth.title}
            </h1>
            <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {t.auth.description}
            </p>
          </div>

          {!isFirebaseConfigured && (
            <div className="p-3.5 rounded-2xl bg-[#DC2626]/5 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#FB7185] space-y-1">
              <p className="font-semibold">{t.auth.configMissingTitle}</p>
              <p>{t.auth.configMissingBody}</p>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#DC2626]/5 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#FB7185]"
            >
              {authError}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={authLoading || !isFirebaseConfigured}
              onClick={() => void signInWithGoogle()}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold shadow-md shadow-[#0F766E]/25 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#ffffff"
                  d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.74 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.18 14.69 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.16s4.01 8.96 8.97 8.96c5.18 0 8.61-3.64 8.61-8.77 0-.59-.07-1.04-.15-1.25z"
                />
              </svg>
              <span>{authLoading ? t.auth.signingIn : t.auth.signInGoogle}</span>
            </button>

            <button
              type="button"
              onClick={enterSampleMode}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] hover:bg-[#F1F5F9] dark:hover:bg-[#1E242E] active:scale-[0.98] text-sm font-medium text-[#334155] dark:text-[#CBD5E1] transition-all cursor-pointer"
            >
              {t.auth.previewSample}
            </button>
          </div>

          <div className="flex items-start gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#232934] text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
            <Lock className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
            <span>{t.auth.restrictedNote}</span>
          </div>
        </div>

        <div className="px-1">
          <PWAInstallButton />
        </div>
      </main>
    </div>
  );
}

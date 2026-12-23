import React from 'react';
import { Wifi, BatteryFull, Signal, Smartphone } from 'lucide-react';
import { isNativeAndroid } from '../lib/androidBridge';

interface PhoneFrameProps {
  children: React.ReactNode;
  showPreviewInstall?: boolean;
  onOpenInstall?: () => void;
  installLabel?: string;
}

/**
 * Full-bleed edge-to-edge native mobile layout inside the Android app and on actual phone screens (< 640px),
 * and a realistic centered 390px phone device preview frame when opened on PC/desktop browsers.
 */
export function PhoneFrame({
  children,
  showPreviewInstall = false,
  onOpenInstall,
  installLabel = 'Install',
}: PhoneFrameProps) {
  if (isNativeAndroid()) {
    return (
      <div
        id="phone-viewport"
        className="relative h-[100dvh] w-full flex flex-col overflow-hidden bg-[#F4F7F9] dark:bg-[#0B0E11] text-[#0F172A] dark:text-[#F8FAFC]"
      >
        <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>
        <div
          id="phone-overlay-root"
          className="pointer-events-none absolute inset-0 z-50"
        />
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#F4F7F9] dark:bg-[#0B0E11] sm:bg-[#DCE4EA] sm:dark:bg-[#050709] sm:flex sm:items-center sm:justify-center sm:p-4 sm:bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.09),_transparent_58%)] sm:dark:bg-[radial-gradient(ellipse_at_top,_rgba(20,184,166,0.12),_transparent_55%)]">
      {/* Top-Right Preview Install Action (Desktop / AI Studio Preview only) */}
      {showPreviewInstall && onOpenInstall && (
        <button
          type="button"
          data-testid="preview-install-btn"
          onClick={onOpenInstall}
          aria-label={installLabel}
          className="hidden sm:inline-flex fixed top-3.5 right-4 z-40 min-h-[40px] px-3.5 py-2 rounded-xl bg-white/95 dark:bg-[#171C24]/95 hover:bg-white dark:hover:bg-[#1E2530] border border-[#CBD5E1] dark:border-[#2E3746] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] text-[#0F172A] dark:text-[#F8FAFC] text-[13px] font-semibold items-center gap-2 shadow-[0_6px_20px_rgba(15,23,42,0.12)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md whitespace-nowrap active:scale-95 transition-all duration-150 cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" strokeWidth={2.2} />
          <span>{installLabel}</span>
        </button>
      )}

      {/* Hardware Device Shell (visible only on PC / >= sm) */}
      <div className="relative w-full h-full sm:w-[412px] sm:h-[min(856px,calc(100dvh-28px))] sm:rounded-[48px] sm:p-[11px] sm:bg-gradient-to-b sm:from-[#262B34] sm:via-[#171B22] sm:to-[#111419] sm:shadow-[0_30px_80px_-16px_rgba(15,23,42,0.48),0_0_0_1px_rgba(255,255,255,0.12)_inset]">
        {/* Subtle side hardware buttons (PC preview only) */}
        <div
          aria-hidden="true"
          className="hidden sm:block absolute -left-[3px] top-[128px] w-[3px] h-7 rounded-l-sm bg-[#2D333E]"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute -left-[3px] top-[172px] w-[3px] h-12 rounded-l-sm bg-[#2D333E]"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute -left-[3px] top-[232px] w-[3px] h-12 rounded-l-sm bg-[#2D333E]"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute -right-[3px] top-[186px] w-[3px] h-16 rounded-r-sm bg-[#2D333E]"
        />

        {/* Active Phone Screen Viewport */}
        <div
          id="phone-viewport"
          className="relative w-full h-full flex flex-col overflow-hidden bg-[#F4F7F9] dark:bg-[#0B0E11] text-[#0F172A] dark:text-[#F8FAFC] sm:rounded-[38px] sm:ring-1 sm:ring-black/20"
        >
          {/* Realistic Phone Status Bar (PC preview only — hidden on real phones) */}
          <div
            aria-hidden="true"
            className="hidden sm:flex items-center justify-between px-6 pt-2.5 pb-1.5 bg-white/95 dark:bg-[#151920]/95 text-[#0F172A] dark:text-[#F8FAFC] shrink-0 select-none z-40"
          >
            <span className="text-[11px] font-semibold tracking-tight tabular-nums w-12">
              9:41
            </span>
            {/* Compact Dynamic Island Pill */}
            <div className="w-[86px] h-[22px] rounded-full bg-[#0B0E11] dark:bg-black flex items-center justify-end pr-2 shadow-inner">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1E293B] ring-1 ring-[#334155]/60" />
            </div>
            <div className="flex items-center justify-end gap-1.5 w-12 text-[#0F172A] dark:text-[#F8FAFC]">
              <Signal className="w-3 h-3" strokeWidth={2.3} />
              <Wifi className="w-3 h-3" strokeWidth={2.3} />
              <BatteryFull className="w-3.5 h-3.5" strokeWidth={2.2} />
            </div>
          </div>

          {/* Live App Content */}
          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
            {children}
          </div>

          {/* Home Gesture Indicator (PC preview only — hidden on real phones) */}
          <div
            aria-hidden="true"
            className="hidden sm:flex justify-center py-1.5 bg-white/95 dark:bg-[#151920]/95 shrink-0 select-none z-40"
          >
            <span className="w-28 h-1 rounded-full bg-[#0F172A]/20 dark:bg-white/25" />
          </div>

          {/* Scoped Portal Target for Bottom Sheets & Dialogs so they stay inside the Phone Screen */}
          <div
            id="phone-overlay-root"
            className="pointer-events-none absolute inset-0 z-50"
          />
        </div>
      </div>
    </div>
  );
}

export function BrandLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dims =
    size === 'lg'
      ? 'w-12 h-12 rounded-2xl'
      : size === 'sm'
        ? 'w-7 h-7 rounded-lg'
        : 'w-9 h-9 rounded-xl';

  return (
    <div
      className={`${dims} overflow-hidden shrink-0 shadow-sm shadow-[#0F766E]/25 flex items-center justify-center`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 512 512" className="w-full h-full">
        <defs>
          <linearGradient id="medilist-brand-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0F766E" />
            <stop offset="100%" stopColor="#0B4F6C" />
          </linearGradient>
        </defs>
        <rect width="512" height="512" fill="url(#medilist-brand-grad)" />
        <rect x="64" y="64" width="384" height="384" rx="76" fill="#FFFFFF" fillOpacity="0.10" />
        <rect x="122" y="128" width="114" height="114" rx="28" fill="#FFFFFF" />
        <rect x="167" y="153" width="24" height="64" rx="8" fill="#0F766E" />
        <rect x="147" y="173" width="64" height="24" rx="8" fill="#0F766E" />
        <rect x="268" y="148" width="120" height="26" rx="13" fill="#FFFFFF" />
        <rect x="268" y="198" width="88" height="22" rx="11" fill="#99F6E4" />
        <rect x="122" y="284" width="268" height="26" rx="13" fill="#FFFFFF" fillOpacity="0.94" />
        <rect x="122" y="340" width="204" height="26" rx="13" fill="#CCFBF1" fillOpacity="0.86" />
        <circle cx="368" cy="353" r="21" fill="#34D399" />
      </svg>
    </div>
  );
}

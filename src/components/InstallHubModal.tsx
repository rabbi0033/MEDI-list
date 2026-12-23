import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  GitBranch,
  Info,
  QrCode,
  Share,
  Smartphone,
  Terminal,
  Usb,
  X,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { firebaseProjectInfo } from '../lib/firebase';

interface InstallHubModalProps {
  open: boolean;
  onClose: () => void;
}

type InstallTab = 'quick' | 'apk' | 'native';

const ADB_INSTALL_CMD = 'adb install -r android/app/build/outputs/apk/debug/app-debug.apk';

function buildNativeMigrationPrompt(): string {
  return [
    'Build the MEDI list (Medicine Exchange & Mutual Due Ledger) app as a Native Android (Kotlin + Jetpack Compose) app with the exact same design, features, and cloud database:',
    `- Firebase Project ID: ${firebaseProjectInfo.projectId}`,
    `- Firestore Database ID: ${firebaseProjectInfo.databaseId}`,
    '- Single-owner Google Sign-In restricted to contact.econode.official@gmail.com',
    '- Bilingual English & Bangla (Hind Siliguri / Anek Bangla + SF Pro / Inter) with Light & Dark themes and BDT (৳) default currency',
    '- 5 bottom tabs: Dashboard (Total Receivable, Total Payable, Net Balance, Pharmacy Balances, Recent Exchanges), Pharmacies (categories + profile mutual ledger), Medicines (reusable catalog), Transactions (search, date/status filters, permanent audit trail, partial payments & +/- adjustments), and Settings (CSV/JSON backup & restore)',
    '- Preserve all existing Firestore collections: categories, pharmacies, medicines, transactions, payments, auditLogs, settings.',
  ].join('\n');
}

function LocalQrSvg({ value }: { value: string }) {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value || 'https://aistudio.google.com', {
        errorCorrectionLevel: 'M',
      });
      const size = qr.modules.size;
      const cells: Array<{ x: number; y: number }> = [];
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (qr.modules.get(y, x)) {
            cells.push({ x, y });
          }
        }
      }
      return { size, cells };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) {
    return (
      <div className="w-[148px] h-[148px] rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#64748B]">
        <QrCode className="w-10 h-10" />
      </div>
    );
  }

  const quiet = 2;
  const viewSize = matrix.size + quiet * 2;

  return (
    <div className="p-2.5 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs inline-flex items-center justify-center">
      <svg
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        className="w-[144px] h-[144px] block"
        role="img"
        aria-label="QR code to open MEDI list on your phone"
      >
        <rect width={viewSize} height={viewSize} fill="#FFFFFF" />
        {matrix.cells.map((cell) => (
          <rect
            key={`${cell.x}-${cell.y}`}
            x={cell.x + quiet}
            y={cell.y + quiet}
            width={1}
            height={1}
            rx={0.18}
            fill="#0F172A"
          />
        ))}
      </svg>
    </div>
  );
}

export function InstallHubModal({ open, onClose }: InstallHubModalProps) {
  const { language, showToast } = useLedger();
  const { isInstallable, isIOS, install } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<InstallTab>('quick');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [installingNow, setInstallingNow] = useState(false);

  const isBn = language === 'bn';

  const appUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/`;
  }, []);

  const isLocalhost = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1';
  }, []);

  const nativePrompt = useMemo(() => buildNativeMigrationPrompt(), []);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => document.removeEventListener('keydown', handleKey, true);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setCopiedKey(null);
    }
  }, [open]);

  if (!open) return null;

  const copyText = async (key: string, text: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(toastMsg);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      showToast(
        isBn ? 'ক্লিপবোর্ডে কপি করা যায়নি, ম্যানুয়ালি কপি করুন' : 'Could not copy automatically',
        'error',
      );
    }
  };

  const handleDirectInstall = async () => {
    if (!isInstallable || installingNow) return;
    setInstallingNow(true);
    try {
      const accepted = await install();
      if (accepted) {
        showToast(isBn ? 'MEDI list ইনস্টল শুরু হয়েছে' : 'MEDI list installation started');
        onClose();
      }
    } finally {
      setInstallingNow(false);
    }
  };

  const tabs: Array<{ id: InstallTab; label: string }> = [
    { id: 'quick', label: isBn ? 'ফোনে ১-ট্যাপ' : 'Phone Quick' },
    { id: 'apk', label: isBn ? 'APK ও USB' : 'APK & USB' },
    { id: 'native', label: isBn ? 'AI Studio বাটন' : 'Native Info' },
  ];

  const dialogContent = (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 bg-[#0B0E11]/60 backdrop-blur-[4px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'ফোনে MEDI list ইনস্টল করুন' : 'Install MEDI list on Phone'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-[440px] max-h-[88dvh] bg-white dark:bg-[#151920] border-t sm:border border-[#E2E8F0] dark:border-[#252C38] rounded-t-[28px] sm:rounded-[28px] shadow-[0_24px_64px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden animate-sheet-spring sm:animate-modal-enter pb-safe sm:pb-0">
        {/* Mobile Drag Handle */}
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[#CBD5E1] dark:bg-[#333B4A]" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#EEF2F6] dark:border-[#202631] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
              <Smartphone className="w-[18px] h-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight truncate">
                {isBn ? 'ফোনে MEDI list ইনস্টল করুন' : 'Install MEDI list'}
              </h2>
              <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {isBn ? 'অ্যান্ড্রয়েড অ্যাপ ও ১-ক্লিক ইনস্টল হাব' : 'Android APK, USB & 1-Tap Phone Setup'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close install dialog'}
            className="min-w-[40px] min-h-[40px] -mr-1.5 rounded-full flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#222833] active:scale-90 transition-all cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 pt-3.5 shrink-0">
          <div
            role="tablist"
            aria-label={isBn ? 'ইনস্টল পদ্ধতি' : 'Install methods'}
            className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#F1F5F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934]"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] px-2 rounded-xl text-[12px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-[#1E2530] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#E2E8F0]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {activeTab === 'quick' && (
            <div className="space-y-4 animate-panel-expand">
              {isInstallable && (
                <button
                  type="button"
                  disabled={installingNow}
                  onClick={() => void handleDirectInstall()}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-[#0F766E]/25 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{isBn ? 'এই ডিভাইসে এখনই ইনস্টল করুন' : 'Install App on This Device'}</span>
                </button>
              )}

              {/* Local QR Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#F0FDFA]/80 via-[#F8FAFC] to-white dark:from-[#0C2224]/70 dark:via-[#0F141B] dark:to-[#0B0E11] border border-[#0F766E]/20 dark:border-[#2DD4BF]/20 flex flex-col items-center text-center space-y-3">
                <LocalQrSvg value={appUrl} />
                <div className="space-y-1 max-w-full">
                  <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {isBn
                      ? 'ফোনের ক্যামেরা দিয়ে QR স্ক্যান করে খুলুন'
                      : 'Scan with your Android camera to open on phone'}
                  </p>
                  <p className="text-[11px] font-data text-[#64748B] dark:text-[#94A3B8] truncate max-w-[320px] mx-auto">
                    {appUrl}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'url',
                      appUrl,
                      isBn ? 'অ্যাপের লিংক কপি হয়েছে' : 'App link copied',
                    )
                  }
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#151920] hover:border-[#0F766E]/45 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  {copiedKey === 'url' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399]" />
                      <span>{isBn ? 'কপি হয়েছে' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>{isBn ? 'লিংক কপি করুন' : 'Copy App Link'}</span>
                    </>
                  )}
                </button>

                {isLocalhost && (
                  <p className="text-[11px] text-[#D97706] dark:text-[#FBBF24] leading-relaxed">
                    {isBn
                      ? 'টিপস: ফোনে খুলতে AI Studio-র উপরের Publish বা Share বাটন থেকে লাইভ লিংক ব্যবহার করুন।'
                      : 'Tip: Use AI Studio’s Publish or Share URL so your phone can open it over the network.'}
                  </p>
                )}
              </div>

              {/* Concise Phone Steps */}
              <div className="space-y-2 text-xs text-[#334155] dark:text-[#CBD5E1]">
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {isBn ? 'ফোনে খোলার পর ২ সেকেন্ডে ইনস্টল:' : 'Install in 2 seconds on your phone:'}
                </p>
                {isIOS ? (
                  <ol className="space-y-1.5 list-decimal list-inside leading-relaxed">
                    <li>
                      {isBn ? (
                        <>
                          Safari-র নিচে <strong>Share</strong> (<Share className="w-3.5 h-3.5 inline" />) আইকনে ট্যাপ করুন।
                        </>
                      ) : (
                        <>
                          Tap <strong>Share</strong> (<Share className="w-3.5 h-3.5 inline" />) in Safari.
                        </>
                      )}
                    </li>
                    <li>
                      {isBn ? (
                        <>
                          <strong>Add to Home Screen</strong> → <strong>Add</strong> চাপুন।
                        </>
                      ) : (
                        <>
                          Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
                        </>
                      )}
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-1.5 list-decimal list-inside leading-relaxed">
                    <li>
                      {isBn
                        ? 'ফোনের Chrome ব্রাউজারে খুলে উপরের Install বাটনে ট্যাপ করুন।'
                        : 'Open in Chrome on Android and tap the Install button.'}
                    </li>
                    <li>
                      {isBn
                        ? 'অথবা Chrome মেনু (⋮) → Install app চাপলেই হোম স্ক্রিনে স্ট্যান্ডঅ্যালোন অ্যাপ হিসেবে বসে যাবে।'
                        : 'Or tap Chrome Menu (⋮) → Install app to add it as a standalone app.'}
                    </li>
                  </ol>
                )}
              </div>
            </div>
          )}

          {activeTab === 'apk' && (
            <div className="space-y-4 animate-panel-expand">
              {/* GitHub Actions Ready APK Steps */}
              <div className="p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] space-y-2.5">
                <div className="flex items-center gap-2 text-[#0F172A] dark:text-[#F8FAFC]">
                  <GitBranch className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                  <h3 className="text-xs font-bold">
                    {isBn
                      ? '১. সরাসরি রেডি Android APK ডাউনলোড (GitHub)'
                      : '1. Download Ready Android APK (GitHub Actions)'}
                  </h3>
                </div>
                <ol className="space-y-2 text-xs text-[#334155] dark:text-[#CBD5E1] list-decimal list-inside leading-relaxed">
                  <li>
                    {isBn ? (
                      <>
                        AI Studio-র উপরের ডানপাশের <strong>GitHub আইকন</strong> থেকে প্রজেক্টটি পুশ করুন।
                      </>
                    ) : (
                      <>
                        Click the <strong>GitHub icon</strong> in AI Studio’s top-right toolbar and push.
                      </>
                    )}
                  </li>
                  <li>
                    {isBn ? (
                      <>
                        GitHub-এর <strong>Actions</strong> ট্যাবে গিয়ে <strong>Build MEDI list Android APK</strong> রান হলে <strong>MEDI-list-debug.apk</strong> ডাউনলোড করুন।
                      </>
                    ) : (
                      <>
                        Open the <strong>Actions</strong> tab on GitHub and download <strong>MEDI-list-debug.apk</strong> from Artifacts.
                      </>
                    )}
                  </li>
                  <li>
                    {isBn
                      ? 'APK ফাইলটি ফোনে নিয়ে ট্যাপ করলেই ১০০% নেটিভ অ্যান্ড্রয়েড অ্যাপ হিসেবে ইনস্টল হবে।'
                      : 'Transfer the APK to your Android phone and tap to install natively.'}
                  </li>
                </ol>
              </div>

              {/* USB Debugging (ADB) Block */}
              <div className="p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#0F172A] dark:text-[#F8FAFC] min-w-0">
                    <Usb className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                    <h3 className="text-xs font-bold truncate">
                      {isBn ? '২. USB কেবলের মাধ্যমে (ADB Install)' : '2. USB Cable Debugging (ADB)'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        'adb',
                        ADB_INSTALL_CMD,
                        isBn ? 'ADB কমান্ড কপি হয়েছে' : 'ADB command copied',
                      )
                    }
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#151920] text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF] inline-flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer"
                  >
                    {copiedKey === 'adb' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{isBn ? 'কপি হয়েছে' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isBn ? 'কপি' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  {isBn
                    ? 'ফোনে Developer Options → USB Debugging চালু করে পিসিতে কেবল লাগান এবং নিচের কমান্ডটি রান করুন:'
                    : 'Enable Developer Options → USB Debugging, connect your phone via USB, and run:'}
                </p>

                <div className="p-2.5 rounded-xl bg-[#0F172A] text-[#E2E8F0] font-data text-[11px] flex items-start gap-2 overflow-x-auto">
                  <Terminal className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
                  <code className="whitespace-nowrap">{ADB_INSTALL_CMD}</code>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'native' && (
            <div className="space-y-4 animate-panel-expand">
              <div className="p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] space-y-2.5 text-xs text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                <div className="flex items-center gap-2 text-[#0F172A] dark:text-[#F8FAFC]">
                  <Info className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                  <h3 className="font-bold">
                    {isBn
                      ? 'AI Studio-র উপরের ডানপাশের ওই টুলবার বাটনটি কেন এখানে নেই?'
                      : 'Why AI Studio’s outer toolbar button differs'}
                  </h3>
                </div>
                <p>
                  {isBn
                    ? 'আপনার অন্য অ্যাপটি (subs-track-app) AI Studio-র Native Android (Kotlin) টেমপ্লেটে বানানো ছিল, তাই AI Studio নিজেই উপরের টুলবারে Install বাটন ও এমুলেটর দেখায়।'
                    : 'AI Studio only displays its outer toolbar Install button and cloud Android emulator for projects created with the Native Android (Kotlin) template.'}
                </p>
                <p>
                  {isBn
                    ? 'MEDI list যেহেতু Web (React) টেমপ্লেটে তৈরি, তাই আমরা প্রিভিউর একদম উপরে ডানপাশেই এই নিজস্ব Install বাটন বসিয়ে দিয়েছি। আর আপনি যদি কখনো নতুন Native Android টেমপ্লেটে ঠিক এই অ্যাপটিই নিতে চান, নিচের রেডি প্রম্পটটি কপি করে পেস্ট করলেই আপনার একই Firebase ডেটাবেস যুক্ত হয়ে যাবে:'
                    : 'Since MEDI list uses the Web template, this top-right Install button gives you instant QR, Chrome, APK & USB installation here. If you ever start a fresh AI Studio Android template, copy the ready prompt below to keep your exact same Firebase database:'}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-data text-[#64748B] dark:text-[#94A3B8] px-1 space-y-0.5">
                  <p>Firebase Project: {firebaseProjectInfo.projectId}</p>
                  <p>Firestore DB: {firebaseProjectInfo.databaseId}</p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'prompt',
                      nativePrompt,
                      isBn ? 'Native Android প্রম্পট কপি হয়েছে' : 'Native Android prompt copied',
                    )
                  }
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-sm shadow-[#0F766E]/25 active:scale-[0.98] transition-all cursor-pointer"
                >
                  {copiedKey === 'prompt' ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{isBn ? 'প্রম্পট কপি হয়েছে!' : 'Migration Prompt Copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 shrink-0" />
                      <span>
                        {isBn
                          ? 'Native Android প্রম্পট কপি করুন (ডেটা অক্ষুণ্ণ থাকবে)'
                          : 'Copy Native Android Prompt (Same Firebase DB)'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  return portalTarget ? createPortal(dialogContent, portalTarget) : dialogContent;
}

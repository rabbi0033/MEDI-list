import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Cloud,
  Coins,
  Database,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { formatDateTimeDisplay, formatQuantity, getValidationMessage } from '../i18n/translations';
import { firebaseProjectInfo } from '../lib/firebase';
import { isNativeAndroid } from '../lib/androidBridge';
import {
  AUTHORIZED_OWNER_EMAIL,
  SUPPORTED_CURRENCIES,
  type AppLanguage,
  type AppTheme,
  type BackupPayload,
  type CurrencyCode,
} from '../types/ledger';
import {
  escapeCsvCell,
  validateBackupJson,
  type BackupValidationResult,
} from '../utils/validation';
import { BrandLogo } from './PhoneFrame';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SettingsView() {
  const {
    t,
    language,
    setLanguage,
    theme,
    setTheme,
    currencyCode,
    setCurrency,
    user,
    isAuthorized,
    isCloudSignedIn,
    isSampleMode,
    authLoading,
    authError,
    signInWithGoogle,
    signOut,
    loadSampleDataIntoLocal,
    lastBackupAt,
    recordBackupCompleted,
    syncStatus,
    categories,
    pharmacies,
    medicines,
    transactions,
    rawTransactions,
    payments,
    auditLogs,
    pharmacySummaries,
    restoreBackup,
    showToast,
  } = useLedger();

  const nativeAndroid = isNativeAndroid();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoreValidation, setRestoreValidation] = useState<BackupValidationResult | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [sharingBackup, setSharingBackup] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [cloudDetailsOpen, setCloudDetailsOpen] = useState(false);

  const buildBackupPayload = (): { filename: string; json: string } => {
    const payload: BackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'MEDI list',
      categories,
      pharmacies,
      medicines,
      transactions: rawTransactions,
      payments,
      auditLogs,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    return {
      filename: `medi-list-backup-${stamp}.json`,
      json: JSON.stringify(payload, null, 2),
    };
  };

  const handleShareOrDriveBackup = async () => {
    if (sharingBackup) return;
    setSharingBackup(true);
    try {
      const { filename, json } = buildBackupPayload();
      const file = new File([json], filename, { type: 'application/json' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: language === 'bn' ? 'MEDI list ব্যাকআপ' : 'MEDI list Backup',
            text:
              language === 'bn'
                ? 'Google Drive বা নিরাপদ ফোল্ডারে MEDI list ব্যাকআপ সেভ করুন।'
                : 'Save your MEDI list ledger backup to Google Drive or device storage.',
          });
          recordBackupCompleted();
          showToast(
            language === 'bn'
              ? 'ব্যাকআপ ফাইল শেয়ার / ড্রাইভে পাঠানো হয়েছে'
              : 'Backup ready in Share / Google Drive',
          );
          return;
        } catch (err) {
          // If user dismissed native share sheet, don't force download
          if (err instanceof Error && err.name === 'AbortError') {
            return;
          }
        }
      }

      // Direct file download fallback when native file share is unavailable
      triggerDownload(filename, json, 'application/json;charset=utf-8');
      recordBackupCompleted();
      showToast(
        language === 'bn'
          ? 'ব্যাকআপ ফাইল ডাউনলোড হয়েছে — Google Drive-এ আপলোড করে রাখুন'
          : 'Backup file saved — upload to Google Drive for safekeeping',
      );
    } finally {
      setSharingBackup(false);
    }
  };

  const exportFullBackupJson = () => {
    const { filename, json } = buildBackupPayload();
    triggerDownload(filename, json, 'application/json;charset=utf-8');
    recordBackupCompleted();
    showToast(t.settings.exportFullJson);
  };

  const exportTransactionsCsv = () => {
    const headers = [
      'Transaction ID',
      'Date',
      'Pharmacy',
      'Type',
      'Medicine',
      'Quantity',
      'Unit',
      'Total Amount',
      'Paid Amount',
      'Remaining Amount',
      'Payment Status',
      'Notes',
    ];
    const rows = transactions.map((tx) =>
      [
        tx.id,
        tx.transactionDate,
        tx.pharmacyName,
        tx.type,
        tx.medicineName,
        tx.quantity,
        tx.unit,
        tx.totalAmount ?? '',
        tx.paidAmount,
        tx.remainingAmount,
        tx.paymentStatus,
        tx.notes,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`medi-list-transactions-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    showToast(t.settings.exportTransactionsCsv);
  };

  const exportPharmaciesCsv = () => {
    const headers = [
      'Pharmacy ID',
      'Name',
      'Category',
      'Phone',
      'Address',
      'Total Receivable',
      'Total Payable',
      'Net Balance',
      'Transaction Count',
    ];
    const rows = pharmacySummaries.map((s) =>
      [
        s.pharmacy.id,
        s.pharmacy.name,
        s.pharmacy.categoryName,
        s.pharmacy.phone,
        s.pharmacy.address,
        s.totalReceivable,
        s.totalPayable,
        s.netBalance,
        s.transactionCount,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`medi-list-pharmacies-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    showToast(t.settings.exportPharmaciesCsv);
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateBackupJson(text);
      setRestoreValidation(result);
    } catch {
      setRestoreValidation({ valid: false, errorKey: 'backup.readFailed' });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreValidation?.valid || !restoreValidation.payload || restoring) return;
    setRestoring(true);
    try {
      const res = await restoreBackup(restoreValidation.payload);
      showToast(`${t.settings.restoreSuccess} (+${formatQuantity(res.addedCount, language)})`);
      setRestoreValidation(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleLoadSample = async () => {
    if (loadingSample) return;
    setLoadingSample(true);
    try {
      await loadSampleDataIntoLocal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setLoadingSample(false);
    }
  };

  const syncLabel =
    syncStatus === 'local'
      ? language === 'bn'
        ? 'অফলাইন-প্রস্তুত · ফোনে নিরাপদে সংরক্ষিত'
        : 'Offline-ready · Saved on this device'
      : syncStatus === 'synced'
        ? t.sync.synced
        : syncStatus === 'syncing'
          ? t.sync.syncing
          : syncStatus === 'offline'
            ? t.sync.offline
            : syncStatus === 'sample'
              ? t.sync.sample
              : t.sync.error;

  const statusHeading = isSampleMode
    ? t.sync.sample
    : isCloudSignedIn
      ? user?.email || AUTHORIZED_OWNER_EMAIL
      : language === 'bn'
        ? 'ফোনের নিজস্ব হিসাব'
        : 'On-Device Local Ledger';

  const statusSubLabel = isSampleMode
    ? language === 'bn'
      ? 'স্যাম্পল প্রিভিউ'
      : 'Sample Preview'
    : isCloudSignedIn
      ? language === 'bn'
        ? 'Google ক্লাউডে অটো সিঙ্ক চালু'
        : 'Google Cloud Auto-Sync Active'
      : language === 'bn'
        ? 'স্টোরেজ মোড'
        : 'Storage Mode';

  const lastBackupText = lastBackupAt
    ? `${language === 'bn' ? 'সর্বশেষ ব্যাকআপ:' : 'Last backup:'} ${formatDateTimeDisplay(
        lastBackupAt,
        language,
      )}`
    : language === 'bn'
      ? 'এখনো ব্যাকআপ নেওয়া হয়নি — ড্রাইভে সেভ করে রাখুন'
      : 'No backup yet — save a copy to Google Drive';

  const activeCurrency = SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode);
  const isLedgerEmpty = pharmacies.length === 0 && transactions.length === 0 && !isSampleMode;

  return (
    <div className="space-y-4 pb-2">
      <h1 className="sr-only">{t.settings.title}</h1>

      {/* 1. Native Mobile Ledger Storage & Backup Status Card */}
      <section className="bg-gradient-to-br from-[#F0FDFA] via-white to-[#ECFEFF]/55 dark:from-[#0B2324]/85 dark:via-[#151920] dark:to-[#121922] border border-[#0F766E]/22 dark:border-[#2DD4BF]/22 rounded-2xl p-3.5 shadow-[0_4px_14px_rgba(15,118,110,0.08)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.28)] animate-stagger-1">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0F766E] to-[#0B4F6C] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#0F766E]/25">
            {isCloudSignedIn ? (
              <Cloud className="w-5 h-5" strokeWidth={2.1} />
            ) : (
              <HardDrive className="w-5 h-5" strokeWidth={2.1} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {statusSubLabel}
            </p>
            <p className="text-[13.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {statusHeading}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF] truncate">
              {syncLabel}
            </p>
          </div>
        </div>
        <div className="mt-2.5 pt-2.5 border-t border-[#0F766E]/12 dark:border-[#2DD4BF]/12 flex items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
          <span className="truncate">{lastBackupText}</span>
        </div>
      </section>

      {/* 2. Mobile Preferences Group (Language, Appearance, Currency) */}
      <div className="space-y-2 animate-stagger-2">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
          {language === 'bn' ? 'অ্যাপের পছন্দসমূহ' : 'Preferences'}
        </p>

        <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl divide-y divide-[#EEF2F6] dark:divide-[#202631] shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
          {/* Language */}
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                  <Languages className="w-3.5 h-3.5" />
                </span>
                {t.settings.languageTitle}
              </h2>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                {language === 'bn' ? 'বাংলা' : 'English'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0B0E11]">
              {(
                [
                  { id: 'en', label: t.settings.english },
                  { id: 'bn', label: t.settings.bangla },
                ] as Array<{ id: AppLanguage; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void setLanguage(opt.id)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer ${
                    language === opt.id
                      ? 'bg-white dark:bg-[#1B222D] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                      : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme */}
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                  <Palette className="w-3.5 h-3.5" />
                </span>
                {t.settings.themeTitle}
              </h2>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                {theme === 'light'
                  ? t.settings.themeLight
                  : theme === 'dark'
                    ? t.settings.themeDark
                    : t.settings.themeSystem}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0B0E11]">
              {(
                [
                  { id: 'light', label: t.settings.themeLight, icon: Sun },
                  { id: 'dark', label: t.settings.themeDark, icon: Moon },
                  {
                    id: 'system',
                    label: language === 'en' ? 'System' : 'সিস্টেম',
                    icon: Monitor,
                  },
                ] as Array<{ id: AppTheme; label: string; icon: typeof Sun }>
              ).map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void setTheme(opt.id)}
                    className={`min-h-[40px] px-2 py-1.5 rounded-lg text-[11.5px] font-semibold active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                      theme === opt.id
                        ? 'bg-white dark:bg-[#1B222D] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                        : 'text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Currency — Native 5-Chip Tap Grid */}
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                  <Coins className="w-3.5 h-3.5" />
                </span>
                {t.settings.currencyTitle}
              </h2>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate max-w-[155px]">
                {activeCurrency
                  ? language === 'bn'
                    ? activeCurrency.labelBn
                    : activeCurrency.labelEn
                  : currencyCode}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label={t.settings.currencyTitle}
              className="grid grid-cols-5 gap-1.5"
            >
              {SUPPORTED_CURRENCIES.map((c) => {
                const active = currencyCode === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={language === 'bn' ? c.labelBn : c.labelEn}
                    onClick={() => void setCurrency(c.code as CurrencyCode)}
                    className={`min-h-[50px] py-1.5 px-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all cursor-pointer ${
                      active
                        ? 'border-[#0F766E] dark:border-[#2DD4BF] bg-gradient-to-b from-[#F0FDFA] to-[#CCFBF1]/50 dark:from-[#0E2A2B] dark:to-[#122227] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                        : 'border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-[#475569] dark:text-[#94A3B8]'
                    }`}
                  >
                    <span className="text-base font-bold leading-none">{c.symbol}</span>
                    <span className="text-[10px] font-semibold tracking-tight leading-none">
                      {c.code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* 3. Safe Backup, Drive Share & Non-Destructive Merge Restore */}
      <div className="space-y-2 animate-stagger-3">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
          {language === 'bn' ? 'ব্যাকআপ ও রিকভারি' : 'Backup & Recovery'}
        </p>

        <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl p-3.5 space-y-3 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
          {/* Compact 3-Stat Ledger Footprint Bar */}
          <div className="grid grid-cols-3 gap-1.5 p-2 rounded-xl bg-[#F8FAFC] dark:bg-[#0B0E11] border border-[#EEF2F6] dark:border-[#202631]">
            <div className="text-center py-0.5">
              <p className="text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {formatQuantity(pharmacies.length, language)}
              </p>
              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {t.nav.pharmacies}
              </p>
            </div>
            <div className="text-center py-0.5 border-x border-[#E2E8F0] dark:border-[#232934]">
              <p className="text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {formatQuantity(medicines.length, language)}
              </p>
              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {t.nav.medicines}
              </p>
            </div>
            <div className="text-center py-0.5">
              <p className="text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {formatQuantity(transactions.length, language)}
              </p>
              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {t.nav.transactions}
              </p>
            </div>
          </div>

          {/* Primary 1-Tap Backup to Google Drive / Share */}
          <button
            type="button"
            data-testid="backup-share-btn"
            disabled={sharingBackup}
            onClick={() => void handleShareOrDriveBackup()}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] disabled:opacity-60 text-white text-[13px] font-semibold shadow-sm shadow-[#0F766E]/25 inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>
              {language === 'bn'
                ? 'Google Drive-এ ব্যাকআপ / শেয়ার করুন'
                : 'Backup to Google Drive / Share'}
            </span>
          </button>

          {/* Secondary JSON Download + Merge Restore Row */}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleBackupFileSelected(e)}
            className="hidden"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={exportFullBackupJson}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC]/80 dark:bg-[#0B0E11]/80 active:scale-[0.97] text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <FileJson className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span className="truncate">
                {language === 'bn' ? 'JSON ডাউনলোড' : 'Save JSON'}
              </span>
            </button>

            <button
              type="button"
              data-testid="restore-merge-btn"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] active:bg-[#F4F7F9] dark:active:bg-[#1C212B] text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span className="truncate">
                {language === 'bn' ? 'রিস্টোর ও মার্জ' : 'Restore & Merge'}
              </span>
            </button>
          </div>

          {restoreValidation && !restoreValidation.valid && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#DC2626]/5 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#FB7185]"
            >
              {getValidationMessage(language, restoreValidation.errorKey || 'backup.invalidJson')}
            </div>
          )}

          {restoreValidation?.valid && restoreValidation.summary && (
            <div className="p-3.5 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] space-y-3 animate-panel-expand">
              <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.settings.restorePreviewTitle}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {t.nav.pharmacies}: {formatQuantity(restoreValidation.summary.pharmacies, language)}{' '}
                · {t.nav.medicines}:{' '}
                {formatQuantity(restoreValidation.summary.medicines, language)} ·{' '}
                {t.nav.transactions}:{' '}
                {formatQuantity(restoreValidation.summary.transactions, language)} ·{' '}
                {t.payments.sectionTitle}:{' '}
                {formatQuantity(restoreValidation.summary.payments, language)}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRestoreValidation(null)}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-xs font-medium text-[#64748B] cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void handleConfirmRestore()}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {restoring ? t.settings.restoring : t.settings.confirmRestore}
                </button>
              </div>
            </div>
          )}

          {/* 2-Column Tactile CSV Export Tiles */}
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={exportTransactionsCsv}
              className="min-h-[56px] p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC]/80 dark:bg-[#0B0E11]/80 active:scale-[0.97] transition-all flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="w-8 h-8 rounded-lg bg-[#059669]/12 dark:bg-[#34D399]/18 text-[#059669] dark:text-[#34D399] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                  {language === 'bn' ? 'লেনদেন CSV' : 'Ledger CSV'}
                </span>
                <span className="block text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                  {language === 'bn' ? 'এক্সেল ফাইল' : 'Spreadsheet'}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={exportPharmaciesCsv}
              className="min-h-[56px] p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC]/80 dark:bg-[#0B0E11]/80 active:scale-[0.97] transition-all flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="w-8 h-8 rounded-lg bg-[#0F766E]/12 dark:bg-[#2DD4BF]/18 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                  {language === 'bn' ? 'ফার্মেসি CSV' : 'Pharmacy CSV'}
                </span>
                <span className="block text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                  {language === 'bn' ? 'ব্যালেন্স রিপোর্ট' : 'Balance list'}
                </span>
              </span>
            </button>
          </div>

          {/* Optional sample loader when starting with an empty ledger */}
          {isLedgerEmpty && (
            <button
              type="button"
              data-testid="load-sample-btn"
              disabled={loadingSample}
              onClick={() => void handleLoadSample()}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-dashed border-[#0F766E]/35 dark:border-[#2DD4BF]/35 bg-[#F0FDFA]/50 dark:bg-[#0E2627]/40 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                {language === 'bn' ? 'নমুনা হিসাব লোড করে দেখুন' : 'Load Sample Ledger Data'}
              </span>
            </button>
          )}
        </section>
      </div>

      {/* 4. Optional Google Cloud Auto-Sync (Web Browser ONLY — hidden on Android APK) */}
      {!nativeAndroid && (
        <div className="space-y-2 animate-stagger-4">
          <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            {language === 'bn' ? 'Google ক্লাউড সিঙ্ক (ঐচ্ছিক)' : 'Google Cloud Sync (Optional)'}
          </p>

          <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl divide-y divide-[#EEF2F6] dark:divide-[#202631] shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
            {isCloudSignedIn ? (
              <>
                <div>
                  <button
                    type="button"
                    onClick={() => setCloudDetailsOpen((v) => !v)}
                    aria-expanded={cloudDetailsOpen}
                    className="w-full min-h-[50px] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left active:bg-[#F8FAFC] dark:active:bg-[#1B222D] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                        <Cloud className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-[13px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                          {user?.email || AUTHORIZED_OWNER_EMAIL}
                        </span>
                        <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {syncLabel}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-[#94A3B8] shrink-0 transition-transform duration-200 ${
                        cloudDetailsOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {cloudDetailsOpen && (
                    <div className="px-3.5 pb-3.5 pt-1 animate-panel-expand">
                      <div className="p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B0E11] border border-[#EEF2F6] dark:border-[#202631] text-[11px] text-[#64748B] dark:text-[#94A3B8] space-y-1 font-data break-all">
                        <p className="inline-flex items-center gap-1.5 font-sans font-semibold text-[#334155] dark:text-[#CBD5E1]">
                          <Database className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                          Firebase Cloud Firestore
                        </p>
                        <p>
                          {t.settings.firebaseProjectLabel}: {firebaseProjectInfo.projectId}
                        </p>
                        <p>
                          {t.settings.firestoreDbLabel}: {firebaseProjectInfo.databaseId}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-3.5">
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#DC2626]/25 dark:border-[#FB7185]/25 bg-[#FEF2F2]/60 dark:bg-[#260D13]/40 text-[#DC2626] dark:text-[#FB7185] active:scale-[0.98] text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    {language === 'bn' ? 'ক্লাউড সিঙ্ক বিচ্ছিন্ন করুন' : 'Disconnect Cloud Sync'}
                  </button>
                </div>
              </>
            ) : (
              <div className="p-3.5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0 mt-0.5">
                    <Cloud className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {language === 'bn'
                        ? 'Google দিয়ে ক্লাউড ব্যাকআপ ও সিঙ্ক'
                        : 'Auto-Merge Cloud Sync with Google'}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug mt-0.5">
                      {language === 'bn'
                        ? 'সাইন ইন করলে আপনার লোকাল ও ক্লাউডের সব হিসাব কোনো ডেটা না হারিয়েই অটো মার্জ হয়ে যাবে।'
                        : 'Sign in with the owner Google account to auto-merge your local ledger with Cloud Firestore.'}
                    </p>
                  </div>
                </div>

                {user && !isAuthorized && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-xl bg-[#DC2626]/6 border border-[#DC2626]/20 text-[11px] text-[#DC2626] dark:text-[#FB7185] flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="break-all">
                        {t.auth.unauthorizedBody} ({user.email})
                      </p>
                      <button
                        type="button"
                        onClick={() => void signOut()}
                        className="font-semibold underline cursor-pointer"
                      >
                        {t.auth.signOut}
                      </button>
                    </div>
                  </div>
                )}

                {authError && (
                  <p className="text-[11px] text-[#DC2626] dark:text-[#FB7185]">{authError}</p>
                )}

                <button
                  type="button"
                  data-testid="web-google-sync-btn"
                  disabled={authLoading}
                  onClick={() => void signInWithGoogle()}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#0F766E]/30 dark:border-[#2DD4BF]/30 bg-[#F0FDFA] dark:bg-[#0E2627] text-[#0F766E] dark:text-[#2DD4BF] text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <Cloud className="w-4 h-4 shrink-0" />
                  <span>
                    {authLoading
                      ? t.auth.signingIn
                      : language === 'bn'
                        ? 'Google দিয়ে সিঙ্ক চালু করুন'
                        : 'Connect Google Cloud Sync'}
                  </span>
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* 5. App Info */}
      <div className="space-y-2 animate-stagger-4">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
          {language === 'bn' ? 'অ্যাপ তথ্য' : 'About App'}
        </p>

        <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                  {t.app.name}
                </h2>
                <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {t.app.version}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug mt-0.5">
                {t.settings.appInfoDesc}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

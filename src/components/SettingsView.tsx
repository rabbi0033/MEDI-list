import React, { useRef, useState } from 'react';
import {
  Cloud,
  Download,
  FileJson,
  FileSpreadsheet,
  Languages,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { formatQuantity, getValidationMessage } from '../i18n/translations';
import { firebaseProjectInfo } from '../lib/firebase';
import { isNativeAndroid } from '../lib/androidBridge';
import {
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
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';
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

interface SettingsViewProps {
  onOpenInstallHub?: () => void;
}

export function SettingsView({ onOpenInstallHub }: SettingsViewProps) {
  const {
    t,
    language,
    setLanguage,
    theme,
    setTheme,
    currencyCode,
    setCurrency,
    user,
    isSampleMode,
    syncStatus,
    signOut,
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

  const { isInstalled } = usePWAInstall();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoreValidation, setRestoreValidation] = useState<BackupValidationResult | null>(null);
  const [restoring, setRestoring] = useState(false);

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

  const exportFullBackupJson = () => {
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
    triggerDownload(
      `medi-list-backup-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    showToast(t.settings.exportFullJson);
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

  const syncLabel =
    syncStatus === 'synced'
      ? t.sync.synced
      : syncStatus === 'syncing'
        ? t.sync.syncing
        : syncStatus === 'offline'
          ? t.sync.offline
          : syncStatus === 'sample'
            ? t.sync.sample
            : t.sync.error;

  return (
    <div className="space-y-4">
      <h1 className="sr-only">{t.settings.title}</h1>

      {/* Install MEDI list on Phone (PWA — hidden when already installed or inside native Android APK) */}
      {!isInstalled && !isNativeAndroid() && (
        <section className="bg-gradient-to-br from-[#F0FDFA] via-white to-[#ECFEFF]/55 dark:from-[#0B2324]/85 dark:via-[#151920] dark:to-[#151920] border border-[#0F766E]/25 dark:border-[#2DD4BF]/25 rounded-2xl p-4 space-y-3 shadow-[0_4px_14px_rgba(15,118,110,0.08)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.28)] animate-stagger-1">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0F766E]/18 to-[#0B4F6C]/12 dark:from-[#2DD4BF]/22 dark:to-[#0F766E]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {language === 'bn' ? 'ফোনে অ্যাপ হিসেবে ইনস্টল করুন' : 'Install MEDI list App'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-snug">
                {language === 'bn'
                  ? 'হোম স্ক্রিনে যোগ করুন এবং অফলাইনেও দ্রুত পূর্ণ-স্ক্রিন অ্যাপ হিসেবে ব্যবহার করুন।'
                  : 'Add to your home screen for full-screen mobile access and instant launch.'}
              </p>
            </div>
          </div>
          <PWAInstallButton onOpenHub={onOpenInstallHub} />
        </section>
      )}

      {/* Language, Theme & Currency */}
      <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl divide-y divide-[#EEF2F6] dark:divide-[#202631] shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)] animate-stagger-2">
        {/* Language */}
        <div className="p-4 space-y-2.5">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-2">
              <Languages className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              {t.settings.languageTitle}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.settings.languageDesc}
            </p>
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
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  language === opt.id
                    ? 'bg-white dark:bg-[#151920] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Theme */}
        <div className="p-4 space-y-2.5">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.settings.themeTitle}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.settings.themeDesc}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0B0E11]">
            {(
              [
                { id: 'light', label: t.settings.themeLight, icon: Sun },
                { id: 'dark', label: t.settings.themeDark, icon: Moon },
                { id: 'system', label: t.settings.themeSystem, icon: Monitor },
              ] as Array<{ id: AppTheme; label: string; icon: typeof Sun }>
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void setTheme(opt.id)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                    theme === opt.id
                      ? 'bg-white dark:bg-[#151920] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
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

        {/* Currency Display */}
        <div className="p-4 space-y-2.5">
          <div className="space-y-0.5">
            <label
              htmlFor="currency-select"
              className="block text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]"
            >
              {t.settings.currencyTitle}
            </label>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.settings.currencyDesc}
            </p>
          </div>
          <select
            id="currency-select"
            value={currencyCode}
            onChange={(e) => void setCurrency(e.target.value as CurrencyCode)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {language === 'bn' ? c.labelBn : c.labelEn}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Data Export & Backup Restore */}
      <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl divide-y divide-[#EEF2F6] dark:divide-[#202631]">
        <div className="p-4 space-y-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-2">
              <Download className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              {t.settings.backupTitle}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.settings.backupDesc}
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={exportTransactionsCsv}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] active:bg-[#F4F7F9] dark:active:bg-[#1C212B] text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#059669]" />
              {t.settings.exportTransactionsCsv}
            </button>
            <button
              type="button"
              onClick={exportPharmaciesCsv}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] active:bg-[#F4F7F9] dark:active:bg-[#1C212B] text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
              {t.settings.exportPharmaciesCsv}
            </button>
            <button
              type="button"
              onClick={exportFullBackupJson}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B4F6C] hover:bg-[#093E55] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
            >
              <FileJson className="w-4 h-4" />
              {t.settings.exportFullJson}
            </button>
          </div>
        </div>

        {/* Restore Backup */}
        <div className="p-4 space-y-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              {t.settings.restoreTitle}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.settings.restoreDesc}
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleBackupFileSelected(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] active:bg-[#F4F7F9] dark:active:bg-[#1C212B] text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#64748B]" />
            {t.settings.selectBackupFile}
          </button>

          {restoreValidation && !restoreValidation.valid && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#DC2626]/5 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#FB7185]"
            >
              {getValidationMessage(language, restoreValidation.errorKey || 'backup.invalidJson')}
            </div>
          )}

          {restoreValidation?.valid && restoreValidation.summary && (
            <div className="p-3.5 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] space-y-3">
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
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-xs font-medium text-[#64748B] cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void handleConfirmRestore()}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {restoring ? t.settings.restoring : t.settings.confirmRestore}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Account, Cloud Sync & App Info */}
      <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl divide-y divide-[#EEF2F6] dark:divide-[#202631]">
        <div className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            {t.settings.accountTitle}
          </h2>
          <div className="space-y-2 text-xs">
            <div className="p-3 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934]">
              <span className="block text-[#64748B] dark:text-[#94A3B8]">
                {t.settings.signedInAs}
              </span>
              <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] break-all mt-0.5 block">
                {isSampleMode ? t.sync.sample : user?.email || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934]">
              <span className="block text-[#64748B] dark:text-[#94A3B8]">
                {t.settings.syncStatusLabel}
              </span>
              <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] mt-0.5 block">
                {syncLabel}
              </span>
            </div>
          </div>

          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] space-y-0.5 font-data break-all">
            <p>
              {t.settings.firebaseProjectLabel}: {firebaseProjectInfo.projectId}
            </p>
            <p>
              {t.settings.firestoreDbLabel}: {firebaseProjectInfo.databaseId}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#DC2626]/30 text-[#DC2626] dark:text-[#FB7185] active:bg-[#DC2626]/5 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t.settings.signOut}
          </button>
        </div>

        <div className="p-4 flex items-start gap-3">
          <BrandLogo size="md" />
          <div className="space-y-1 min-w-0">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              {t.app.name}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {t.settings.appInfoDesc}
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {t.app.name} · {t.app.version}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  CloudOff,
  Download,
  Languages,
  LayoutDashboard,
  Moon,
  Pill,
  Plus,
  ReceiptText,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { LedgerProvider, useLedger } from './context/LedgerContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { PharmaciesView } from './components/PharmaciesView';
import { MedicinesView } from './components/MedicinesView';
import { TransactionsView, type QuickActionMode } from './components/TransactionsView';
import { SettingsView } from './components/SettingsView';
import { AddTransactionModal } from './components/AddTransactionModal';
import { TransactionDetailModal } from './components/TransactionDetailModal';
import { InstallHubModal } from './components/InstallHubModal';
import { BrandLogo, PhoneFrame } from './components/PhoneFrame';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  hideAndroidSplash,
  isNativeAndroid,
  registerAndroidBackHandler,
  syncAndroidStatusBar,
} from './lib/androidBridge';
import type {
  EnrichedTransaction,
  NavTab,
  PaymentStatus,
  TransactionType,
} from './types/ledger';

export interface TransactionFilterPreset {
  key: number;
  search?: string;
  paymentStatus?: PaymentStatus;
  type?: TransactionType;
  dueOnly?: boolean;
}

function AppShell() {
  const {
    authReady,
    user,
    isAuthorized,
    isSampleMode,
    exitSampleMode,
    dataLoading,
    dataError,
    syncStatus,
    language,
    setLanguage,
    theme,
    setTheme,
    pharmacies,
    t,
    toast,
    clearToast,
  } = useLedger();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<string | null>(null);
  const [addTxModalOpen, setAddTxModalOpen] = useState(false);
  const [addTxDefaultPharmacyId, setAddTxDefaultPharmacyId] = useState<string | undefined>(
    undefined,
  );
  const [detailTransactionId, setDetailTransactionId] = useState<string | null>(null);
  const [detailInitialPanel, setDetailInitialPanel] = useState<QuickActionMode>('overview');
  const [detailOpenKey, setDetailOpenKey] = useState(0);
  const [openAddPharmacySignal, setOpenAddPharmacySignal] = useState(0);
  const [openAddMedicineSignal, setOpenAddMedicineSignal] = useState(0);
  const [txFilterPreset, setTxFilterPreset] = useState<TransactionFilterPreset | null>(null);
  const [installHubOpen, setInstallHubOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const { isInstallable, isInstalled, install: triggerPwaInstall } = usePWAInstall();

  const canShowInstall = !isNativeAndroid() && !isInstalled;
  const installButtonLabel = language === 'bn' ? 'ইনস্টল' : 'Install';

  const handleMobileInstallClick = async () => {
    if (isInstallable) {
      const accepted = await triggerPwaInstall();
      if (accepted) return;
    }
    setInstallHubOpen(true);
  };

  // Hide native Android splash screen once auth state resolves
  useEffect(() => {
    if (authReady) {
      void hideAndroidSplash();
    }
  }, [authReady]);

  // Keep Android system status bar matched to active Light/Dark theme
  useEffect(() => {
    const syncBar = () => {
      const isDarkNow =
        theme === 'dark' ||
        (theme === 'system' &&
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches);
      void syncAndroidStatusBar(isDarkNow);
    };
    syncBar();
    if (theme === 'system' && typeof window !== 'undefined') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', syncBar);
      return () => mq.removeEventListener('change', syncBar);
    }
    return undefined;
  }, [theme]);

  // Handle Android hardware/gesture back button cleanly
  useEffect(() => {
    let cleanup = () => {};
    void registerAndroidBackHandler(() => {
      if (installHubOpen) {
        setInstallHubOpen(false);
        return true;
      }
      if (detailTransactionId) {
        setDetailTransactionId(null);
        return true;
      }
      if (addTxModalOpen) {
        setAddTxModalOpen(false);
        return true;
      }
      if (selectedPharmacyId) {
        setSelectedPharmacyId(null);
        return true;
      }
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        return true;
      }
      return false;
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup();
  }, [installHubOpen, detailTransactionId, addTxModalOpen, selectedPharmacyId, activeTab]);

  if (!authReady) {
    return (
      <PhoneFrame>
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-3">
          <BrandLogo size="lg" />
          <p className="text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
            {t.common.loading}
          </p>
        </div>
      </PhoneFrame>
    );
  }

  if (!isSampleMode && (!user || !isAuthorized)) {
    return (
      <PhoneFrame
        showPreviewInstall={canShowInstall}
        onOpenInstall={() => setInstallHubOpen(true)}
        installLabel={installButtonLabel}
      >
        <AuthGate />
        <InstallHubModal open={installHubOpen} onClose={() => setInstallHubOpen(false)} />
      </PhoneFrame>
    );
  }

  const navItems: Array<{
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
  }> = [
    {
      id: 'dashboard',
      label: t.nav.dashboard,
      shortLabel: language === 'bn' ? 'হোম' : 'Home',
      icon: LayoutDashboard,
    },
    {
      id: 'pharmacies',
      label: t.nav.pharmacies,
      shortLabel: language === 'bn' ? 'ফার্মেসি' : 'Pharmacy',
      icon: Building2,
    },
    {
      id: 'medicines',
      label: t.nav.medicines,
      shortLabel: language === 'bn' ? 'ওষুধ' : 'Medicine',
      icon: Pill,
    },
    {
      id: 'transactions',
      label: t.nav.transactions,
      shortLabel: language === 'bn' ? 'লেনদেন' : 'Ledger',
      icon: ReceiptText,
    },
    {
      id: 'settings',
      label: t.nav.settings,
      shortLabel: language === 'bn' ? 'সেটিংস' : 'Settings',
      icon: Settings,
    },
  ];

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleTabChange = (tab: NavTab) => {
    setActiveTab(tab);
    setSelectedPharmacyId(null);
    setOpenAddPharmacySignal(0);
    setOpenAddMedicineSignal(0);
    scrollToTop();
  };

  const handleOpenAddTransaction = (pharmacyId?: string) => {
    setAddTxDefaultPharmacyId(pharmacyId);
    setAddTxModalOpen(true);
  };

  const handleSelectPharmacyFromDashboard = (pharmacyId: string) => {
    setSelectedPharmacyId(pharmacyId);
    setActiveTab('pharmacies');
    scrollToTop();
  };

  const handleOpenAddPharmacy = () => {
    setSelectedPharmacyId(null);
    setActiveTab('pharmacies');
    setOpenAddPharmacySignal((n) => n + 1);
    scrollToTop();
  };

  const handleSelectTransaction = (
    tx: EnrichedTransaction,
    initialPanel: QuickActionMode = 'overview',
  ) => {
    setDetailInitialPanel(initialPanel);
    setDetailOpenKey((k) => k + 1);
    setDetailTransactionId(tx.id);
  };

  const handleOpenUnpricedTransactions = () => {
    setSelectedPharmacyId(null);
    setTxFilterPreset({ key: Date.now(), paymentStatus: 'no_amount', search: '' });
    setActiveTab('transactions');
    scrollToTop();
  };

  const handleOpenReceivableDues = () => {
    setSelectedPharmacyId(null);
    setTxFilterPreset({ key: Date.now(), type: 'given', dueOnly: true, search: '' });
    setActiveTab('transactions');
    scrollToTop();
  };

  const handleOpenPayableDues = () => {
    setSelectedPharmacyId(null);
    setTxFilterPreset({ key: Date.now(), type: 'received', dueOnly: true, search: '' });
    setActiveTab('transactions');
    scrollToTop();
  };

  const handleOpenMedicineTransactions = (medicineName: string) => {
    setSelectedPharmacyId(null);
    setTxFilterPreset({ key: Date.now(), search: medicineName, paymentStatus: undefined });
    setActiveTab('transactions');
    scrollToTop();
  };

  const selectedPharmacy =
    activeTab === 'pharmacies' && selectedPharmacyId
      ? pharmacies.find((p) => p.id === selectedPharmacyId) ?? null
      : null;

  const isDashboard = activeTab === 'dashboard' && !selectedPharmacy;
  const topTitle = selectedPharmacy
    ? selectedPharmacy.name
    : isDashboard
      ? t.app.name
      : navItems.find((item) => item.id === activeTab)?.label ?? t.app.name;

  const showFloatingAdd = activeTab !== 'settings';
  const floatingAction =
    activeTab === 'pharmacies'
      ? {
          label: t.pharmacies.addPharmacy,
          ariaLabel: t.pharmacies.addPharmacy,
          onClick: () => setOpenAddPharmacySignal((n) => n + 1),
        }
      : activeTab === 'medicines'
        ? {
            label: t.medicines.addMedicine,
            ariaLabel: t.medicines.addMedicine,
            onClick: () => setOpenAddMedicineSignal((n) => n + 1),
          }
        : {
            label: t.nav.quickAdd,
            ariaLabel: t.nav.addTransaction,
            onClick: () => handleOpenAddTransaction(),
          };
  const viewKey = `${activeTab}-${selectedPharmacyId ?? 'root'}`;

  return (
    <PhoneFrame
      showPreviewInstall={canShowInstall}
      onOpenInstall={() => setInstallHubOpen(true)}
      installLabel={installButtonLabel}
    >
      {/* Compact Native App Top Bar (52px) */}
      <header className="shrink-0 z-30 pt-safe sm:pt-0 bg-white/95 dark:bg-[#151920]/95 backdrop-blur-md border-b border-[#E2E8F0] dark:border-[#232934]">
        <div className="h-[52px] px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedPharmacy ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedPharmacyId(null);
                  scrollToTop();
                }}
                aria-label={t.pharmacies.backToList}
                className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#0F172A] dark:text-[#F8FAFC] active:bg-[#F1F5F9] dark:active:bg-[#222833] active:scale-95 transition-all shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <BrandLogo size="sm" />
            )}
            <div className="min-w-0">
              <span className="block text-[15px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {topTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canShowInstall && (
              <button
                type="button"
                data-testid="mobile-install-btn"
                onClick={() => void handleMobileInstallClick()}
                aria-label={language === 'bn' ? 'ফোনে অ্যাপ ইনস্টল করুন' : 'Install app on phone'}
                className="sm:hidden min-w-[44px] min-h-[44px] rounded-xl border border-[#0F766E]/30 dark:border-[#2DD4BF]/30 bg-[#0F766E]/10 dark:bg-[#2DD4BF]/12 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" strokeWidth={2.2} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const currentlyDark =
                  theme === 'dark' ||
                  (theme === 'system' &&
                    typeof document !== 'undefined' &&
                    document.documentElement.classList.contains('dark'));
                void setTheme(currentlyDark ? 'light' : 'dark');
              }}
              aria-label="Toggle theme"
              className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              {theme === 'dark' ||
              (theme === 'system' &&
                typeof document !== 'undefined' &&
                document.documentElement.classList.contains('dark')) ? (
                <Sun className="w-4 h-4 text-[#FBBF24]" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void setLanguage(language === 'en' ? 'bn' : 'en')}
              aria-label="Switch language"
              className="min-h-[44px] px-3 py-1 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Sample Preview Banner (only when explicitly in Sample Mode) */}
      {isSampleMode && (
        <div className="shrink-0 bg-[#0B4F6C] text-white px-3.5 py-1.5 text-[11px] flex items-center justify-between gap-2">
          <span className="leading-snug truncate">{t.app.sampleModeBanner}</span>
          <button
            type="button"
            onClick={exitSampleMode}
            className="underline font-semibold text-[#99F6E4] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.app.exitSample}
          </button>
        </div>
      )}

      {/* Offline Banner */}
      {syncStatus === 'offline' && !isSampleMode && (
        <div className="shrink-0 bg-[#FEF3C7] dark:bg-[#451A03] text-[#92400E] dark:text-[#FDE68A] px-4 py-1.5 text-xs flex items-center gap-2">
          <CloudOff className="w-3.5 h-3.5 shrink-0" />
          <span>{t.sync.offline}</span>
        </div>
      )}

      {/* Real Database Error Banner */}
      {dataError && (
        <div
          role="alert"
          className="shrink-0 bg-[#FEE2E2] dark:bg-[#450A0A] text-[#991B1B] dark:text-[#FECACA] px-4 py-2 text-xs flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="break-all">{dataError}</span>
        </div>
      )}

      {/* Scrollable Phone Content Area + Floating FAB scoped strictly ABOVE bottom nav */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <main
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-3.5 pt-3.5 pb-20"
        >
          {dataLoading ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="h-[88px] rounded-2xl bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] animate-pulse" />
                <div className="h-[88px] rounded-2xl bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] animate-pulse" />
              </div>
              <div className="h-[78px] rounded-2xl bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] animate-pulse" />
              <div className="h-48 rounded-2xl bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] animate-pulse" />
            </div>
          ) : (
            <div key={viewKey} className="animate-view-enter">
              {activeTab === 'dashboard' && (
                <DashboardView
                  onOpenAddTransaction={() => handleOpenAddTransaction()}
                  onOpenAddPharmacy={handleOpenAddPharmacy}
                  onSelectPharmacy={handleSelectPharmacyFromDashboard}
                  onSelectTransaction={handleSelectTransaction}
                  onNavigateTab={(tab) => handleTabChange(tab)}
                  onOpenUnpricedTransactions={handleOpenUnpricedTransactions}
                  onOpenReceivableDues={handleOpenReceivableDues}
                  onOpenPayableDues={handleOpenPayableDues}
                />
              )}
              {activeTab === 'pharmacies' && (
                <PharmaciesView
                  selectedPharmacyId={selectedPharmacyId}
                  onSelectPharmacy={(id) => {
                    setSelectedPharmacyId(id);
                    scrollToTop();
                  }}
                  onOpenAddTransaction={(phId) => handleOpenAddTransaction(phId)}
                  onSelectTransaction={handleSelectTransaction}
                  openAddPharmacySignal={openAddPharmacySignal}
                  onConsumeAddPharmacySignal={() => setOpenAddPharmacySignal(0)}
                />
              )}
              {activeTab === 'medicines' && (
                <MedicinesView
                  onSelectMedicine={handleOpenMedicineTransactions}
                  openAddMedicineSignal={openAddMedicineSignal}
                  onConsumeAddMedicineSignal={() => setOpenAddMedicineSignal(0)}
                />
              )}
              {activeTab === 'transactions' && (
                <TransactionsView
                  onOpenAddTransaction={() => handleOpenAddTransaction()}
                  onSelectTransaction={handleSelectTransaction}
                  filterPreset={txFilterPreset}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsView onOpenInstallHub={() => setInstallHubOpen(true)} />
              )}
            </div>
          )}
        </main>

        {/* Thumb-Zone Floating Primary Action Button — anchored inside content container so it can NEVER collide with bottom nav on any phone */}
        {showFloatingAdd && (
          <div className="pointer-events-none absolute bottom-3 right-3.5 z-30">
            <button
              type="button"
              data-testid="floating-action-btn"
              onClick={floatingAction.onClick}
              aria-label={floatingAction.ariaLabel}
              className="pointer-events-auto animate-fab-enter h-11 px-3.5 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] active:scale-[0.94] text-white shadow-[0_8px_22px_rgba(15,118,110,0.34)] inline-flex items-center gap-1.5 text-[12.5px] font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-[17px] h-[17px] shrink-0" strokeWidth={2.5} />
              <span>{floatingAction.label}</span>
            </button>
          </div>
        )}
      </div>

      {/* Fixed 5-Tab Bottom Navigation Bar (pinned to bottom of phone viewport) */}
      <nav
        aria-label="Main navigation"
        className="shrink-0 z-30 bg-white/95 dark:bg-[#151920]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#232934] pb-safe sm:pb-0"
      >
        <div className="grid grid-cols-5 h-[60px] px-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-0.5 active:scale-95 transition-all duration-150 cursor-pointer ${
                  isActive
                    ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                    : 'text-[#64748B] dark:text-[#8A94A6]'
                }`}
              >
                <span
                  className={`w-10 h-6.5 rounded-xl flex items-center justify-center transition-all duration-200 ${
                    isActive
                      ? 'bg-[#0F766E]/12 dark:bg-[#2DD4BF]/15 scale-105'
                      : 'bg-transparent scale-100'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.3 : 1.85} />
                </span>
                <span
                  className={`text-[10px] leading-tight tracking-tight whitespace-nowrap ${
                    isActive ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom-Sheet Modals (portaled cleanly inside phone viewport) */}
      <AddTransactionModal
        open={addTxModalOpen}
        onClose={() => setAddTxModalOpen(false)}
        defaultPharmacyId={addTxDefaultPharmacyId}
      />

      <TransactionDetailModal
        transactionId={detailTransactionId}
        initialPanel={detailInitialPanel}
        openKey={detailOpenKey}
        onClose={() => setDetailTransactionId(null)}
      />

      <InstallHubModal open={installHubOpen} onClose={() => setInstallHubOpen(false)} />

      {/* Mobile Toast Notification (scoped inside phone viewport) */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="absolute top-[60px] left-3.5 right-3.5 z-50 bg-[#0F172A] dark:bg-[#F8FAFC] text-white dark:text-[#0F172A] px-3.5 py-2.5 rounded-2xl shadow-xl flex items-center justify-between gap-2.5 text-xs font-medium animate-toast-enter"
        >
          <div className="flex items-center gap-2 min-w-0">
            {toast.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 text-[#FB7185] dark:text-[#DC2626] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#34D399] dark:text-[#059669] shrink-0" />
            )}
            <span className="truncate">{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </PhoneFrame>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LedgerProvider>
        <AppShell />
      </LedgerProvider>
    </ErrorBoundary>
  );
}

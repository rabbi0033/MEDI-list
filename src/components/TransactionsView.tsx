import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import {
  formatDateDisplay,
  formatMoney,
  formatQuantity,
} from '../i18n/translations';
import type {
  EnrichedTransaction,
  PaymentStatus,
  TransactionFilters,
  TransactionType,
} from '../types/ledger';
import type { TransactionFilterPreset } from '../App';
import { filterTransactions, roundMoney } from '../utils/accounting';
import { groupTransactionsByDate } from '../utils/ledgerInsights';
import { getTodayDateString } from '../utils/validation';
import { DatePickerField } from './DatePickerField';

export type QuickActionMode = 'overview' | 'add_payment' | 'edit_tx';

interface TransactionsViewProps {
  onOpenAddTransaction: () => void;
  onSelectTransaction: (tx: EnrichedTransaction, initialPanel?: QuickActionMode) => void;
  filterPreset?: TransactionFilterPreset | null;
}

type QuickFilterId = 'all' | 'receivable_due' | 'payable_due' | 'all_due' | 'no_amount';

export function TransactionsView({
  onSelectTransaction,
  filterPreset,
}: TransactionsViewProps) {
  const { t, language, currencySymbol, pharmacies, transactions } = useLedger();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dueOnly, setDueOnly] = useState(Boolean(filterPreset?.dueOnly));
  const [filters, setFilters] = useState<TransactionFilters>({
    search: filterPreset?.search ?? '',
    pharmacyId: 'all',
    type: filterPreset?.type ?? 'all',
    paymentStatus: filterPreset?.paymentStatus ?? 'all',
    dateFrom: '',
    dateTo: '',
  });
  const lastAppliedPresetRef = useRef<number | null>(filterPreset?.key ?? null);

  useEffect(() => {
    if (!filterPreset || filterPreset.key === lastAppliedPresetRef.current) return;
    lastAppliedPresetRef.current = filterPreset.key;
    setFilters({
      search: filterPreset.search ?? '',
      pharmacyId: 'all',
      type: filterPreset.type ?? 'all',
      paymentStatus: filterPreset.paymentStatus ?? 'all',
      dateFrom: '',
      dateTo: '',
    });
    setDueOnly(Boolean(filterPreset.dueOnly));
  }, [filterPreset]);

  const datesInverted =
    Boolean(filters.dateFrom && filters.dateTo) && filters.dateFrom > filters.dateTo;

  const filtered = useMemo(() => {
    const base = filterTransactions(transactions, filters);
    if (!dueOnly) return base;
    return base.filter(
      (tx) => tx.paymentStatus === 'unpaid' || tx.paymentStatus === 'partial',
    );
  }, [transactions, filters, dueOnly]);

  const activeAdvancedFilterCount = [
    filters.pharmacyId !== 'all',
    filters.type !== 'all',
    filters.paymentStatus !== 'all',
    filters.dateFrom !== '',
    filters.dateTo !== '',
    dueOnly,
  ].filter(Boolean).length;

  const hasAnyFilter = filters.search !== '' || activeAdvancedFilterCount > 0;

  const activeQuickFilter: QuickFilterId | null = (() => {
    if (
      filters.pharmacyId !== 'all' ||
      filters.dateFrom !== '' ||
      filters.dateTo !== ''
    ) {
      return null;
    }
    if (!dueOnly && filters.type === 'all' && filters.paymentStatus === 'all') {
      return 'all';
    }
    if (dueOnly && filters.type === 'given' && filters.paymentStatus === 'all') {
      return 'receivable_due';
    }
    if (dueOnly && filters.type === 'received' && filters.paymentStatus === 'all') {
      return 'payable_due';
    }
    if (dueOnly && filters.type === 'all' && filters.paymentStatus === 'all') {
      return 'all_due';
    }
    if (!dueOnly && filters.type === 'all' && filters.paymentStatus === 'no_amount') {
      return 'no_amount';
    }
    return null;
  })();

  const applyQuickFilter = (id: QuickFilterId) => {
    setFilters((prev) => ({
      ...prev,
      pharmacyId: 'all',
      dateFrom: '',
      dateTo: '',
      type: id === 'receivable_due' ? 'given' : id === 'payable_due' ? 'received' : 'all',
      paymentStatus: id === 'no_amount' ? 'no_amount' : 'all',
    }));
    setDueOnly(id === 'receivable_due' || id === 'payable_due' || id === 'all_due');
  };

  const resetFilters = () => {
    setDueOnly(false);
    setFilters({
      search: '',
      pharmacyId: 'all',
      type: 'all',
      paymentStatus: 'all',
      dateFrom: '',
      dateTo: '',
    });
  };

  const filteredStats = useMemo(() => {
    let receivableRemaining = 0;
    let payableRemaining = 0;
    for (const tx of filtered) {
      if (tx.totalAmount === null) continue;
      if (tx.type === 'given') receivableRemaining += tx.remainingAmount;
      else payableRemaining += tx.remainingAmount;
    }
    const rec = roundMoney(receivableRemaining);
    const pay = roundMoney(payableRemaining);
    return {
      receivableRemaining: rec,
      payableRemaining: pay,
      netRemaining: roundMoney(rec - pay),
    };
  }, [filtered]);

  const todayStr = getTodayDateString();
  const dateGroups = useMemo(
    () => groupTransactionsByDate(filtered, todayStr),
    [filtered, todayStr],
  );

  const quickTabs: Array<{ id: QuickFilterId; label: string }> =
    language === 'bn'
      ? [
          { id: 'all', label: 'সব' },
          { id: 'receivable_due', label: 'আপনি পাবেন' },
          { id: 'payable_due', label: 'আপনি দেবেন' },
          { id: 'all_due', label: 'সব বাকি' },
          { id: 'no_amount', label: 'দাম বাকি' },
        ]
      : [
          { id: 'all', label: 'All' },
          { id: 'receivable_due', label: 'You Get' },
          { id: 'payable_due', label: 'You Owe' },
          { id: 'all_due', label: 'Open Dues' },
          { id: 'no_amount', label: 'No Price' },
        ];

  const netColorClass =
    filteredStats.netRemaining > 0
      ? 'text-[#059669] dark:text-[#34D399]'
      : filteredStats.netRemaining < 0
        ? 'text-[#DC2626] dark:text-[#FB7185]'
        : 'text-[#64748B] dark:text-[#94A3B8]';

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{t.transactions.title}</h1>

      {/* Compact Phone Search + Filter Toggle Bar */}
      <section aria-label="Transaction filters" className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              placeholder={t.transactions.searchPlaceholder}
              aria-label={t.transactions.searchPlaceholder}
              className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-2xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            aria-label={language === 'bn' ? 'আরও ফিল্টার' : 'More filters'}
            className={`min-h-[44px] min-w-[44px] px-3 rounded-2xl border inline-flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 active:scale-95 transition-all cursor-pointer ${
              filtersOpen || activeAdvancedFilterCount > 0
                ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#2DD4BF] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]'
                : 'border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-[#334155] dark:text-[#CBD5E1]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeAdvancedFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] text-white dark:text-[#0B0E11] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {formatQuantity(activeAdvancedFilterCount, language)}
              </span>
            )}
          </button>
        </div>

        {/* 1-Tap Quick Filter Strip (Who Owes Whom Instantly) */}
        <div
          role="tablist"
          aria-label={language === 'bn' ? 'দ্রুত ফিল্টার' : 'Quick filters'}
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {quickTabs.map((tab) => {
            const isActive = activeQuickFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => applyQuickFilter(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] text-white shadow-xs'
                    : 'bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] text-[#475569] dark:text-[#CBD5E1]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Collapsible Advanced Filter Panel */}
        {filtersOpen && (
          <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl p-3.5 space-y-2.5 animate-panel-expand">
            <select
              value={filters.pharmacyId}
              onChange={(e) => setFilters((f) => ({ ...f, pharmacyId: e.target.value }))}
              aria-label={t.transactions.filterPharmacy}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            >
              <option value="all">{t.transactions.filterPharmacy}</option>
              {pharmacies.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={filters.type}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    type: e.target.value as 'all' | TransactionType,
                  }))
                }
                aria-label={t.transactions.filterType}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              >
                <option value="all">{t.transactions.filterType}</option>
                <option value="received">{t.transactions.received}</option>
                <option value="given">{t.transactions.given}</option>
              </select>

              <select
                value={filters.paymentStatus}
                onChange={(e) => {
                  const val = e.target.value as 'all' | PaymentStatus;
                  if (val !== 'all') setDueOnly(false);
                  setFilters((f) => ({ ...f, paymentStatus: val }));
                }}
                aria-label={t.transactions.filterStatus}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              >
                <option value="all">{t.transactions.filterStatus}</option>
                <option value="paid">{t.transactions.statusPaid}</option>
                <option value="partial">{t.transactions.statusPartial}</option>
                <option value="unpaid">{t.transactions.statusUnpaid}</option>
                <option value="no_amount">{t.transactions.statusNoAmount}</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label
                  htmlFor="filter-date-from"
                  className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]"
                >
                  {t.transactions.filterDateFrom}
                </label>
                <DatePickerField
                  id="filter-date-from"
                  value={filters.dateFrom}
                  onChange={(val) => setFilters((f) => ({ ...f, dateFrom: val }))}
                  language={language}
                  label={t.transactions.filterDateFrom}
                  placeholder={t.transactions.filterDateFrom}
                  clearable
                  compact
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="filter-date-to"
                  className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]"
                >
                  {t.transactions.filterDateTo}
                </label>
                <DatePickerField
                  id="filter-date-to"
                  value={filters.dateTo}
                  onChange={(val) => setFilters((f) => ({ ...f, dateTo: val }))}
                  language={language}
                  label={t.transactions.filterDateTo}
                  placeholder={t.transactions.filterDateTo}
                  clearable
                  compact
                />
              </div>
            </div>

            {datesInverted && (
              <p className="text-[11px] text-[#D97706] dark:text-[#FBBF24]">
                {t.validation.dateRangeAdjusted}
              </p>
            )}

            {hasAnyFilter && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] active:opacity-70 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t.transactions.clearFilters}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3-Column Live Filtered Balance Summary Strip */}
      {filtered.length > 0 && (
        <section
          aria-label={language === 'bn' ? 'ফিল্টার করা হিসাব' : 'Filtered balance summary'}
          className="bg-gradient-to-r from-[#F0FDFA]/90 via-white to-[#FEF2F2]/65 dark:from-[#0C2224]/75 dark:via-[#151920] dark:to-[#221015]/60 border border-[#0F766E]/20 dark:border-[#2DD4BF]/20 rounded-2xl px-3 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.03)]"
        >
          <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                {language === 'bn' ? 'আপনি পাবেন' : 'You Get'}
              </p>
              <p className="text-[13px] font-bold text-[#059669] dark:text-[#34D399] truncate">
                +{formatMoney(filteredStats.receivableRemaining, currencySymbol, language)}
              </p>
            </div>
            <div className="min-w-0 border-x border-[#E2E8F0] dark:border-[#232934] px-1">
              <p className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                {language === 'bn' ? 'আপনি দেবেন' : 'You Owe'}
              </p>
              <p className="text-[13px] font-bold text-[#DC2626] dark:text-[#FB7185] truncate">
                -{formatMoney(filteredStats.payableRemaining, currencySymbol, language)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                {language === 'bn' ? 'নিট বাকি' : 'Net Due'}
              </p>
              <p className={`text-[13px] font-bold truncate ${netColorClass}`}>
                {formatMoney(filteredStats.netRemaining, currencySymbol, language, { signed: true })}
              </p>
            </div>
          </div>
        </section>
      )}

      {filtered.length === 0 && hasAnyFilter && !filtersOpen && (
        <div className="flex items-center justify-end px-1 text-[11.5px]">
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            {t.transactions.clearFilters}
          </button>
        </div>
      )}

      {/* Date-Grouped Phone-Native Ledger Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl p-8 text-center space-y-3 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="w-11 h-11 rounded-xl bg-[#F1F5F9] dark:bg-[#222833] text-[#64748B] mx-auto flex items-center justify-center">
            <ReceiptText className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.transactions.emptyTitle}
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.transactions.emptyDesc}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {dateGroups.map((group) => {
            const heading =
              group.kind === 'today'
                ? language === 'bn'
                  ? 'আজ'
                  : 'Today'
                : group.kind === 'yesterday'
                  ? language === 'bn'
                    ? 'গতকাল'
                    : 'Yesterday'
                  : formatDateDisplay(group.dateKey, language);

            return (
              <div key={group.dateKey} className="space-y-1.5">
                <div className="px-1 flex items-center justify-between text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <span>{heading}</span>
                  <span className="tabular-nums">
                    {formatQuantity(group.items.length, language)} {t.pharmacies.transactionsCount}
                  </span>
                </div>

                <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl overflow-hidden divide-y divide-[#EEF2F6] dark:divide-[#202631] shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
                  {group.items.map((tx) => {
                    const isGiven = tx.type === 'given';
                    const isUnpriced = tx.totalAmount === null;
                    const isPaid = tx.paymentStatus === 'paid';
                    const isOpenDue = !isUnpriced && tx.remainingAmount > 0;
                    const progressPct =
                      tx.totalAmount && tx.totalAmount > 0
                        ? Math.min(100, Math.round((tx.paidAmount / tx.totalAmount) * 100))
                        : 0;

                    const primaryAmountText = isUnpriced
                      ? language === 'bn'
                        ? 'দাম বাকি'
                        : 'Price pending'
                      : isPaid
                        ? formatMoney(tx.totalAmount!, currencySymbol, language)
                        : `${isGiven ? '+' : '-'}${formatMoney(
                            tx.remainingAmount,
                            currencySymbol,
                            language,
                          )}`;

                    const primaryAmountClass = isUnpriced
                      ? 'text-[#D97706] dark:text-[#FBBF24]'
                      : isPaid
                        ? 'text-[#64748B] dark:text-[#94A3B8]'
                        : isGiven
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-[#DC2626] dark:text-[#FB7185]';

                    const whoOwesLabel = isUnpriced
                      ? isGiven
                        ? language === 'bn'
                          ? 'ওষুধ দিয়েছেন'
                          : 'Medicine given'
                        : language === 'bn'
                          ? 'ওষুধ নিয়েছেন'
                          : 'Medicine received'
                      : isPaid
                        ? language === 'bn'
                          ? 'পরিশোধিত'
                          : 'Settled'
                        : isGiven
                          ? language === 'bn'
                            ? 'আপনি পাবেন'
                            : 'They owe you'
                          : language === 'bn'
                            ? 'আপনি দেবেন'
                            : 'You owe them';

                    const whoOwesClass = isUnpriced
                      ? 'text-[#64748B] dark:text-[#94A3B8]'
                      : isPaid
                        ? 'text-[#059669] dark:text-[#34D399]'
                        : isGiven
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-[#DC2626] dark:text-[#FB7185]';

                    return (
                      <div
                        key={tx.id}
                        className="px-3.5 py-3 space-y-2 hover:bg-[#F8FAFC]/80 dark:hover:bg-[#1A202A]/80 transition-colors duration-150"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTransaction(tx, 'overview')}
                          className="w-full text-left space-y-1.5 active:opacity-80 transition-opacity cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                                  isPaid
                                    ? 'bg-[#F1F5F9] dark:bg-[#222833] text-[#64748B] dark:text-[#94A3B8]'
                                    : isGiven
                                      ? 'bg-[#059669]/12 text-[#059669] dark:text-[#34D399]'
                                      : 'bg-[#DC2626]/12 text-[#DC2626] dark:text-[#FB7185]'
                                }`}
                              >
                                {isGiven ? (
                                  <ArrowUpRight className="w-4 h-4" strokeWidth={2.4} />
                                ) : (
                                  <ArrowDownLeft className="w-4 h-4" strokeWidth={2.4} />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                                  {tx.medicineName}{' '}
                                  <span className="font-normal text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                                    × {formatQuantity(tx.quantity, language)}
                                    {tx.unit ? ` ${tx.unit}` : ''}
                                  </span>
                                </p>
                                <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                                  {tx.pharmacyName}
                                  {tx.editCount > 0 ? ` · ${t.transactions.editedBadge}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p className={`text-[14px] font-bold tabular-nums leading-tight ${primaryAmountClass}`}>
                                {primaryAmountText}
                              </p>
                              <p className={`text-[10.5px] font-semibold mt-0.5 whitespace-nowrap ${whoOwesClass}`}>
                                {whoOwesLabel}
                              </p>
                            </div>
                          </div>

                          {/* Partial Payment Breakdown + Progress Bar */}
                          {tx.paymentStatus === 'partial' && tx.totalAmount !== null && (
                            <div className="pl-10 space-y-1">
                              <div className="flex items-center justify-between text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                                <span>
                                  {t.transactions.colTotal}:{' '}
                                  {formatMoney(tx.totalAmount, currencySymbol, language)} ·{' '}
                                  {t.transactions.colPaid}:{' '}
                                  {formatMoney(tx.paidAmount, currencySymbol, language)}
                                </span>
                                <span className="font-semibold text-[#D97706] dark:text-[#FBBF24]">
                                  {formatQuantity(progressPct, language)}%
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#232934] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#D97706] to-[#F59E0B] transition-all duration-300"
                                  style={{ width: `${progressPct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </button>

                        {/* Inline 1-Tap Quick Payment / Add Price Action Bar */}
                        {(isOpenDue || isUnpriced) && (
                          <div className="pl-10 pt-0.5 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate tabular-nums">
                              {isUnpriced
                                ? language === 'bn'
                                  ? 'হিসাবে যোগ করতে দাম লিখুন'
                                  : 'Add price to include in due'
                                : tx.paymentStatus === 'unpaid'
                                  ? `${t.transactions.colTotal}: ${formatMoney(
                                      tx.totalAmount!,
                                      currencySymbol,
                                      language,
                                    )}`
                                  : language === 'bn'
                                    ? `আরও বাকি ${formatMoney(tx.remainingAmount, currencySymbol, language)}`
                                    : `${formatMoney(tx.remainingAmount, currencySymbol, language)} left`}
                            </span>

                            <button
                              type="button"
                              data-testid={`quick-action-${tx.id}`}
                              onClick={() =>
                                onSelectTransaction(tx, isUnpriced ? 'edit_tx' : 'add_payment')
                              }
                              className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer ${
                                isUnpriced
                                  ? 'bg-[#D97706]/12 dark:bg-[#FBBF24]/15 text-[#B45309] dark:text-[#FBBF24] border border-[#D97706]/25'
                                  : isGiven
                                    ? 'bg-[#059669]/12 dark:bg-[#34D399]/15 text-[#047857] dark:text-[#34D399] border border-[#059669]/25'
                                    : 'bg-[#DC2626]/10 dark:bg-[#FB7185]/15 text-[#B91C1C] dark:text-[#FB7185] border border-[#DC2626]/25'
                              }`}
                            >
                              {isUnpriced ? (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{language === 'bn' ? 'দাম দিন' : 'Add Price'}</span>
                                </>
                              ) : (
                                <>
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>
                                    {isGiven
                                      ? language === 'bn'
                                        ? 'পেমেন্ট নিন'
                                        : 'Collect'
                                      : language === 'bn'
                                        ? 'পেমেন্ট দিন'
                                        : 'Pay Due'}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

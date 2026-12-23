import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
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
  getStatusLabel,
  getTypeLabel,
} from '../i18n/translations';
import type {
  EnrichedTransaction,
  PaymentStatus,
  TransactionFilters,
  TransactionType,
} from '../types/ledger';
import type { TransactionFilterPreset } from '../App';
import { filterTransactions } from '../utils/accounting';
import { DatePickerField } from './DatePickerField';

interface TransactionsViewProps {
  onOpenAddTransaction: () => void;
  onSelectTransaction: (tx: EnrichedTransaction) => void;
  filterPreset?: TransactionFilterPreset | null;
}

export function TransactionsView({
  onSelectTransaction,
  filterPreset,
}: TransactionsViewProps) {
  const { t, language, currencySymbol, pharmacies, transactions } = useLedger();

  const [filtersOpen, setFiltersOpen] = useState(
    Boolean(filterPreset?.paymentStatus),
  );
  const [filters, setFilters] = useState<TransactionFilters>({
    search: filterPreset?.search ?? '',
    pharmacyId: 'all',
    type: 'all',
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
      type: 'all',
      paymentStatus: filterPreset.paymentStatus ?? 'all',
      dateFrom: '',
      dateTo: '',
    });
    if (filterPreset.paymentStatus) {
      setFiltersOpen(true);
    }
  }, [filterPreset]);

  const datesInverted =
    Boolean(filters.dateFrom && filters.dateTo) && filters.dateFrom > filters.dateTo;

  const filtered = useMemo(
    () => filterTransactions(transactions, filters),
    [transactions, filters],
  );

  const activeFilterCount = [
    filters.pharmacyId !== 'all',
    filters.type !== 'all',
    filters.paymentStatus !== 'all',
    filters.dateFrom !== '',
    filters.dateTo !== '',
  ].filter(Boolean).length;

  const hasAnyFilter = filters.search !== '' || activeFilterCount > 0;

  const filteredStats = useMemo(() => {
    let receivableRemaining = 0;
    let payableRemaining = 0;
    for (const tx of filtered) {
      if (tx.totalAmount === null) continue;
      if (tx.type === 'given') receivableRemaining += tx.remainingAmount;
      else payableRemaining += tx.remainingAmount;
    }
    return {
      receivableRemaining: Math.round(receivableRemaining * 100) / 100,
      payableRemaining: Math.round(payableRemaining * 100) / 100,
    };
  }, [filtered]);

  const resetFilters = () => {
    setFilters({
      search: '',
      pharmacyId: 'all',
      type: 'all',
      paymentStatus: 'all',
      dateFrom: '',
      dateTo: '',
    });
  };

  const statusColorClass = (status: PaymentStatus) => {
    switch (status) {
      case 'paid':
        return 'text-[#059669] dark:text-[#34D399]';
      case 'partial':
        return 'text-[#D97706] dark:text-[#FBBF24]';
      case 'unpaid':
        return 'text-[#DC2626] dark:text-[#FB7185]';
      case 'no_amount':
        return 'text-[#64748B] dark:text-[#94A3B8]';
    }
  };

  return (
    <div className="space-y-3.5">
      <h1 className="sr-only">{t.transactions.title}</h1>

      {/* Compact Phone Search + Filter Toggle Bar */}
      <section aria-label="Transaction filters" className="space-y-2.5">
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
            aria-label={language === 'bn' ? 'ফিল্টার দেখান' : 'Toggle filters'}
            className={`min-h-[44px] px-3.5 rounded-2xl border inline-flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 active:scale-95 transition-all cursor-pointer ${
              filtersOpen || activeFilterCount > 0
                ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#2DD4BF] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]'
                : 'border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-[#334155] dark:text-[#CBD5E1]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] text-white dark:text-[#0B0E11] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {formatQuantity(activeFilterCount, language)}
              </span>
            )}
          </button>
        </div>

        {/* Collapsible Mobile Filter Panel */}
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
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    paymentStatus: e.target.value as 'all' | PaymentStatus,
                  }))
                }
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

      {/* Compact Live Filtered Totals Strip (when records match) */}
      {filtered.length > 0 && (
        <div className="bg-gradient-to-r from-[#F0FDFA]/90 via-white to-[#F8FAFC] dark:from-[#0C2224]/70 dark:via-[#151920] dark:to-[#151920] border border-[#0F766E]/20 dark:border-[#2DD4BF]/20 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11.5px] shadow-[0_2px_8px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-3 min-w-0 tabular-nums">
            <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] shrink-0">
              {formatQuantity(filtered.length, language)} {t.pharmacies.transactionsCount}
            </span>
            <span className="text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
              |
            </span>
            <span className="text-[#059669] dark:text-[#34D399] font-semibold truncate">
              +{formatMoney(filteredStats.receivableRemaining, currencySymbol, language)}
            </span>
            <span className="text-[#DC2626] dark:text-[#FB7185] font-semibold truncate">
              -{formatMoney(filteredStats.payableRemaining, currencySymbol, language)}
            </span>
          </div>
          {hasAnyFilter && !filtersOpen && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] dark:text-[#2DD4BF] shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {t.transactions.clearFilters}
            </button>
          )}
        </div>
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

      {/* 100% Phone-Native Ledger Cards */}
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
        <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl overflow-hidden divide-y divide-[#EEF2F6] dark:divide-[#202631] shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
          {filtered.map((tx) => {
            const isGiven = tx.type === 'given';
            const progressPct =
              tx.totalAmount && tx.totalAmount > 0
                ? Math.min(100, Math.round((tx.paidAmount / tx.totalAmount) * 100))
                : 0;

            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => onSelectTransaction(tx)}
                className="w-full px-3.5 py-3.5 text-left space-y-2 hover:bg-[#F8FAFC] dark:hover:bg-[#1A202A] active:bg-[#F1F5F9] dark:active:bg-[#1F2633] transition-colors duration-150 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isGiven
                          ? 'bg-[#059669]/10 text-[#059669] dark:text-[#34D399]'
                          : 'bg-[#DC2626]/10 text-[#DC2626] dark:text-[#FB7185]'
                      }`}
                    >
                      {isGiven ? (
                        <ArrowUpRight className="w-4 h-4" strokeWidth={2.3} />
                      ) : (
                        <ArrowDownLeft className="w-4 h-4" strokeWidth={2.3} />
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
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                        {tx.pharmacyName} · {formatDateDisplay(tx.transactionDate, language)}
                        {tx.editCount > 0 ? ` · ${t.transactions.editedBadge}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-[13.5px] font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                      {tx.totalAmount !== null
                        ? formatMoney(tx.totalAmount, currencySymbol, language)
                        : t.transactions.noAmountShort}
                    </p>
                    <p className={`text-[10.5px] font-semibold mt-0.5 ${statusColorClass(tx.paymentStatus)}`}>
                      {getStatusLabel(tx.paymentStatus, language)}
                    </p>
                  </div>
                </div>

                <div className="pl-10 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={`font-medium ${
                        isGiven
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-[#DC2626] dark:text-[#FB7185]'
                      }`}
                    >
                      {getTypeLabel(tx.type, language)}
                    </span>
                    {tx.totalAmount !== null && (
                      <span className="text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                        {t.transactions.colPaid}:{' '}
                        {formatMoney(tx.paidAmount, currencySymbol, language)} ·{' '}
                        {t.transactions.colRemaining}:{' '}
                        {formatMoney(tx.remainingAmount, currencySymbol, language)}
                      </span>
                    )}
                  </div>

                  {tx.paymentStatus === 'partial' && tx.totalAmount !== null && (
                    <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#232934] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#D97706] dark:bg-[#FBBF24] transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  ChevronRight,
  ReceiptText,
  Scale,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import {
  formatDateDisplay,
  formatMoney,
  formatQuantity,
  getStatusLabel,
  getTypeLabel,
} from '../i18n/translations';
import type { EnrichedTransaction } from '../types/ledger';

interface DashboardViewProps {
  onOpenAddTransaction: () => void;
  onOpenAddPharmacy: () => void;
  onSelectPharmacy: (pharmacyId: string) => void;
  onSelectTransaction: (tx: EnrichedTransaction) => void;
  onNavigateTab: (tab: 'pharmacies' | 'transactions') => void;
  onOpenUnpricedTransactions: () => void;
}

export function DashboardView({
  onOpenAddTransaction,
  onOpenAddPharmacy,
  onSelectPharmacy,
  onSelectTransaction,
  onNavigateTab,
  onOpenUnpricedTransactions,
}: DashboardViewProps) {
  const {
    t,
    language,
    currencySymbol,
    globalSummary,
    pharmacySummaries,
    transactions,
  } = useLedger();

  const sortedPharmacies = [...pharmacySummaries].sort((a, b) => {
    const absDiff = Math.abs(b.netBalance) - Math.abs(a.netBalance);
    if (absDiff !== 0) return absDiff;
    return a.pharmacy.name.localeCompare(b.pharmacy.name);
  });

  const recentTransactions = transactions.slice(0, 6);

  const netLabel =
    globalSummary.netBalance > 0
      ? t.dashboard.moneyReceivable
      : globalSummary.netBalance < 0
        ? t.dashboard.moneyPayable
        : t.dashboard.allSettled;

  const netSubtext =
    globalSummary.netBalance > 0
      ? t.dashboard.netReceivableNote
      : globalSummary.netBalance < 0
        ? t.dashboard.netPayableNote
        : t.dashboard.netSettledNote;

  const netColorClass =
    globalSummary.netBalance > 0
      ? 'text-[#059669] dark:text-[#34D399]'
      : globalSummary.netBalance < 0
        ? 'text-[#DC2626] dark:text-[#FB7185]'
        : 'text-[#475569] dark:text-[#94A3B8]';

  const netCardSurface =
    globalSummary.netBalance > 0
      ? 'border-[#059669]/30 dark:border-[#34D399]/30 bg-[#F0FDF4]/60 dark:bg-[#06211A]/60'
      : globalSummary.netBalance < 0
        ? 'border-[#DC2626]/30 dark:border-[#FB7185]/30 bg-[#FEF2F2]/60 dark:bg-[#240D12]/60'
        : 'border-[#0F766E]/25 dark:border-[#2DD4BF]/25 bg-white dark:bg-[#151920]';

  return (
    <div className="space-y-4">
      <h1 className="sr-only">{t.dashboard.title}</h1>

      {/* Exactly Three Primary Financial Summary Cards — Compact Phone Layout */}
      <section aria-label="Financial summary" className="space-y-2.5">
        {/* 2-Up Receivable & Payable */}
        <div className="grid grid-cols-2 gap-2.5">
          <div
            data-testid="summary-receivable"
            className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl p-3.5 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                {t.dashboard.totalReceivable}
              </span>
              <span className="w-6 h-6 rounded-lg bg-[#059669]/10 dark:bg-[#34D399]/15 text-[#059669] dark:text-[#34D399] flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.4} />
              </span>
            </div>
            <p className="text-[20px] leading-tight font-bold tracking-tight tabular-nums text-[#059669] dark:text-[#34D399] truncate">
              {formatMoney(globalSummary.totalReceivable, currencySymbol, language)}
            </p>
          </div>

          <div
            data-testid="summary-payable"
            className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl p-3.5 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                {t.dashboard.totalPayable}
              </span>
              <span className="w-6 h-6 rounded-lg bg-[#DC2626]/10 dark:bg-[#FB7185]/15 text-[#DC2626] dark:text-[#FB7185] flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-3.5 h-3.5" strokeWidth={2.4} />
              </span>
            </div>
            <p className="text-[20px] leading-tight font-bold tracking-tight tabular-nums text-[#DC2626] dark:text-[#FB7185] truncate">
              {formatMoney(globalSummary.totalPayable, currencySymbol, language)}
            </p>
          </div>
        </div>

        {/* Full-Width Signature Net Balance Card */}
        <div
          data-testid="summary-net"
          className={`border ${netCardSurface} rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-[0_2px_6px_rgba(15,23,42,0.04)]`}
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.dashboard.netBalance}
              </span>
              <span className={`text-[11px] font-semibold ${netColorClass}`}>
                · {netLabel}
              </span>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
              {netSubtext}
            </p>
          </div>
          <p className={`text-[22px] font-bold tracking-tight tabular-nums shrink-0 ${netColorClass}`}>
            {formatMoney(globalSummary.netBalance, currencySymbol, language, {
              signed: true,
            })}
          </p>
        </div>
      </section>

      {/* Partner Pharmacy Balances */}
      <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#232934] flex items-center justify-between gap-3">
          <h2 className="text-[13.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {t.dashboard.pharmacyBalancesTitle}
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('pharmacies')}
            className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] whitespace-nowrap active:opacity-70 cursor-pointer"
          >
            {t.dashboard.viewAllPharmacies}
          </button>
        </div>

        {sortedPharmacies.length === 0 ? (
          <div className="p-6 text-center space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] dark:bg-[#222833] text-[#64748B] mx-auto flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.dashboard.noPharmaciesYet}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {t.dashboard.noPharmaciesDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddPharmacy}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] active:scale-95 text-white text-xs font-semibold transition-all cursor-pointer"
            >
              {t.dashboard.addFirstPharmacy}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F6] dark:divide-[#202631]">
            {sortedPharmacies.slice(0, 5).map((item) => {
              const netClass =
                item.netBalance > 0
                  ? 'text-[#059669] dark:text-[#34D399]'
                  : item.netBalance < 0
                    ? 'text-[#DC2626] dark:text-[#FB7185]'
                    : 'text-[#64748B] dark:text-[#94A3B8]';
              const statusWord =
                item.netBalance > 0
                  ? t.pharmacies.owesYou
                  : item.netBalance < 0
                    ? t.pharmacies.youOwe
                    : t.pharmacies.settled;

              return (
                <button
                  key={item.pharmacy.id}
                  type="button"
                  onClick={() => onSelectPharmacy(item.pharmacy.id)}
                  className="w-full min-h-[60px] px-3.5 py-3 flex items-center justify-between gap-2.5 text-left active:bg-[#F4F7F9] dark:active:bg-[#1C212B] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {item.pharmacy.name}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 tabular-nums truncate">
                      {t.pharmacies.profileReceivable}:{' '}
                      {formatMoney(item.totalReceivable, currencySymbol, language)}
                      {' · '}
                      {t.pharmacies.profilePayable}:{' '}
                      {formatMoney(item.totalPayable, currencySymbol, language)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <div className="text-right">
                      <p className={`text-[13.5px] font-bold tabular-nums ${netClass}`}>
                        {formatMoney(item.netBalance, currencySymbol, language, {
                          signed: true,
                        })}
                      </p>
                      <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                        {statusWord}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Exchanges */}
      <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#232934] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[13.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {t.dashboard.recentExchangesTitle}
            </h2>
            {globalSummary.unpricedTransactionCount > 0 && (
              <button
                type="button"
                onClick={onOpenUnpricedTransactions}
                className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#D97706] dark:text-[#FBBF24] hover:underline active:opacity-75 cursor-pointer"
              >
                <span className="tabular-nums">
                  {formatQuantity(globalSummary.unpricedTransactionCount, language)}{' '}
                  {language === 'en' && globalSummary.unpricedTransactionCount === 1
                    ? 'entry without amount'
                    : t.dashboard.unpricedReminder}
                </span>
                <ChevronRight className="w-3 h-3 shrink-0" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('transactions')}
            className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] whitespace-nowrap shrink-0 active:opacity-70 cursor-pointer"
          >
            {t.dashboard.viewAllTransactions}
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="p-6 text-center space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] dark:bg-[#222833] text-[#64748B] mx-auto flex items-center justify-center">
              <ReceiptText className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.dashboard.noTransactionsYet}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {t.dashboard.noTransactionsDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddTransaction}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] active:scale-95 text-white text-xs font-semibold transition-all cursor-pointer"
            >
              {t.dashboard.addFirstTransaction}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F6] dark:divide-[#202631]">
            {recentTransactions.map((tx) => {
              const isGiven = tx.type === 'given';
              const statusColor =
                tx.paymentStatus === 'paid'
                  ? 'text-[#059669] dark:text-[#34D399]'
                  : tx.paymentStatus === 'partial'
                    ? 'text-[#D97706] dark:text-[#FBBF24]'
                    : tx.paymentStatus === 'unpaid'
                      ? 'text-[#DC2626] dark:text-[#FB7185]'
                      : 'text-[#64748B] dark:text-[#94A3B8]';
              const progressPct =
                tx.totalAmount && tx.totalAmount > 0
                  ? Math.min(100, Math.round((tx.paidAmount / tx.totalAmount) * 100))
                  : 0;

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onSelectTransaction(tx)}
                  className="w-full min-h-[64px] px-3.5 py-3 text-left active:bg-[#F4F7F9] dark:active:bg-[#1C212B] transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2.5">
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
                          {tx.pharmacyName} · {getTypeLabel(tx.type, language)} ·{' '}
                          {formatDateDisplay(tx.transactionDate, language)}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-[13.5px] font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                        {tx.totalAmount !== null
                          ? formatMoney(tx.totalAmount, currencySymbol, language)
                          : t.transactions.noAmountShort}
                      </p>
                      <p className={`text-[10.5px] font-semibold mt-0.5 ${statusColor}`}>
                        {getStatusLabel(tx.paymentStatus, language)}
                      </p>
                    </div>
                  </div>

                  {tx.paymentStatus === 'partial' && tx.totalAmount !== null && (
                    <div className="pl-10 space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-[#232934] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#D97706] dark:bg-[#FBBF24] transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

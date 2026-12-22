import type {
  AuditLogRecord,
  EnrichedTransaction,
  GlobalAccountingSummary,
  PaymentRecord,
  PaymentStatus,
  PharmacyRecord,
  PharmacySummary,
  TransactionFilters,
  TransactionRecord,
} from '../types/ledger';

/**
 * Rounds a monetary amount to 2 decimal places using integer scaling
 * to avoid IEEE-754 floating-point drift (e.g. 0.1 + 0.2).
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Rounds quantity cleanly up to 3 decimal places for fractional packets/strips.
 */
export function roundQuantity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

/**
 * Computes payment status for a single transaction based solely on monetary figures.
 */
export function computePaymentStatus(
  totalAmount: number | null,
  paidAmount: number,
): PaymentStatus {
  if (totalAmount === null || totalAmount === undefined) {
    return 'no_amount';
  }
  const normalizedTotal = roundMoney(totalAmount);
  const normalizedPaid = roundMoney(paidAmount);
  if (normalizedTotal === 0) {
    return 'paid';
  }
  if (normalizedPaid <= 0) {
    return 'unpaid';
  }
  if (normalizedPaid >= normalizedTotal) {
    return 'paid';
  }
  return 'partial';
}

/**
 * Computes remaining due for a transaction.
 * Transactions without an entered monetary amount contribute 0 to financial balances.
 */
export function computeRemainingAmount(
  totalAmount: number | null,
  paidAmount: number,
): number {
  if (totalAmount === null || totalAmount === undefined) {
    return 0;
  }
  return roundMoney(Math.max(0, roundMoney(totalAmount) - roundMoney(paidAmount)));
}

/**
 * Enriches raw transactions with linked payments, audit logs, paid totals,
 * remaining due, and payment status, sorted newest first.
 */
export function enrichTransactions(
  transactions: TransactionRecord[],
  payments: PaymentRecord[],
  auditLogs: AuditLogRecord[],
): EnrichedTransaction[] {
  const paymentsByTx = new Map<string, PaymentRecord[]>();
  for (const payment of payments) {
    const bucket = paymentsByTx.get(payment.transactionId);
    if (bucket) {
      bucket.push(payment);
    } else {
      paymentsByTx.set(payment.transactionId, [payment]);
    }
  }

  const logsByTx = new Map<string, AuditLogRecord[]>();
  for (const log of auditLogs) {
    const bucket = logsByTx.get(log.transactionId);
    if (bucket) {
      bucket.push(log);
    } else {
      logsByTx.set(log.transactionId, [log]);
    }
  }

  const enriched: EnrichedTransaction[] = transactions.map((tx) => {
    const txPayments = (paymentsByTx.get(tx.id) ?? []).slice().sort((a, b) => {
      if (a.paymentDate !== b.paymentDate) {
        return b.paymentDate.localeCompare(a.paymentDate);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    const txLogs = (logsByTx.get(tx.id) ?? []).slice().sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );

    const paidAmount = roundMoney(
      txPayments.reduce((sum, item) => sum + item.amount, 0),
    );
    const remainingAmount = computeRemainingAmount(tx.totalAmount, paidAmount);
    const paymentStatus = computePaymentStatus(tx.totalAmount, paidAmount);

    return {
      ...tx,
      paidAmount,
      remainingAmount,
      paymentStatus,
      payments: txPayments,
      auditLogs: txLogs,
    };
  });

  return enriched.sort((a, b) => {
    if (a.transactionDate !== b.transactionDate) {
      return b.transactionDate.localeCompare(a.transactionDate);
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/**
 * Calculates independent accounting summary for a single pharmacy.
 *
 * Receivable = Sum(Medicine Given totalAmount) - Sum(Payments received on Given)
 * Payable    = Sum(Medicine Received totalAmount) - Sum(Payments made on Received)
 * NetBalance = Receivable - Payable
 *
 * Note: Transactions without an entered monetary amount (totalAmount === null)
 * never affect financial balances. Original transaction records are never altered
 * by net balance calculation.
 */
export function calculatePharmacySummary(
  pharmacy: PharmacyRecord,
  enrichedTransactions: EnrichedTransaction[],
): PharmacySummary {
  const pharmacyTxs = enrichedTransactions.filter(
    (tx) => tx.pharmacyId === pharmacy.id,
  );

  let givenTotal = 0;
  let givenPaid = 0;
  let receivedTotal = 0;
  let receivedPaid = 0;
  let unpricedCount = 0;
  let lastTransactionDate: string | null = null;

  for (const tx of pharmacyTxs) {
    if (!lastTransactionDate || tx.transactionDate > lastTransactionDate) {
      lastTransactionDate = tx.transactionDate;
    }

    if (tx.totalAmount === null) {
      unpricedCount += 1;
      continue;
    }

    if (tx.type === 'given') {
      givenTotal = roundMoney(givenTotal + tx.totalAmount);
      givenPaid = roundMoney(givenPaid + Math.min(tx.paidAmount, tx.totalAmount));
    } else {
      receivedTotal = roundMoney(receivedTotal + tx.totalAmount);
      receivedPaid = roundMoney(receivedPaid + Math.min(tx.paidAmount, tx.totalAmount));
    }
  }

  const totalReceivable = roundMoney(Math.max(0, givenTotal - givenPaid));
  const totalPayable = roundMoney(Math.max(0, receivedTotal - receivedPaid));
  const netBalance = roundMoney(totalReceivable - totalPayable);

  return {
    pharmacy,
    totalReceivable,
    totalPayable,
    netBalance,
    transactionCount: pharmacyTxs.length,
    unpricedCount,
    lastTransactionDate,
  };
}

/**
 * Calculates summaries across all pharmacies and global dashboard totals.
 */
export function calculateAllPharmacySummaries(
  pharmacies: PharmacyRecord[],
  enrichedTransactions: EnrichedTransaction[],
): {
  pharmacySummaries: PharmacySummary[];
  globalSummary: GlobalAccountingSummary;
} {
  const pharmacySummaries = pharmacies.map((pharmacy) =>
    calculatePharmacySummary(pharmacy, enrichedTransactions),
  );

  let totalReceivable = 0;
  let totalPayable = 0;
  let activeDuePharmacyCount = 0;

  for (const summary of pharmacySummaries) {
    totalReceivable = roundMoney(totalReceivable + summary.totalReceivable);
    totalPayable = roundMoney(totalPayable + summary.totalPayable);
    if (summary.totalReceivable > 0 || summary.totalPayable > 0) {
      activeDuePharmacyCount += 1;
    }
  }

  // Also include any transactions whose pharmacyId might not be in pharmacies list (defensive)
  const pharmacyIdSet = new Set(pharmacies.map((p) => p.id));
  for (const tx of enrichedTransactions) {
    if (!pharmacyIdSet.has(tx.pharmacyId) && tx.totalAmount !== null) {
      if (tx.type === 'given') {
        totalReceivable = roundMoney(totalReceivable + tx.remainingAmount);
      } else {
        totalPayable = roundMoney(totalPayable + tx.remainingAmount);
      }
    }
  }

  const netBalance = roundMoney(totalReceivable - totalPayable);
  const unpricedTransactionCount = enrichedTransactions.filter(
    (tx) => tx.totalAmount === null,
  ).length;

  return {
    pharmacySummaries,
    globalSummary: {
      totalReceivable,
      totalPayable,
      netBalance,
      pharmacyCount: pharmacies.length,
      activeDuePharmacyCount,
      transactionCount: enrichedTransactions.length,
      unpricedTransactionCount,
    },
  };
}

/**
 * Filters enriched transactions by search query, pharmacy, direction,
 * payment status, and inclusive YYYY-MM-DD date range.
 */
export function filterTransactions(
  transactions: EnrichedTransaction[],
  filters: TransactionFilters,
): EnrichedTransaction[] {
  const queryText = filters.search.trim().toLowerCase();
  const hasInvertedDates =
    Boolean(filters.dateFrom && filters.dateTo) && filters.dateFrom > filters.dateTo;
  const effectiveFrom = hasInvertedDates ? filters.dateTo : filters.dateFrom;
  const effectiveTo = hasInvertedDates ? filters.dateFrom : filters.dateTo;

  return transactions.filter((tx) => {
    if (filters.pharmacyId && filters.pharmacyId !== 'all' && tx.pharmacyId !== filters.pharmacyId) {
      return false;
    }
    if (filters.type !== 'all' && tx.type !== filters.type) {
      return false;
    }
    if (filters.paymentStatus !== 'all' && tx.paymentStatus !== filters.paymentStatus) {
      return false;
    }
    if (effectiveFrom && tx.transactionDate < effectiveFrom) {
      return false;
    }
    if (effectiveTo && tx.transactionDate > effectiveTo) {
      return false;
    }
    if (queryText) {
      const haystack = `${tx.pharmacyName} ${tx.medicineName} ${tx.notes}`.toLowerCase();
      if (!haystack.includes(queryText)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Validates whether a new payment amount is permitted for a transaction.
 */
export function validatePaymentAgainstTransaction(
  transaction: Pick<EnrichedTransaction, 'totalAmount' | 'remainingAmount'>,
  paymentAmount: number,
): { valid: boolean; reasonKey?: 'noAmount' | 'invalidAmount' | 'exceedsRemaining' } {
  if (transaction.totalAmount === null) {
    return { valid: false, reasonKey: 'noAmount' };
  }
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    return { valid: false, reasonKey: 'invalidAmount' };
  }
  const roundedPayment = roundMoney(paymentAmount);
  const roundedRemaining = roundMoney(transaction.remainingAmount);
  if (roundedPayment > roundedRemaining) {
    return { valid: false, reasonKey: 'exceedsRemaining' };
  }
  return { valid: true };
}

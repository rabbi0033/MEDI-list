import type { AppLanguage, EnrichedTransaction, PharmacySummary } from '../types/ledger';
import { formatDateDisplay, formatMoney, formatQuantity } from '../i18n/translations';
import { roundQuantity } from './accounting';

export interface DateTransactionGroup {
  dateKey: string;
  kind: 'today' | 'yesterday' | 'date';
  items: EnrichedTransaction[];
}

/**
 * Computes YYYY-MM-DD for yesterday relative to a YYYY-MM-DD today string.
 */
export function getYesterdayDateString(todayDateStr: string): string {
  const parts = todayDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return '';
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Groups already-sorted transactions by YYYY-MM-DD date with Today/Yesterday tags.
 */
export function groupTransactionsByDate(
  transactions: EnrichedTransaction[],
  todayDateStr: string,
): DateTransactionGroup[] {
  const yesterdayDateStr = getYesterdayDateString(todayDateStr);
  const groups: DateTransactionGroup[] = [];
  const byDate = new Map<string, DateTransactionGroup>();

  for (const tx of transactions) {
    const key = tx.transactionDate || 'unknown';
    let group = byDate.get(key);
    if (!group) {
      const kind: DateTransactionGroup['kind'] =
        key === todayDateStr ? 'today' : key === yesterdayDateStr ? 'yesterday' : 'date';
      group = { dateKey: key, kind, items: [] };
      byDate.set(key, group);
      groups.push(group);
    }
    group.items.push(tx);
  }

  return groups;
}

export interface MedicineFlowStats {
  totalCount: number;
  givenQty: number;
  receivedQty: number;
  givenCount: number;
  receivedCount: number;
  commonUnit: string;
}

/**
 * Aggregates given vs received quantity & count per medicine (by id and normalized name).
 */
export function aggregateMedicineFlow(
  transactions: EnrichedTransaction[],
): Map<string, MedicineFlowStats> {
  const map = new Map<string, MedicineFlowStats>();

  const bump = (key: string, tx: EnrichedTransaction) => {
    if (!key) return;
    const prev = map.get(key) ?? {
      totalCount: 0,
      givenQty: 0,
      receivedQty: 0,
      givenCount: 0,
      receivedCount: 0,
      commonUnit: '',
    };
    prev.totalCount += 1;
    if (tx.type === 'given') {
      prev.givenQty = roundQuantity(prev.givenQty + tx.quantity);
      prev.givenCount += 1;
    } else {
      prev.receivedQty = roundQuantity(prev.receivedQty + tx.quantity);
      prev.receivedCount += 1;
    }
    if (!prev.commonUnit && tx.unit) {
      prev.commonUnit = tx.unit;
    }
    map.set(key, prev);
  };

  for (const tx of transactions) {
    if (tx.medicineId) bump(tx.medicineId, tx);
    const norm = tx.medicineName.trim().toLowerCase();
    if (norm && norm !== tx.medicineId) bump(norm, tx);
  }

  return map;
}

/**
 * Builds a clean, plain-language pharmacy ledger statement for WhatsApp or clipboard sharing.
 */
export function buildPharmacyStatementText(params: {
  summary: PharmacySummary;
  transactions: EnrichedTransaction[];
  currencySymbol: string;
  language: AppLanguage;
  todayDateStr: string;
}): string {
  const { summary, transactions, currencySymbol, language, todayDateStr } = params;
  const { pharmacy, totalReceivable, totalPayable, netBalance } = summary;
  const openDues = transactions.filter(
    (tx) =>
      tx.pharmacyId === pharmacy.id &&
      (tx.remainingAmount > 0 || tx.totalAmount === null),
  );

  const dateLabel = formatDateDisplay(todayDateStr, language);
  const recStr = formatMoney(totalReceivable, currencySymbol, language);
  const payStr = formatMoney(totalPayable, currencySymbol, language);
  const absNetStr = formatMoney(Math.abs(netBalance), currencySymbol, language);

  if (language === 'bn') {
    const netSentence =
      netBalance > 0
        ? `নিট হিসাব: আপনি দেবেন ${absNetStr} (আমাদের পাওনা)`
        : netBalance < 0
          ? `নিট হিসাব: আপনি পাবেন ${absNetStr} (আমাদের দেনা)`
          : 'নিট হিসাব: সম্পূর্ণ পরিশোধিত (৳০)';

    const lines: string[] = [
      `MEDI list — লেনদেনের হিসাব`,
      `ফার্মেসি: ${pharmacy.name}`,
      `তারিখ: ${dateLabel}`,
      `────────────────`,
      `আমাদের পাওনা (ওষুধ দেওয়া): ${recStr}`,
      `আমাদের দেনা (ওষুধ নেওয়া): ${payStr}`,
      netSentence,
    ];

    if (openDues.length > 0) {
      lines.push('', 'বাকি লেনদেনের তালিকা:');
      for (const tx of openDues.slice(0, 12)) {
        const qty = `${formatQuantity(tx.quantity, 'bn')}${tx.unit ? ` ${tx.unit}` : ''}`;
        const txDate = formatDateDisplay(tx.transactionDate, 'bn');
        if (tx.totalAmount === null) {
          lines.push(`• ${tx.medicineName} (${qty}) — দাম বাকি [${txDate}]`);
        } else {
          const dir = tx.type === 'given' ? 'পাওনা' : 'দেনা';
          const rem = formatMoney(tx.remainingAmount, currencySymbol, 'bn');
          lines.push(`• ${tx.medicineName} (${qty}) — ${dir} ${rem} [${txDate}]`);
        }
      }
      if (openDues.length > 12) {
        lines.push(`...এবং আরও ${formatQuantity(openDues.length - 12, 'bn')}টি লেনদেন`);
      }
    }

    return lines.join('\n');
  }

  const netSentence =
    netBalance > 0
      ? `Net Balance: Receivable ${absNetStr} (Due to us)`
      : netBalance < 0
        ? `Net Balance: Payable ${absNetStr} (We owe you)`
        : 'Net Balance: Fully Settled (0)';

  const lines: string[] = [
    `MEDI list — Ledger Statement`,
    `Pharmacy: ${pharmacy.name}`,
    `Date: ${dateLabel}`,
    `────────────────`,
    `Receivable (Medicine Given): ${recStr}`,
    `Payable (Medicine Received): ${payStr}`,
    netSentence,
  ];

  if (openDues.length > 0) {
    lines.push('', 'Open Due Entries:');
    for (const tx of openDues.slice(0, 12)) {
      const qty = `${formatQuantity(tx.quantity, 'en')}${tx.unit ? ` ${tx.unit}` : ''}`;
      const txDate = formatDateDisplay(tx.transactionDate, 'en');
      if (tx.totalAmount === null) {
        lines.push(`• ${tx.medicineName} (${qty}) — Price pending [${txDate}]`);
      } else {
        const dir = tx.type === 'given' ? 'Receivable' : 'Payable';
        const rem = formatMoney(tx.remainingAmount, currencySymbol, 'en');
        lines.push(`• ${tx.medicineName} (${qty}) — ${dir} ${rem} [${txDate}]`);
      }
    }
    if (openDues.length > 12) {
      lines.push(`...and ${openDues.length - 12} more open entries`);
    }
  }

  return lines.join('\n');
}

/**
 * Generates a safe WhatsApp share link (`https://wa.me/...`).
 * Automatically normalizes local Bangladesh 11-digit mobile numbers (`01XXXXXXXXX`) to `8801XXXXXXXXX`.
 */
export function buildWhatsAppShareUrl(phone: string, text: string): string {
  const digitsOnly = phone.replace(/[^0-9]/g, '');
  let normalizedPhone = digitsOnly;
  if (/^01[3-9][0-9]{8}$/.test(digitsOnly)) {
    normalizedPhone = `88${digitsOnly}`;
  }
  const encoded = encodeURIComponent(text);
  if (normalizedPhone.length >= 10 && normalizedPhone.length <= 15) {
    return `https://wa.me/${normalizedPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

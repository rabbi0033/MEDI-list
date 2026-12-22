import {
  SCHEMA_LIMITS,
  type BackupPayload,
  type CategoryRecord,
  type MedicineRecord,
  type PharmacyRecord,
} from '../types/ledger';
import { roundMoney, roundQuantity } from './accounting';

/**
 * Normalizes a name for case-insensitive and whitespace-insensitive duplicate prevention.
 */
export function normalizeName(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Trims and truncates string values strictly within Firestore blueprint bounds.
 */
export function sanitizeText(input: string, maxLength: number): string {
  return input.trim().slice(0, maxLength);
}

/**
 * Strips unexpected characters from a phone number before rendering in a tel: href.
 */
export function sanitizePhoneHref(phone: string): string {
  return phone.replace(/[^0-9+*#-]/g, '');
}

/**
 * Generates a Firestore-rule-compliant document ID matching ^[a-zA-Z0-9_\-]+$.
 */
export function generateStableId(prefix: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'rec';
  const timePart = Date.now().toString(36);
  const randPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${safePrefix}_${timePart}_${randPart}`;
}

/**
 * Returns today's local date in YYYY-MM-DD format.
 */
export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateString(value: string): boolean {
  if (!SCHEMA_LIMITS.DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

export function findDuplicateMedicine(
  medicines: MedicineRecord[],
  candidateName: string,
  excludeId?: string,
): MedicineRecord | undefined {
  const normalized = normalizeName(candidateName);
  if (!normalized) return undefined;
  return medicines.find(
    (m) => m.normalizedName === normalized && m.id !== excludeId,
  );
}

export function findDuplicatePharmacy(
  pharmacies: PharmacyRecord[],
  candidateName: string,
  excludeId?: string,
): PharmacyRecord | undefined {
  const normalized = normalizeName(candidateName);
  if (!normalized) return undefined;
  return pharmacies.find(
    (p) => p.normalizedName === normalized && p.id !== excludeId,
  );
}

export function findDuplicateCategory(
  categories: CategoryRecord[],
  candidateName: string,
  excludeId?: string,
): CategoryRecord | undefined {
  const normalized = normalizeName(candidateName);
  if (!normalized) return undefined;
  return categories.find(
    (c) => c.normalizedName === normalized && c.id !== excludeId,
  );
}

export interface TransactionInput {
  pharmacyId: string;
  type: 'received' | 'given';
  medicineName: string;
  quantityRaw: string;
  unit: string;
  totalAmountRaw: string;
  transactionDate: string;
  notes: string;
}

export interface ValidatedTransactionInput {
  pharmacyId: string;
  type: 'received' | 'given';
  medicineName: string;
  quantity: number;
  unit: string;
  totalAmount: number | null;
  transactionDate: string;
  notes: string;
}

export function validateTransactionInput(
  input: TransactionInput,
): { ok: true; data: ValidatedTransactionInput } | { ok: false; errorKey: string } {
  if (!input.pharmacyId || !SCHEMA_LIMITS.ID_PATTERN.test(input.pharmacyId)) {
    return { ok: false, errorKey: 'validation.pharmacyRequired' };
  }
  if (input.type !== 'received' && input.type !== 'given') {
    return { ok: false, errorKey: 'validation.typeRequired' };
  }
  const medicineName = sanitizeText(input.medicineName, SCHEMA_LIMITS.MEDICINE_NAME_MAX);
  if (!medicineName) {
    return { ok: false, errorKey: 'validation.medicineRequired' };
  }
  const qtyNum = Number(input.quantityRaw);
  if (!input.quantityRaw.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0 || qtyNum > SCHEMA_LIMITS.MAX_QUANTITY) {
    return { ok: false, errorKey: 'validation.quantityInvalid' };
  }

  let totalAmount: number | null = null;
  if (input.totalAmountRaw.trim() !== '') {
    const amtNum = Number(input.totalAmountRaw);
    if (!Number.isFinite(amtNum) || amtNum < 0 || amtNum > SCHEMA_LIMITS.MAX_AMOUNT) {
      return { ok: false, errorKey: 'validation.amountInvalid' };
    }
    totalAmount = roundMoney(amtNum);
  }

  const txDate = input.transactionDate.trim() || getTodayDateString();
  if (!isValidDateString(txDate)) {
    return { ok: false, errorKey: 'validation.dateInvalid' };
  }

  return {
    ok: true,
    data: {
      pharmacyId: input.pharmacyId,
      type: input.type,
      medicineName,
      quantity: roundQuantity(qtyNum),
      unit: sanitizeText(input.unit, SCHEMA_LIMITS.UNIT_MAX),
      totalAmount,
      transactionDate: txDate,
      notes: sanitizeText(input.notes, SCHEMA_LIMITS.NOTES_MAX),
    },
  };
}

export interface BackupValidationResult {
  valid: boolean;
  errorKey?: string;
  payload?: BackupPayload;
  summary?: {
    categories: number;
    pharmacies: number;
    medicines: number;
    transactions: number;
    payments: number;
    auditLogs: number;
  };
}

/**
 * Strictly validates a parsed JSON backup structure before any restore action.
 * Never overwrites or accepts malformed records.
 */
export function validateBackupJson(rawText: string): BackupValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, errorKey: 'backup.invalidJson' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, errorKey: 'backup.invalidStructure' };
  }

  const obj = parsed as Record<string, unknown>;
  if ((obj.app !== 'MEDI list' && obj.app !== 'MedLedger') || typeof obj.version !== 'number') {
    return { valid: false, errorKey: 'backup.invalidFormat' };
  }

  const requiredArrays = [
    'categories',
    'pharmacies',
    'medicines',
    'transactions',
    'payments',
    'auditLogs',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      return { valid: false, errorKey: 'backup.missingCollection' };
    }
  }

  const payload = obj as unknown as BackupPayload;

  // Validate categories, medicines, pharmacies, transactions, payments, auditLogs, and referential integrity
  for (const cat of payload.categories) {
    if (
      !cat ||
      typeof cat.id !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(cat.id) ||
      typeof cat.name !== 'string' ||
      cat.name.trim().length === 0
    ) {
      return { valid: false, errorKey: 'backup.corruptCategory' };
    }
  }

  for (const med of payload.medicines) {
    if (
      !med ||
      typeof med.id !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(med.id) ||
      typeof med.name !== 'string' ||
      med.name.trim().length === 0
    ) {
      return { valid: false, errorKey: 'backup.corruptMedicine' };
    }
  }

  const pharmacyIds = new Set<string>();
  for (const ph of payload.pharmacies) {
    if (
      !ph ||
      typeof ph.id !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(ph.id) ||
      typeof ph.name !== 'string' ||
      ph.name.trim().length === 0
    ) {
      return { valid: false, errorKey: 'backup.corruptPharmacy' };
    }
    pharmacyIds.add(ph.id);
  }

  const transactionIds = new Set<string>();
  for (const tx of payload.transactions) {
    if (
      !tx ||
      typeof tx.id !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(tx.id) ||
      typeof tx.pharmacyId !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(tx.pharmacyId) ||
      (tx.type !== 'received' && tx.type !== 'given') ||
      typeof tx.medicineName !== 'string' ||
      tx.medicineName.trim().length === 0 ||
      typeof tx.quantity !== 'number' ||
      !Number.isFinite(tx.quantity) ||
      tx.quantity <= 0 ||
      !isValidDateString(tx.transactionDate) ||
      (tx.totalAmount !== null &&
        (typeof tx.totalAmount !== 'number' ||
          !Number.isFinite(tx.totalAmount) ||
          tx.totalAmount < 0))
    ) {
      return { valid: false, errorKey: 'backup.corruptTransaction' };
    }
    if (!pharmacyIds.has(tx.pharmacyId)) {
      return { valid: false, errorKey: 'backup.brokenReference' };
    }
    transactionIds.add(tx.id);
  }

  for (const pay of payload.payments) {
    if (
      !pay ||
      typeof pay.id !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(pay.id) ||
      typeof pay.transactionId !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(pay.transactionId) ||
      typeof pay.pharmacyId !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(pay.pharmacyId) ||
      (pay.transactionType !== 'received' && pay.transactionType !== 'given') ||
      typeof pay.amount !== 'number' ||
      !Number.isFinite(pay.amount) ||
      pay.amount <= 0 ||
      !isValidDateString(pay.paymentDate)
    ) {
      return { valid: false, errorKey: 'backup.corruptPayment' };
    }
    if (!transactionIds.has(pay.transactionId) || !pharmacyIds.has(pay.pharmacyId)) {
      return { valid: false, errorKey: 'backup.brokenReference' };
    }
  }

  const validAuditActions = new Set(['edit', 'amount_added', 'correction_entry', 'payment_edited']);
  for (const log of payload.auditLogs) {
    if (
      !log ||
      typeof log.id !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(log.id) ||
      (log.entityType !== 'transaction' && log.entityType !== 'payment') ||
      typeof log.entityId !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(log.entityId) ||
      typeof log.transactionId !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(log.transactionId) ||
      typeof log.pharmacyId !== 'string' ||
      !SCHEMA_LIMITS.ID_PATTERN.test(log.pharmacyId) ||
      !validAuditActions.has(log.action)
    ) {
      return { valid: false, errorKey: 'backup.corruptAuditLog' };
    }
  }

  return {
    valid: true,
    payload,
    summary: {
      categories: payload.categories.length,
      pharmacies: payload.pharmacies.length,
      medicines: payload.medicines.length,
      transactions: payload.transactions.length,
      payments: payload.payments.length,
      auditLogs: payload.auditLogs.length,
    },
  };
}

/**
 * Escapes a value cleanly for RFC-4180 CSV export and neutralizes spreadsheet
 * formula prefixes (=, +, -, @, tab, CR) on text cells without altering numbers.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

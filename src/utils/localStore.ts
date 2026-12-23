import type {
  AuditLogRecord,
  BackupPayload,
  CategoryRecord,
  MedicineRecord,
  PaymentRecord,
  PharmacyRecord,
  TransactionRecord,
} from '../types/ledger';

export const LOCAL_LEDGER_STORAGE_KEY = 'medledger_local_store_v1';
export const LOCAL_BACKUP_META_KEY = 'medledger_last_backup_at';

export interface LocalLedgerSnapshot {
  version: 1;
  updatedAt: string;
  categories: CategoryRecord[];
  pharmacies: PharmacyRecord[];
  medicines: MedicineRecord[];
  transactions: TransactionRecord[];
  payments: PaymentRecord[];
  auditLogs: AuditLogRecord[];
}

export function createEmptyLocalSnapshot(): LocalLedgerSnapshot {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    categories: [],
    pharmacies: [],
    medicines: [],
    transactions: [],
    payments: [],
    auditLogs: [],
  };
}

export function hasAnyLedgerRecords(snapshot: {
  categories: unknown[];
  pharmacies: unknown[];
  medicines: unknown[];
  transactions: unknown[];
  payments: unknown[];
  auditLogs: unknown[];
}): boolean {
  return (
    snapshot.categories.length > 0 ||
    snapshot.pharmacies.length > 0 ||
    snapshot.medicines.length > 0 ||
    snapshot.transactions.length > 0 ||
    snapshot.payments.length > 0 ||
    snapshot.auditLogs.length > 0
  );
}

export function loadLocalLedgerSnapshot(): LocalLedgerSnapshot {
  try {
    if (typeof localStorage === 'undefined') return createEmptyLocalSnapshot();
    const raw = localStorage.getItem(LOCAL_LEDGER_STORAGE_KEY);
    if (!raw) return createEmptyLocalSnapshot();
    const parsed = JSON.parse(raw) as Partial<LocalLedgerSnapshot>;
    if (!parsed || typeof parsed !== 'object') return createEmptyLocalSnapshot();
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      pharmacies: Array.isArray(parsed.pharmacies) ? parsed.pharmacies : [],
      medicines: Array.isArray(parsed.medicines) ? parsed.medicines : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return createEmptyLocalSnapshot();
  }
}

export function saveLocalLedgerSnapshot(snapshot: Omit<LocalLedgerSnapshot, 'version' | 'updatedAt'>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const payload: LocalLedgerSnapshot = {
      version: 1,
      updatedAt: new Date().toISOString(),
      categories: snapshot.categories,
      pharmacies: snapshot.pharmacies,
      medicines: snapshot.medicines,
      transactions: snapshot.transactions,
      payments: snapshot.payments,
      auditLogs: snapshot.auditLogs,
    };
    localStorage.setItem(LOCAL_LEDGER_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode failures gracefully
  }
}

export function loadLastBackupAt(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const val = localStorage.getItem(LOCAL_BACKUP_META_KEY);
    return val && val.trim().length > 0 ? val : null;
  } catch {
    return null;
  }
}

export function saveLastBackupAt(isoTimestamp: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCAL_BACKUP_META_KEY, isoTimestamp);
  } catch {
    // Ignore storage failures
  }
}

function getRecordTimestamp(rec: { updatedAt?: string; createdAt?: string }): number {
  const raw = rec.updatedAt || rec.createdAt || '';
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Non-destructive merge of two record arrays by stable ID.
 * Keeps all unique IDs from both arrays; on ID collision keeps whichever record has a newer timestamp.
 */
export function mergeRecordCollections<
  T extends { id: string; updatedAt?: string; createdAt?: string },
>(existing: T[], incoming: T[]): { merged: T[]; addedCount: number; skippedCount: number } {
  const byId = new Map<string, T>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  let addedCount = 0;
  let skippedCount = 0;

  for (const item of incoming) {
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
      addedCount += 1;
    } else {
      const prevTs = getRecordTimestamp(prev);
      const nextTs = getRecordTimestamp(item);
      if (nextTs > prevTs) {
        byId.set(item.id, item);
      }
      skippedCount += 1;
    }
  }

  return {
    merged: Array.from(byId.values()),
    addedCount,
    skippedCount,
  };
}

/**
 * Merges two full ledger snapshots non-destructively across all 6 collections.
 */
export function mergeLedgerSnapshots(
  existing: Pick<
    LocalLedgerSnapshot,
    'categories' | 'pharmacies' | 'medicines' | 'transactions' | 'payments' | 'auditLogs'
  >,
  incoming: Pick<
    LocalLedgerSnapshot,
    'categories' | 'pharmacies' | 'medicines' | 'transactions' | 'payments' | 'auditLogs'
  >,
): {
  merged: LocalLedgerSnapshot;
  addedCount: number;
  skippedCount: number;
} {
  const cats = mergeRecordCollections(existing.categories, incoming.categories);
  const phs = mergeRecordCollections(existing.pharmacies, incoming.pharmacies);
  const meds = mergeRecordCollections(existing.medicines, incoming.medicines);
  const txs = mergeRecordCollections(existing.transactions, incoming.transactions);
  const pays = mergeRecordCollections(existing.payments, incoming.payments);
  const logs = mergeRecordCollections(existing.auditLogs, incoming.auditLogs);

  cats.merged.sort((a, b) => a.name.localeCompare(b.name));
  phs.merged.sort((a, b) => a.name.localeCompare(b.name));
  meds.merged.sort((a, b) => a.name.localeCompare(b.name));
  txs.merged.sort((a, b) => {
    const dateCmp = b.transactionDate.localeCompare(a.transactionDate);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });
  pays.merged.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  logs.merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    merged: {
      version: 1,
      updatedAt: new Date().toISOString(),
      categories: cats.merged,
      pharmacies: phs.merged,
      medicines: meds.merged,
      transactions: txs.merged,
      payments: pays.merged,
      auditLogs: logs.merged,
    },
    addedCount:
      cats.addedCount +
      phs.addedCount +
      meds.addedCount +
      txs.addedCount +
      pays.addedCount +
      logs.addedCount,
    skippedCount:
      cats.skippedCount +
      phs.skippedCount +
      meds.skippedCount +
      txs.skippedCount +
      pays.skippedCount +
      logs.skippedCount,
  };
}

/**
 * Returns a BackupPayload containing only records present in `source` whose IDs are missing from `target`.
 * Used for safe additive cloud upload when merging local device records into Firebase Firestore.
 */
export function computeMissingRecordsForTarget(
  source: Pick<
    LocalLedgerSnapshot,
    'categories' | 'pharmacies' | 'medicines' | 'transactions' | 'payments' | 'auditLogs'
  >,
  target: Pick<
    LocalLedgerSnapshot,
    'categories' | 'pharmacies' | 'medicines' | 'transactions' | 'payments' | 'auditLogs'
  >,
): { payload: BackupPayload; missingCount: number } {
  const catIds = new Set(target.categories.map((c) => c.id));
  const phIds = new Set(target.pharmacies.map((p) => p.id));
  const medIds = new Set(target.medicines.map((m) => m.id));
  const txIds = new Set(target.transactions.map((tx) => tx.id));
  const payIds = new Set(target.payments.map((p) => p.id));
  const logIds = new Set(target.auditLogs.map((l) => l.id));

  const categories = source.categories.filter((c) => !catIds.has(c.id));
  const pharmacies = source.pharmacies.filter((p) => !phIds.has(p.id));
  const medicines = source.medicines.filter((m) => !medIds.has(m.id));
  const transactions = source.transactions.filter((tx) => !txIds.has(tx.id));
  const payments = source.payments.filter((p) => !payIds.has(p.id));
  const auditLogs = source.auditLogs.filter((l) => !logIds.has(l.id));

  const missingCount =
    categories.length +
    pharmacies.length +
    medicines.length +
    transactions.length +
    payments.length +
    auditLogs.length;

  return {
    payload: {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'MEDI list',
      categories,
      pharmacies,
      medicines,
      transactions,
      payments,
      auditLogs,
    },
    missingCount,
  };
}

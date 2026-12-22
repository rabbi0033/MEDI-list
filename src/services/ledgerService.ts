import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  SCHEMA_LIMITS,
  type AuditAction,
  type AuditLogRecord,
  type BackupPayload,
  type CategoryRecord,
  type MedicineRecord,
  type PaymentRecord,
  type PharmacyRecord,
  type TransactionRecord,
  type TransactionType,
  type UserSettingsRecord,
} from '../types/ledger';
import { roundMoney, roundQuantity } from '../utils/accounting';
import { generateStableId, normalizeName, sanitizeText } from '../utils/validation';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

function mapCategory(id: string, data: DocumentData): CategoryRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    normalizedName: String(data.normalizedName ?? ''),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapPharmacy(id: string, data: DocumentData): PharmacyRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    normalizedName: String(data.normalizedName ?? ''),
    phone: String(data.phone ?? ''),
    address: String(data.address ?? ''),
    categoryId: String(data.categoryId ?? ''),
    categoryName: String(data.categoryName ?? ''),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapMedicine(id: string, data: DocumentData): MedicineRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    normalizedName: String(data.normalizedName ?? ''),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapTransaction(id: string, data: DocumentData): TransactionRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    pharmacyId: String(data.pharmacyId ?? ''),
    pharmacyName: String(data.pharmacyName ?? ''),
    type: data.type === 'given' ? 'given' : 'received',
    medicineId: String(data.medicineId ?? ''),
    medicineName: String(data.medicineName ?? ''),
    quantity: Number(data.quantity ?? 0),
    unit: String(data.unit ?? ''),
    totalAmount: data.totalAmount === null || data.totalAmount === undefined ? null : Number(data.totalAmount),
    originalAmount:
      data.originalAmount === null || data.originalAmount === undefined
        ? null
        : Number(data.originalAmount),
    transactionDate: String(data.transactionDate ?? ''),
    notes: String(data.notes ?? ''),
    editCount: Number(data.editCount ?? 0),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapPayment(id: string, data: DocumentData): PaymentRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    transactionId: String(data.transactionId ?? ''),
    pharmacyId: String(data.pharmacyId ?? ''),
    transactionType: data.transactionType === 'given' ? 'given' : 'received',
    amount: Number(data.amount ?? 0),
    paymentDate: String(data.paymentDate ?? ''),
    note: String(data.note ?? ''),
    editCount: Number(data.editCount ?? 0),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapAuditLog(id: string, data: DocumentData): AuditLogRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    entityType: data.entityType === 'payment' ? 'payment' : 'transaction',
    entityId: String(data.entityId ?? ''),
    transactionId: String(data.transactionId ?? ''),
    pharmacyId: String(data.pharmacyId ?? ''),
    action: (data.action as AuditAction) || 'edit',
    reason: String(data.reason ?? ''),
    adjustmentDelta:
      data.adjustmentDelta === null || data.adjustmentDelta === undefined
        ? null
        : Number(data.adjustmentDelta),
    originalValues: (data.originalValues as Record<string, string | number | null>) ?? {},
    updatedValues: (data.updatedValues as Record<string, string | number | null>) ?? {},
    createdAt: timestampToIso(data.createdAt),
  };
}

export interface LiveLedgerCallbacks {
  onCategories: (items: CategoryRecord[], pending: boolean) => void;
  onPharmacies: (items: PharmacyRecord[], pending: boolean) => void;
  onMedicines: (items: MedicineRecord[], pending: boolean) => void;
  onTransactions: (items: TransactionRecord[], pending: boolean) => void;
  onPayments: (items: PaymentRecord[], pending: boolean) => void;
  onAuditLogs: (items: AuditLogRecord[], pending: boolean) => void;
  onError: (err: Error) => void;
}

/**
 * Attaches real-time Firestore listeners scoped strictly to the authenticated owner.
 * Bounded with explicit limits for Enterprise quota discipline.
 */
export function subscribeOwnerLedger(ownerId: string, callbacks: LiveLedgerCallbacks): () => void {
  const unsubscribers: Array<() => void> = [];

  const attach = <T>(
    collectionName: string,
    maxDocs: number,
    mapper: (id: string, data: DocumentData) => T,
    handler: (items: T[], pending: boolean) => void,
  ) => {
    const q = query(
      collection(db, collectionName),
      where('ownerId', '==', ownerId),
      limit(maxDocs),
    );
    const unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        const items = snapshot.docs.map((d) => mapper(d.id, d.data()));
        handler(items, snapshot.metadata.hasPendingWrites);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, collectionName);
        } catch (wrapped) {
          callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      },
    );
    unsubscribers.push(unsub);
  };

  attach('categories', 200, mapCategory, callbacks.onCategories);
  attach('pharmacies', 500, mapPharmacy, callbacks.onPharmacies);
  attach('medicines', 1000, mapMedicine, callbacks.onMedicines);
  attach('transactions', 2000, mapTransaction, callbacks.onTransactions);
  attach('payments', 3000, mapPayment, callbacks.onPayments);
  attach('auditLogs', 2000, mapAuditLog, callbacks.onAuditLogs);

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}

export async function createCategoryDoc(ownerId: string, name: string): Promise<string> {
  const id = generateStableId('cat');
  const cleanName = sanitizeText(name, SCHEMA_LIMITS.CATEGORY_NAME_MAX);
  const path = `categories/${id}`;
  try {
    await setDoc(doc(db, 'categories', id), {
      ownerId,
      name: cleanName,
      normalizedName: normalizeName(cleanName),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCategoryDoc(
  id: string,
  name: string,
  affectedPharmacyIds: string[] = [],
): Promise<void> {
  const cleanName = sanitizeText(name, SCHEMA_LIMITS.CATEGORY_NAME_MAX);
  const path = `categories/${id}`;
  try {
    if (affectedPharmacyIds.length === 0) {
      await updateDoc(doc(db, 'categories', id), {
        name: cleanName,
        normalizedName: normalizeName(cleanName),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < affectedPharmacyIds.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      if (i === 0) {
        batch.update(doc(db, 'categories', id), {
          name: cleanName,
          normalizedName: normalizeName(cleanName),
          updatedAt: serverTimestamp(),
        });
      }
      for (const phId of affectedPharmacyIds.slice(i, i + CHUNK_SIZE)) {
        batch.update(doc(db, 'pharmacies', phId), {
          categoryName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategoryDoc(
  id: string,
  affectedPharmacyIds: string[] = [],
): Promise<void> {
  const path = `categories/${id}`;
  try {
    if (affectedPharmacyIds.length === 0) {
      await deleteDoc(doc(db, 'categories', id));
      return;
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < affectedPharmacyIds.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      if (i === 0) {
        batch.delete(doc(db, 'categories', id));
      }
      for (const phId of affectedPharmacyIds.slice(i, i + CHUNK_SIZE)) {
        batch.update(doc(db, 'pharmacies', phId), {
          categoryId: '',
          categoryName: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createPharmacyDoc(
  ownerId: string,
  input: {
    name: string;
    phone: string;
    address: string;
    categoryId: string;
    categoryName: string;
  },
): Promise<string> {
  const id = generateStableId('ph');
  const cleanName = sanitizeText(input.name, SCHEMA_LIMITS.PHARMACY_NAME_MAX);
  const path = `pharmacies/${id}`;
  try {
    await setDoc(doc(db, 'pharmacies', id), {
      ownerId,
      name: cleanName,
      normalizedName: normalizeName(cleanName),
      phone: sanitizeText(input.phone, SCHEMA_LIMITS.PHONE_MAX),
      address: sanitizeText(input.address, SCHEMA_LIMITS.ADDRESS_MAX),
      categoryId: sanitizeText(input.categoryId, SCHEMA_LIMITS.ID_MAX),
      categoryName: sanitizeText(input.categoryName, SCHEMA_LIMITS.CATEGORY_NAME_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePharmacyDoc(
  id: string,
  input: {
    name: string;
    phone: string;
    address: string;
    categoryId: string;
    categoryName: string;
  },
): Promise<void> {
  const cleanName = sanitizeText(input.name, SCHEMA_LIMITS.PHARMACY_NAME_MAX);
  const path = `pharmacies/${id}`;
  try {
    await updateDoc(doc(db, 'pharmacies', id), {
      name: cleanName,
      normalizedName: normalizeName(cleanName),
      phone: sanitizeText(input.phone, SCHEMA_LIMITS.PHONE_MAX),
      address: sanitizeText(input.address, SCHEMA_LIMITS.ADDRESS_MAX),
      categoryId: sanitizeText(input.categoryId, SCHEMA_LIMITS.ID_MAX),
      categoryName: sanitizeText(input.categoryName, SCHEMA_LIMITS.CATEGORY_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePharmacyDoc(id: string): Promise<void> {
  const path = `pharmacies/${id}`;
  try {
    await deleteDoc(doc(db, 'pharmacies', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMedicineDoc(ownerId: string, name: string): Promise<string> {
  const id = generateStableId('med');
  const cleanName = sanitizeText(name, SCHEMA_LIMITS.MEDICINE_NAME_MAX);
  const path = `medicines/${id}`;
  try {
    await setDoc(doc(db, 'medicines', id), {
      ownerId,
      name: cleanName,
      normalizedName: normalizeName(cleanName),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMedicineDoc(id: string, name: string): Promise<void> {
  const cleanName = sanitizeText(name, SCHEMA_LIMITS.MEDICINE_NAME_MAX);
  const path = `medicines/${id}`;
  try {
    await updateDoc(doc(db, 'medicines', id), {
      name: cleanName,
      normalizedName: normalizeName(cleanName),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMedicineDoc(id: string): Promise<void> {
  const path = `medicines/${id}`;
  try {
    await deleteDoc(doc(db, 'medicines', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTransactionDoc(
  ownerId: string,
  input: {
    pharmacyId: string;
    pharmacyName: string;
    type: TransactionType;
    medicineId: string;
    medicineName: string;
    quantity: number;
    unit: string;
    totalAmount: number | null;
    transactionDate: string;
    notes: string;
  },
): Promise<string> {
  const id = generateStableId('tx');
  const path = `transactions/${id}`;
  const cleanAmount = input.totalAmount === null ? null : roundMoney(input.totalAmount);
  try {
    await setDoc(doc(db, 'transactions', id), {
      ownerId,
      pharmacyId: input.pharmacyId,
      pharmacyName: sanitizeText(input.pharmacyName, SCHEMA_LIMITS.PHARMACY_NAME_MAX),
      type: input.type,
      medicineId: sanitizeText(input.medicineId, SCHEMA_LIMITS.ID_MAX),
      medicineName: sanitizeText(input.medicineName, SCHEMA_LIMITS.MEDICINE_NAME_MAX),
      quantity: roundQuantity(input.quantity),
      unit: sanitizeText(input.unit, SCHEMA_LIMITS.UNIT_MAX),
      totalAmount: cleanAmount,
      originalAmount: cleanAmount,
      transactionDate: input.transactionDate,
      notes: sanitizeText(input.notes, SCHEMA_LIMITS.NOTES_MAX),
      editCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Atomically updates a transaction AND appends an immutable audit log entry
 * recording original values, updated values, reason, and server timestamp.
 */
export async function updateTransactionWithAudit(
  ownerId: string,
  existingTx: TransactionRecord,
  updates: {
    medicineId: string;
    medicineName: string;
    quantity: number;
    unit: string;
    totalAmount: number | null;
    transactionDate: string;
    notes: string;
  },
  auditMeta: {
    action: AuditAction;
    reason: string;
    adjustmentDelta?: number | null;
  },
): Promise<void> {
  const txPath = `transactions/${existingTx.id}`;
  const auditId = generateStableId('aud');
  const nextTotal = updates.totalAmount === null ? null : roundMoney(updates.totalAmount);
  const nextOriginalAmount =
    existingTx.originalAmount !== null ? existingTx.originalAmount : nextTotal;

  const originalValues: Record<string, string | number | null> = {
    medicineName: existingTx.medicineName,
    quantity: existingTx.quantity,
    unit: existingTx.unit,
    totalAmount: existingTx.totalAmount,
    transactionDate: existingTx.transactionDate,
    notes: existingTx.notes,
  };

  const updatedValues: Record<string, string | number | null> = {
    medicineName: sanitizeText(updates.medicineName, SCHEMA_LIMITS.MEDICINE_NAME_MAX),
    quantity: roundQuantity(updates.quantity),
    unit: sanitizeText(updates.unit, SCHEMA_LIMITS.UNIT_MAX),
    totalAmount: nextTotal,
    transactionDate: updates.transactionDate,
    notes: sanitizeText(updates.notes, SCHEMA_LIMITS.NOTES_MAX),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'transactions', existingTx.id), {
      medicineId: sanitizeText(updates.medicineId, SCHEMA_LIMITS.ID_MAX),
      medicineName: updatedValues.medicineName,
      quantity: updatedValues.quantity,
      unit: updatedValues.unit,
      totalAmount: nextTotal,
      originalAmount: nextOriginalAmount,
      transactionDate: updates.transactionDate,
      notes: updatedValues.notes,
      editCount: existingTx.editCount + 1,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'auditLogs', auditId), {
      ownerId,
      entityType: 'transaction',
      entityId: existingTx.id,
      transactionId: existingTx.id,
      pharmacyId: existingTx.pharmacyId,
      action: auditMeta.action,
      reason: sanitizeText(auditMeta.reason, SCHEMA_LIMITS.AUDIT_REASON_MAX),
      adjustmentDelta:
        auditMeta.adjustmentDelta === undefined ? null : auditMeta.adjustmentDelta,
      originalValues,
      updatedValues,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, txPath);
  }
}

export async function createPaymentDoc(
  ownerId: string,
  input: {
    transactionId: string;
    pharmacyId: string;
    transactionType: TransactionType;
    amount: number;
    paymentDate: string;
    note: string;
  },
): Promise<string> {
  const id = generateStableId('pay');
  const path = `payments/${id}`;
  try {
    await setDoc(doc(db, 'payments', id), {
      ownerId,
      transactionId: input.transactionId,
      pharmacyId: input.pharmacyId,
      transactionType: input.transactionType,
      amount: roundMoney(input.amount),
      paymentDate: input.paymentDate,
      note: sanitizeText(input.note, SCHEMA_LIMITS.PAYMENT_NOTE_MAX),
      editCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Atomically updates a payment record AND appends an immutable audit log entry.
 */
export async function updatePaymentWithAudit(
  ownerId: string,
  existingPayment: PaymentRecord,
  updates: {
    amount: number;
    paymentDate: string;
    note: string;
  },
  reason: string,
): Promise<void> {
  const path = `payments/${existingPayment.id}`;
  const auditId = generateStableId('aud');
  const nextAmount = roundMoney(updates.amount);
  const cleanNote = sanitizeText(updates.note, SCHEMA_LIMITS.PAYMENT_NOTE_MAX);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'payments', existingPayment.id), {
      amount: nextAmount,
      paymentDate: updates.paymentDate,
      note: cleanNote,
      editCount: existingPayment.editCount + 1,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'auditLogs', auditId), {
      ownerId,
      entityType: 'payment',
      entityId: existingPayment.id,
      transactionId: existingPayment.transactionId,
      pharmacyId: existingPayment.pharmacyId,
      action: 'payment_edited',
      reason: sanitizeText(reason, SCHEMA_LIMITS.AUDIT_REASON_MAX),
      adjustmentDelta: roundMoney(nextAmount - existingPayment.amount),
      originalValues: {
        amount: existingPayment.amount,
        paymentDate: existingPayment.paymentDate,
        note: existingPayment.note,
      },
      updatedValues: {
        amount: nextAmount,
        paymentDate: updates.paymentDate,
        note: cleanNote,
      },
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserSettingsDoc(ownerId: string): Promise<UserSettingsRecord | null> {
  const path = `settings/${ownerId}`;
  try {
    const snap = await getDoc(doc(db, 'settings', ownerId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ownerId: String(data.ownerId ?? ownerId),
      language: data.language === 'bn' ? 'bn' : 'en',
      theme: data.theme === 'dark' || data.theme === 'light' ? data.theme : 'system',
      currencyCode: data.currencyCode || 'BDT',
      currencySymbol: String(data.currencySymbol || '৳'),
      pharmacyName: String(data.pharmacyName || ''),
      createdAt: timestampToIso(data.createdAt),
      updatedAt: timestampToIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserSettingsDoc(
  ownerId: string,
  settings: Omit<UserSettingsRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
  existsAlready: boolean,
): Promise<void> {
  const path = `settings/${ownerId}`;
  try {
    if (existsAlready) {
      await updateDoc(doc(db, 'settings', ownerId), {
        language: settings.language,
        theme: settings.theme,
        currencyCode: settings.currencyCode,
        currencySymbol: settings.currencySymbol,
        pharmacyName: sanitizeText(settings.pharmacyName, SCHEMA_LIMITS.PHARMACY_NAME_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'settings', ownerId), {
        ownerId,
        language: settings.language,
        theme: settings.theme,
        currencyCode: settings.currencyCode,
        currencySymbol: settings.currencySymbol,
        pharmacyName: sanitizeText(settings.pharmacyName, SCHEMA_LIMITS.PHARMACY_NAME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Safely restores non-duplicate records from a validated BackupPayload into Firestore
 * in strict dependency order (categories/pharmacies/medicines -> transactions -> payments/auditLogs).
 * Never overwrites existing documents.
 */
export async function restoreBackupToFirestore(
  ownerId: string,
  payload: BackupPayload,
  existingIds: {
    categories: Set<string>;
    pharmacies: Set<string>;
    medicines: Set<string>;
    transactions: Set<string>;
    payments: Set<string>;
    auditLogs: Set<string>;
  },
): Promise<{ addedCount: number; skippedCount: number }> {
  let addedCount = 0;
  let skippedCount = 0;

  const commitChunks = async (
    ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
    stagePath: string,
  ) => {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + CHUNK_SIZE)) {
        op(batch);
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, stagePath);
      }
    }
  };

  // Stage 1: Categories, Pharmacies, Medicines
  const stage1: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const cat of payload.categories) {
    if (existingIds.categories.has(cat.id)) {
      skippedCount++;
      continue;
    }
    const cleanName = sanitizeText(cat.name, SCHEMA_LIMITS.CATEGORY_NAME_MAX);
    stage1.push((batch) =>
      batch.set(doc(db, 'categories', cat.id), {
        ownerId,
        name: cleanName,
        normalizedName: normalizeName(cleanName),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    addedCount++;
  }

  for (const ph of payload.pharmacies) {
    if (existingIds.pharmacies.has(ph.id)) {
      skippedCount++;
      continue;
    }
    const cleanName = sanitizeText(ph.name, SCHEMA_LIMITS.PHARMACY_NAME_MAX);
    stage1.push((batch) =>
      batch.set(doc(db, 'pharmacies', ph.id), {
        ownerId,
        name: cleanName,
        normalizedName: normalizeName(cleanName),
        phone: sanitizeText(ph.phone || '', SCHEMA_LIMITS.PHONE_MAX),
        address: sanitizeText(ph.address || '', SCHEMA_LIMITS.ADDRESS_MAX),
        categoryId: sanitizeText(ph.categoryId || '', SCHEMA_LIMITS.ID_MAX),
        categoryName: sanitizeText(ph.categoryName || '', SCHEMA_LIMITS.CATEGORY_NAME_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    addedCount++;
  }

  for (const med of payload.medicines) {
    if (existingIds.medicines.has(med.id)) {
      skippedCount++;
      continue;
    }
    const cleanName = sanitizeText(med.name, SCHEMA_LIMITS.MEDICINE_NAME_MAX);
    stage1.push((batch) =>
      batch.set(doc(db, 'medicines', med.id), {
        ownerId,
        name: cleanName,
        normalizedName: normalizeName(cleanName),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    addedCount++;
  }
  await commitChunks(stage1, 'restore/stage1');

  // Stage 2: Transactions (require parent pharmacy to exist)
  const stage2: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const tx of payload.transactions) {
    if (existingIds.transactions.has(tx.id)) {
      skippedCount++;
      continue;
    }
    const cleanAmount = tx.totalAmount === null ? null : roundMoney(tx.totalAmount);
    const cleanOriginal =
      tx.originalAmount === null || tx.originalAmount === undefined
        ? cleanAmount
        : roundMoney(tx.originalAmount);
    stage2.push((batch) =>
      batch.set(doc(db, 'transactions', tx.id), {
        ownerId,
        pharmacyId: tx.pharmacyId,
        pharmacyName: sanitizeText(tx.pharmacyName, SCHEMA_LIMITS.PHARMACY_NAME_MAX),
        type: tx.type,
        medicineId: sanitizeText(tx.medicineId || '', SCHEMA_LIMITS.ID_MAX),
        medicineName: sanitizeText(tx.medicineName, SCHEMA_LIMITS.MEDICINE_NAME_MAX),
        quantity: roundQuantity(tx.quantity),
        unit: sanitizeText(tx.unit || '', SCHEMA_LIMITS.UNIT_MAX),
        totalAmount: cleanAmount,
        originalAmount: cleanOriginal,
        transactionDate: tx.transactionDate,
        notes: sanitizeText(tx.notes || '', SCHEMA_LIMITS.NOTES_MAX),
        editCount: Math.max(0, Number(tx.editCount || 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    addedCount++;
  }
  await commitChunks(stage2, 'restore/stage2');

  // Stage 3: Payments & AuditLogs (require parent transaction to exist)
  const stage3: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const pay of payload.payments) {
    if (existingIds.payments.has(pay.id)) {
      skippedCount++;
      continue;
    }
    stage3.push((batch) =>
      batch.set(doc(db, 'payments', pay.id), {
        ownerId,
        transactionId: pay.transactionId,
        pharmacyId: pay.pharmacyId,
        transactionType: pay.transactionType,
        amount: roundMoney(pay.amount),
        paymentDate: pay.paymentDate,
        note: sanitizeText(pay.note || '', SCHEMA_LIMITS.PAYMENT_NOTE_MAX),
        editCount: Math.max(0, Number(pay.editCount || 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    addedCount++;
  }

  for (const log of payload.auditLogs) {
    if (existingIds.auditLogs.has(log.id)) {
      skippedCount++;
      continue;
    }
    stage3.push((batch) =>
      batch.set(doc(db, 'auditLogs', log.id), {
        ownerId,
        entityType: log.entityType,
        entityId: log.entityId,
        transactionId: log.transactionId,
        pharmacyId: log.pharmacyId,
        action: log.action,
        reason: sanitizeText(log.reason || '', SCHEMA_LIMITS.AUDIT_REASON_MAX),
        adjustmentDelta: log.adjustmentDelta ?? null,
        originalValues: log.originalValues ?? {},
        updatedValues: log.updatedValues ?? {},
        createdAt: serverTimestamp(),
      }),
    );
    addedCount++;
  }
  await commitChunks(stage3, 'restore/stage3');

  return { addedCount, skippedCount };
}

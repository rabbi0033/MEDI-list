import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAllPharmacySummaries,
  calculatePharmacySummary,
  computePaymentStatus,
  computeRemainingAmount,
  enrichTransactions,
  filterTransactions,
  roundMoney,
  validatePaymentAgainstTransaction,
} from './accounting';
import {
  escapeCsvCell,
  findDuplicateMedicine,
  normalizeName,
  sanitizePhoneHref,
  validateBackupJson,
  validateTransactionInput,
} from './validation';
import {
  aggregateMedicineFlow,
  buildPharmacyStatementText,
  buildWhatsAppShareUrl,
  groupTransactionsByDate,
} from './ledgerInsights';
import {
  computeMissingRecordsForTarget,
  createEmptyLocalSnapshot,
  mergeLedgerSnapshots,
} from './localStore';
import type {
  AuditLogRecord,
  CategoryRecord,
  MedicineRecord,
  PaymentRecord,
  PharmacyRecord,
  TransactionRecord,
} from '../types/ledger';

const nowIso = '2026-12-22T10:00:00.000Z';

const pharmacyA: PharmacyRecord = {
  id: 'ph_a',
  ownerId: 'owner_1',
  name: 'Pharmacy A',
  normalizedName: 'pharmacy a',
  phone: '01711000001',
  address: 'Dhanmondi',
  categoryId: 'cat_reg',
  categoryName: 'Regular Pharmacy',
  createdAt: nowIso,
  updatedAt: nowIso,
};

const pharmacyB: PharmacyRecord = {
  id: 'ph_b',
  ownerId: 'owner_1',
  name: 'Pharmacy B',
  normalizedName: 'pharmacy b',
  phone: '',
  address: '',
  categoryId: '',
  categoryName: '',
  createdAt: nowIso,
  updatedAt: nowIso,
};

test('roundMoney avoids floating point drift', () => {
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
  assert.equal(roundMoney(199.995), 200);
});

test('no-amount transaction creates zero receivable and zero payable', () => {
  const txNoAmount: TransactionRecord = {
    id: 'tx_no_amt',
    ownerId: 'owner_1',
    pharmacyId: 'ph_b',
    pharmacyName: 'Pharmacy B',
    type: 'received',
    medicineId: 'med_1',
    medicineName: 'Napa',
    quantity: 10,
    unit: 'packets',
    totalAmount: null,
    originalAmount: null,
    transactionDate: '2026-12-22',
    notes: '',
    editCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const enriched = enrichTransactions([txNoAmount], [], []);
  assert.equal(enriched[0].paymentStatus, 'no_amount');
  assert.equal(enriched[0].remainingAmount, 0);

  const summary = calculatePharmacySummary(pharmacyB, enriched);
  assert.equal(summary.totalReceivable, 0);
  assert.equal(summary.totalPayable, 0);
  assert.equal(summary.netBalance, 0);
  assert.equal(summary.unpricedCount, 1);
});

test('multiple partial payments reduce remaining balance accurately until settled', () => {
  const tx: TransactionRecord = {
    id: 'tx_1',
    ownerId: 'owner_1',
    pharmacyId: 'ph_a',
    pharmacyName: 'Pharmacy A',
    type: 'received',
    medicineId: 'med_1',
    medicineName: 'Napa',
    quantity: 10,
    unit: 'packets',
    totalAmount: 500,
    originalAmount: 500,
    transactionDate: '2026-12-22',
    notes: '',
    editCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const partialPayments: PaymentRecord[] = [
    {
      id: 'pay_1',
      ownerId: 'owner_1',
      transactionId: 'tx_1',
      pharmacyId: 'ph_a',
      transactionType: 'received',
      amount: 200,
      paymentDate: '2026-12-22',
      note: 'Cash installment 1',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'pay_2',
      ownerId: 'owner_1',
      transactionId: 'tx_1',
      pharmacyId: 'ph_a',
      transactionType: 'received',
      amount: 100,
      paymentDate: '2026-12-24',
      note: 'Installment 2',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const enrichedPartial = enrichTransactions([tx], partialPayments, []);
  assert.equal(enrichedPartial[0].paidAmount, 300);
  assert.equal(enrichedPartial[0].remainingAmount, 200);
  assert.equal(enrichedPartial[0].paymentStatus, 'partial');

  // Overpayment must be rejected
  assert.deepEqual(
    validatePaymentAgainstTransaction(enrichedPartial[0], 250),
    { valid: false, reasonKey: 'exceedsRemaining' },
  );

  // Final installment settles remaining 200
  assert.deepEqual(
    validatePaymentAgainstTransaction(enrichedPartial[0], 200),
    { valid: true },
  );

  const finalPayment: PaymentRecord = {
    id: 'pay_3',
    ownerId: 'owner_1',
    transactionId: 'tx_1',
    pharmacyId: 'ph_a',
    transactionType: 'received',
    amount: 200,
    paymentDate: '2026-12-26',
    note: 'Final payment',
    editCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const enrichedPaid = enrichTransactions([tx], [...partialPayments, finalPayment], []);
  assert.equal(enrichedPaid[0].paidAmount, 500);
  assert.equal(enrichedPaid[0].remainingAmount, 0);
  assert.equal(enrichedPaid[0].paymentStatus, 'paid');
});

test('mutual adjustment example: owe 100, receivable 70 => net -30 without altering original amounts', () => {
  const txs: TransactionRecord[] = [
    {
      id: 'tx_rec',
      ownerId: 'owner_1',
      pharmacyId: 'ph_a',
      pharmacyName: 'Pharmacy A',
      type: 'received',
      medicineId: 'med_1',
      medicineName: 'Napa',
      quantity: 2,
      unit: 'packets',
      totalAmount: 100,
      originalAmount: 100,
      transactionDate: '2026-12-22',
      notes: '',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tx_giv',
      ownerId: 'owner_1',
      pharmacyId: 'ph_a',
      pharmacyName: 'Pharmacy A',
      type: 'given',
      medicineId: 'med_2',
      medicineName: 'Seclo 20',
      quantity: 1.5,
      unit: 'boxes',
      totalAmount: 70,
      originalAmount: 70,
      transactionDate: '2026-12-23',
      notes: '',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const enriched = enrichTransactions(txs, [], []);
  const { pharmacySummaries, globalSummary } = calculateAllPharmacySummaries(
    [pharmacyA, pharmacyB],
    enriched,
  );

  const summaryA = pharmacySummaries.find((s) => s.pharmacy.id === 'ph_a')!;
  assert.equal(summaryA.totalReceivable, 70);
  assert.equal(summaryA.totalPayable, 100);
  assert.equal(summaryA.netBalance, -30);

  // Original transaction totals remain untouched
  assert.equal(enriched.find((t) => t.id === 'tx_rec')?.totalAmount, 100);
  assert.equal(enriched.find((t) => t.id === 'tx_giv')?.totalAmount, 70);

  // Global summary matches
  assert.equal(globalSummary.totalReceivable, 70);
  assert.equal(globalSummary.totalPayable, 100);
  assert.equal(globalSummary.netBalance, -30);
});

test('filterTransactions filters by search, pharmacy, type, paymentStatus, and date range', () => {
  const txs: TransactionRecord[] = [
    {
      id: 'tx_1',
      ownerId: 'owner_1',
      pharmacyId: 'ph_a',
      pharmacyName: 'Pharmacy A',
      type: 'received',
      medicineId: 'med_1',
      medicineName: 'Napa Extra',
      quantity: 10,
      unit: 'packets',
      totalAmount: 500,
      originalAmount: 500,
      transactionDate: '2026-12-20',
      notes: 'Urgent order',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tx_2',
      ownerId: 'owner_1',
      pharmacyId: 'ph_b',
      pharmacyName: 'Pharmacy B',
      type: 'given',
      medicineId: 'med_2',
      medicineName: 'Seclo',
      quantity: 5,
      unit: 'strips',
      totalAmount: null,
      originalAmount: null,
      transactionDate: '2026-12-22',
      notes: '',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const enriched = enrichTransactions(txs, [], []);

  const onlyNoAmount = filterTransactions(enriched, {
    search: '',
    pharmacyId: 'all',
    type: 'all',
    paymentStatus: 'no_amount',
    dateFrom: '',
    dateTo: '',
  });
  assert.equal(onlyNoAmount.length, 1);
  assert.equal(onlyNoAmount[0].id, 'tx_2');

  const searchNapa = filterTransactions(enriched, {
    search: 'napa',
    pharmacyId: 'ph_a',
    type: 'received',
    paymentStatus: 'unpaid',
    dateFrom: '2026-12-19',
    dateTo: '2026-12-21',
  });
  assert.equal(searchNapa.length, 1);
  assert.equal(searchNapa[0].id, 'tx_1');
});

test('validation prevents invalid quantities, supports decimals and optional amounts, and catches duplicate medicines', () => {
  const validNoAmount = validateTransactionInput({
    pharmacyId: 'ph_a',
    type: 'given',
    medicineName: 'Napa',
    quantityRaw: '2.5',
    unit: 'boxes',
    totalAmountRaw: '',
    transactionDate: '2026-12-22',
    notes: '',
  });
  assert.equal(validNoAmount.ok, true);
  if (validNoAmount.ok) {
    assert.equal(validNoAmount.data.quantity, 2.5);
    assert.equal(validNoAmount.data.totalAmount, null);
  }

  const invalidQty = validateTransactionInput({
    pharmacyId: 'ph_a',
    type: 'given',
    medicineName: 'Napa',
    quantityRaw: '0',
    unit: '',
    totalAmountRaw: '100',
    transactionDate: '2026-12-22',
    notes: '',
  });
  assert.equal(invalidQty.ok, false);

  const medicines: MedicineRecord[] = [
    {
      id: 'med_1',
      ownerId: 'owner_1',
      name: 'Napa Extra',
      normalizedName: normalizeName('Napa Extra'),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  assert.ok(findDuplicateMedicine(medicines, '  napa   extra '));
  assert.equal(findDuplicateMedicine(medicines, 'Seclo'), undefined);
});

test('backup validation accepts valid MedLedger payload and rejects malformed JSON', () => {
  const validJson = JSON.stringify({
    version: 1,
    exportedAt: nowIso,
    app: 'MedLedger',
    categories: [],
    pharmacies: [pharmacyA],
    medicines: [],
    transactions: [],
    payments: [],
    auditLogs: [] as AuditLogRecord[],
  });
  const okResult = validateBackupJson(validJson);
  assert.equal(okResult.valid, true);
  assert.equal(okResult.summary?.pharmacies, 1);

  assert.equal(validateBackupJson('not json').valid, false);
  assert.equal(validateBackupJson(JSON.stringify({ app: 'Other' })).valid, false);
});

test('computeRemainingAmount and computePaymentStatus handle edge cases safely', () => {
  assert.equal(computeRemainingAmount(null, 0), 0);
  assert.equal(computePaymentStatus(null, 0), 'no_amount');
  assert.equal(computePaymentStatus(0, 0), 'paid');
  assert.equal(computePaymentStatus(500, 0), 'unpaid');
  assert.equal(computePaymentStatus(500, 150), 'partial');
  assert.equal(computePaymentStatus(500, 500), 'paid');
});

test('filterTransactions normalizes inverted dateFrom > dateTo ranges automatically', () => {
  const txs: TransactionRecord[] = [
    {
      id: 'tx_d1',
      ownerId: 'owner_1',
      pharmacyId: 'ph_a',
      pharmacyName: 'Pharmacy A',
      type: 'received',
      medicineId: 'med_1',
      medicineName: 'Napa',
      quantity: 5,
      unit: 'strips',
      totalAmount: 100,
      originalAmount: 100,
      transactionDate: '2026-12-20',
      notes: '',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tx_d2',
      ownerId: 'owner_1',
      pharmacyId: 'ph_a',
      pharmacyName: 'Pharmacy A',
      type: 'given',
      medicineId: 'med_2',
      medicineName: 'Seclo',
      quantity: 3,
      unit: 'boxes',
      totalAmount: 150,
      originalAmount: 150,
      transactionDate: '2026-12-25',
      notes: '',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const enriched = enrichTransactions(txs, [], []);
  const res = filterTransactions(enriched, {
    search: '',
    pharmacyId: 'all',
    type: 'all',
    paymentStatus: 'all',
    dateFrom: '2026-12-22',
    dateTo: '2026-12-18',
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].id, 'tx_d1');
});

test('escapeCsvCell neutralizes formula prefixes on text while keeping numeric values intact', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(escapeCsvCell('+1+1'), "'+1+1");
  assert.equal(escapeCsvCell('-2+3'), "'-2+3");
  assert.equal(escapeCsvCell('@cmd'), "'@cmd");
  assert.equal(escapeCsvCell(-30), '-30');
  assert.equal(escapeCsvCell('Pharmacy, "A"'), '"Pharmacy, ""A"""');
  assert.equal(escapeCsvCell(null), '');
});

test('sanitizePhoneHref keeps valid dial characters and strips unsafe characters', () => {
  assert.equal(sanitizePhoneHref('+880 1711-000000 (Main)'), '+8801711-000000');
  assert.equal(sanitizePhoneHref('javascript:alert(1)'), '1');
});

test('validateBackupJson enforces categories, medicines, auditLogs, and parent-child referential integrity', () => {
  const category: CategoryRecord = {
    id: 'cat_reg',
    ownerId: 'owner_1',
    name: 'Regular Pharmacy',
    normalizedName: 'regular pharmacy',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const medicine: MedicineRecord = {
    id: 'med_1',
    ownerId: 'owner_1',
    name: 'Napa',
    normalizedName: 'napa',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const tx: TransactionRecord = {
    id: 'tx_1',
    ownerId: 'owner_1',
    pharmacyId: 'ph_a',
    pharmacyName: 'Pharmacy A',
    type: 'received',
    medicineId: 'med_1',
    medicineName: 'Napa',
    quantity: 10,
    unit: 'packets',
    totalAmount: 500,
    originalAmount: 500,
    transactionDate: '2026-12-22',
    notes: '',
    editCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const payment: PaymentRecord = {
    id: 'pay_1',
    ownerId: 'owner_1',
    transactionId: 'tx_1',
    pharmacyId: 'ph_a',
    transactionType: 'received',
    amount: 200,
    paymentDate: '2026-12-22',
    note: '',
    editCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const auditLog: AuditLogRecord = {
    id: 'aud_1',
    ownerId: 'owner_1',
    entityType: 'transaction',
    entityId: 'tx_1',
    transactionId: 'tx_1',
    pharmacyId: 'ph_a',
    action: 'edit',
    reason: 'Corrected quantity',
    adjustmentDelta: null,
    originalValues: { quantity: 8 },
    updatedValues: { quantity: 10 },
    createdAt: nowIso,
  };

  const fullValid = validateBackupJson(
    JSON.stringify({
      version: 1,
      exportedAt: nowIso,
      app: 'MEDI list',
      categories: [category],
      pharmacies: [pharmacyA],
      medicines: [medicine],
      transactions: [tx],
      payments: [payment],
      auditLogs: [auditLog],
    }),
  );
  assert.equal(fullValid.valid, true);
  assert.equal(fullValid.summary?.transactions, 1);
  assert.equal(fullValid.summary?.payments, 1);

  // Corrupt category
  const badCategory = validateBackupJson(
    JSON.stringify({
      version: 1,
      app: 'MEDI list',
      categories: [{ id: 'bad id!', name: 'Test' }],
      pharmacies: [],
      medicines: [],
      transactions: [],
      payments: [],
      auditLogs: [],
    }),
  );
  assert.equal(badCategory.valid, false);
  assert.equal(badCategory.errorKey, 'backup.corruptCategory');

  // Corrupt medicine
  const badMedicine = validateBackupJson(
    JSON.stringify({
      version: 1,
      app: 'MEDI list',
      categories: [],
      pharmacies: [],
      medicines: [{ id: 'med_1', name: '   ' }],
      transactions: [],
      payments: [],
      auditLogs: [],
    }),
  );
  assert.equal(badMedicine.valid, false);
  assert.equal(badMedicine.errorKey, 'backup.corruptMedicine');

  // Corrupt audit log
  const badAudit = validateBackupJson(
    JSON.stringify({
      version: 1,
      app: 'MEDI list',
      categories: [],
      pharmacies: [],
      medicines: [],
      transactions: [],
      payments: [],
      auditLogs: [{ ...auditLog, action: 'delete' }],
    }),
  );
  assert.equal(badAudit.valid, false);
  assert.equal(badAudit.errorKey, 'backup.corruptAuditLog');

  // Orphan transaction referencing missing pharmacy
  const orphanTx = validateBackupJson(
    JSON.stringify({
      version: 1,
      app: 'MEDI list',
      categories: [],
      pharmacies: [pharmacyB],
      medicines: [],
      transactions: [tx],
      payments: [],
      auditLogs: [],
    }),
  );
  assert.equal(orphanTx.valid, false);
  assert.equal(orphanTx.errorKey, 'backup.brokenReference');

  // Orphan payment referencing missing transaction
  const orphanPay = validateBackupJson(
    JSON.stringify({
      version: 1,
      app: 'MEDI list',
      categories: [],
      pharmacies: [pharmacyA],
      medicines: [],
      transactions: [],
      payments: [payment],
      auditLogs: [],
    }),
  );
  assert.equal(orphanPay.valid, false);
  assert.equal(orphanPay.errorKey, 'backup.brokenReference');
});

test('groupTransactionsByDate labels today, yesterday, and earlier dates cleanly', () => {
  const base: TransactionRecord = {
    id: 't1',
    ownerId: 'owner_1',
    pharmacyId: 'ph_a',
    pharmacyName: 'Pharmacy A',
    type: 'given',
    medicineId: 'med_1',
    medicineName: 'Napa',
    quantity: 2,
    unit: 'boxes',
    totalAmount: 200,
    originalAmount: 200,
    transactionDate: '2026-12-22',
    notes: '',
    editCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const enriched = enrichTransactions(
    [
      base,
      { ...base, id: 't2', transactionDate: '2026-12-21' },
      { ...base, id: 't3', transactionDate: '2026-12-15' },
    ],
    [],
    [],
  );
  const groups = groupTransactionsByDate(enriched, '2026-12-22');
  assert.equal(groups.length, 3);
  assert.equal(groups[0].kind, 'today');
  assert.equal(groups[1].kind, 'yesterday');
  assert.equal(groups[2].kind, 'date');
  assert.equal(groups[2].dateKey, '2026-12-15');
});

test('aggregateMedicineFlow separates given and received quantities accurately', () => {
  const txs: TransactionRecord[] = [
    {
      id: 'm1',
      ownerId: 'owner_1',
      pharmacyId: 'ph_a',
      pharmacyName: 'Pharmacy A',
      type: 'given',
      medicineId: 'med_napa',
      medicineName: 'Napa',
      quantity: 3.5,
      unit: 'boxes',
      totalAmount: 350,
      originalAmount: 350,
      transactionDate: '2026-12-22',
      notes: '',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'm2',
      ownerId: 'owner_1',
      pharmacyId: 'ph_a',
      pharmacyName: 'Pharmacy A',
      type: 'received',
      medicineId: 'med_napa',
      medicineName: 'Napa',
      quantity: 2,
      unit: 'boxes',
      totalAmount: 200,
      originalAmount: 200,
      transactionDate: '2026-12-21',
      notes: '',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const flow = aggregateMedicineFlow(enrichTransactions(txs, [], []));
  const stats = flow.get('med_napa');
  assert.ok(stats);
  assert.equal(stats.totalCount, 2);
  assert.equal(stats.givenQty, 3.5);
  assert.equal(stats.receivedQty, 2);
  assert.equal(stats.commonUnit, 'boxes');
});

test('buildPharmacyStatementText and buildWhatsAppShareUrl format Bangla/English statements safely', () => {
  const txs: TransactionRecord[] = [
    {
      id: 's1',
      ownerId: 'owner_1',
      pharmacyId: 'ph_a',
      pharmacyName: 'Pharmacy A',
      type: 'given',
      medicineId: 'med_1',
      medicineName: 'Seclo 20',
      quantity: 4,
      unit: 'boxes',
      totalAmount: 400,
      originalAmount: 400,
      transactionDate: '2026-12-22',
      notes: '',
      editCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const enriched = enrichTransactions(txs, [], []);
  const summary = calculatePharmacySummary(pharmacyA, enriched);
  const bnText = buildPharmacyStatementText({
    summary,
    transactions: enriched,
    currencySymbol: '৳',
    language: 'bn',
    todayDateStr: '2026-12-22',
  });
  assert.ok(bnText.includes('Pharmacy A'));
  assert.ok(bnText.includes('Seclo 20'));
  assert.ok(bnText.includes('পাওনা'));

  const waUrl = buildWhatsAppShareUrl('01711-000001', 'Hello');
  assert.equal(waUrl, 'https://wa.me/8801711000001?text=Hello');
  const waNoPhone = buildWhatsAppShareUrl('', 'Hello');
  assert.equal(waNoPhone, 'https://wa.me/?text=Hello');
});

test('mergeLedgerSnapshots merges unique records non-destructively and picks newer timestamp on collision', () => {
  const olderIso = '2026-12-20T08:00:00.000Z';
  const newerIso = '2026-12-22T15:30:00.000Z';

  const localSnap = {
    ...createEmptyLocalSnapshot(),
    pharmacies: [
      { ...pharmacyA, name: 'Pharmacy A Old', updatedAt: olderIso },
      { ...pharmacyB, id: 'ph_local_only', name: 'Local Corner Pharma', updatedAt: newerIso },
    ],
    medicines: [
      {
        id: 'med_local',
        ownerId: 'local_owner',
        name: 'Napa Extra',
        normalizedName: 'napa extra',
        createdAt: olderIso,
        updatedAt: olderIso,
      },
    ],
  };

  const incomingSnap = {
    ...createEmptyLocalSnapshot(),
    pharmacies: [
      { ...pharmacyA, name: 'Pharmacy A Updated', updatedAt: newerIso },
      { ...pharmacyB, id: 'ph_cloud_only', name: 'Cloud Depot', updatedAt: newerIso },
    ],
    medicines: [
      {
        id: 'med_cloud',
        ownerId: 'owner_1',
        name: 'Seclo 20',
        normalizedName: 'seclo 20',
        createdAt: newerIso,
        updatedAt: newerIso,
      },
    ],
  };

  const result = mergeLedgerSnapshots(localSnap, incomingSnap);
  assert.equal(result.addedCount, 2); // ph_cloud_only + med_cloud
  assert.equal(result.skippedCount, 1); // ph_a collision
  assert.equal(result.merged.pharmacies.length, 3);
  assert.equal(result.merged.medicines.length, 2);
  const mergedA = result.merged.pharmacies.find((p) => p.id === pharmacyA.id);
  assert.equal(mergedA?.name, 'Pharmacy A Updated');
});

test('computeMissingRecordsForTarget returns only records absent from target snapshot', () => {
  const localSnap = {
    ...createEmptyLocalSnapshot(),
    pharmacies: [pharmacyA, pharmacyB],
    transactions: [
      {
        id: 'tx_shared',
        ownerId: 'local_owner',
        pharmacyId: pharmacyA.id,
        pharmacyName: pharmacyA.name,
        type: 'given' as const,
        medicineId: 'med_1',
        medicineName: 'Napa',
        quantity: 2,
        unit: 'boxes',
        totalAmount: 200,
        originalAmount: 200,
        transactionDate: '2026-12-22',
        notes: '',
        editCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'tx_local_new',
        ownerId: 'local_owner',
        pharmacyId: pharmacyB.id,
        pharmacyName: pharmacyB.name,
        type: 'received' as const,
        medicineId: 'med_2',
        medicineName: 'Sergel 20',
        quantity: 1,
        unit: 'boxes',
        totalAmount: 350,
        originalAmount: 350,
        transactionDate: '2026-12-22',
        notes: '',
        editCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
  };

  const cloudSnap = {
    ...createEmptyLocalSnapshot(),
    pharmacies: [pharmacyA],
    transactions: [localSnap.transactions[0]],
  };

  const diff = computeMissingRecordsForTarget(localSnap, cloudSnap);
  assert.equal(diff.missingCount, 2); // pharmacyB + tx_local_new
  assert.deepEqual(
    diff.payload.pharmacies.map((p) => p.id),
    [pharmacyB.id],
  );
  assert.deepEqual(
    diff.payload.transactions.map((tx) => tx.id),
    ['tx_local_new'],
  );
});



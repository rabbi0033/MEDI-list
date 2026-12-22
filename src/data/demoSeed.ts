import type {
  AuditLogRecord,
  CategoryRecord,
  MedicineRecord,
  PaymentRecord,
  PharmacyRecord,
  TransactionRecord,
} from '../types/ledger';

export interface LedgerDataset {
  categories: CategoryRecord[];
  pharmacies: PharmacyRecord[];
  medicines: MedicineRecord[];
  transactions: TransactionRecord[];
  payments: PaymentRecord[];
  auditLogs: AuditLogRecord[];
}

/**
 * Deterministic sample dataset used strictly when the user explicitly opens
 * Sample Preview Mode (?autostart=1 or ?preview=demo). Never mixed with or
 * silently substituted for real Firestore records.
 */
export function createSampleDataset(): LedgerDataset {
  const ownerId = 'sample_owner';
  const baseTs = '2026-12-20T09:00:00.000Z';

  const categories: CategoryRecord[] = [
    {
      id: 'cat_regular',
      ownerId,
      name: 'Regular Pharmacy',
      normalizedName: 'regular pharmacy',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: 'cat_nearby',
      ownerId,
      name: 'Nearby Pharmacy',
      normalizedName: 'nearby pharmacy',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: 'cat_wholesale',
      ownerId,
      name: 'Wholesale',
      normalizedName: 'wholesale',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
  ];

  const pharmacies: PharmacyRecord[] = [
    {
      id: 'ph_al_madina',
      ownerId,
      name: 'Al-Madina Pharmacy',
      normalizedName: 'al-madina pharmacy',
      phone: '01711-234567',
      address: 'Satmasjid Road, Dhanmondi',
      categoryId: 'cat_regular',
      categoryName: 'Regular Pharmacy',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: 'ph_popular_corner',
      ownerId,
      name: 'Popular Medicine Corner',
      normalizedName: 'popular medicine corner',
      phone: '01819-887766',
      address: 'Green Road, Dhaka',
      categoryId: 'cat_nearby',
      categoryName: 'Nearby Pharmacy',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: 'ph_mitford_depot',
      ownerId,
      name: 'Mitford Central Depot',
      normalizedName: 'mitford central depot',
      phone: '01912-445566',
      address: 'Mitford Road, Old Dhaka',
      categoryId: 'cat_wholesale',
      categoryName: 'Wholesale',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
  ];

  const medicines: MedicineRecord[] = [
    {
      id: 'med_napa',
      ownerId,
      name: 'Napa',
      normalizedName: 'napa',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: 'med_seclo_20',
      ownerId,
      name: 'Seclo 20mg',
      normalizedName: 'seclo 20mg',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: 'med_sergel_20',
      ownerId,
      name: 'Sergel 20mg',
      normalizedName: 'sergel 20mg',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: 'med_monas_10',
      ownerId,
      name: 'Monas 10',
      normalizedName: 'monas 10',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
  ];

  const transactions: TransactionRecord[] = [
    // Al-Madina: Received ৳500 (paid ৳300 -> remaining payable ৳200) AND Given ৳350 (unpaid -> receivable ৳350) => Net +৳150
    {
      id: 'tx_sample_1',
      ownerId,
      pharmacyId: 'ph_al_madina',
      pharmacyName: 'Al-Madina Pharmacy',
      type: 'received',
      medicineId: 'med_napa',
      medicineName: 'Napa',
      quantity: 10,
      unit: 'packets',
      totalAmount: 500,
      originalAmount: 500,
      transactionDate: '2026-12-20',
      notes: 'Morning counter stock',
      editCount: 0,
      createdAt: '2026-12-20T09:30:00.000Z',
      updatedAt: '2026-12-20T09:30:00.000Z',
    },
    {
      id: 'tx_sample_2',
      ownerId,
      pharmacyId: 'ph_al_madina',
      pharmacyName: 'Al-Madina Pharmacy',
      type: 'given',
      medicineId: 'med_seclo_20',
      medicineName: 'Seclo 20mg',
      quantity: 5,
      unit: 'boxes',
      totalAmount: 350,
      originalAmount: 350,
      transactionDate: '2026-12-21',
      notes: 'Urgent evening request',
      editCount: 0,
      createdAt: '2026-12-21T16:00:00.000Z',
      updatedAt: '2026-12-21T16:00:00.000Z',
    },
    // Popular Medicine Corner: Mutual adjustment example — Payable ৳100, Receivable ৳70 => Net -৳30, plus an unpriced exchange
    {
      id: 'tx_sample_3',
      ownerId,
      pharmacyId: 'ph_popular_corner',
      pharmacyName: 'Popular Medicine Corner',
      type: 'received',
      medicineId: 'med_monas_10',
      medicineName: 'Monas 10',
      quantity: 2,
      unit: 'strips',
      totalAmount: 100,
      originalAmount: 100,
      transactionDate: '2026-12-21',
      notes: '',
      editCount: 0,
      createdAt: '2026-12-21T11:15:00.000Z',
      updatedAt: '2026-12-21T11:15:00.000Z',
    },
    {
      id: 'tx_sample_4',
      ownerId,
      pharmacyId: 'ph_popular_corner',
      pharmacyName: 'Popular Medicine Corner',
      type: 'given',
      medicineId: 'med_sergel_20',
      medicineName: 'Sergel 20mg',
      quantity: 1,
      unit: 'box',
      totalAmount: 70,
      originalAmount: 70,
      transactionDate: '2026-12-22',
      notes: '',
      editCount: 0,
      createdAt: '2026-12-22T08:15:00.000Z',
      updatedAt: '2026-12-22T08:15:00.000Z',
    },
    {
      id: 'tx_sample_5',
      ownerId,
      pharmacyId: 'ph_popular_corner',
      pharmacyName: 'Popular Medicine Corner',
      type: 'received',
      medicineId: 'med_napa',
      medicineName: 'Napa',
      quantity: 10,
      unit: 'packets',
      totalAmount: null,
      originalAmount: null,
      transactionDate: '2026-12-22',
      notes: 'Invoice pending from supplier',
      editCount: 0,
      createdAt: '2026-12-22T09:05:00.000Z',
      updatedAt: '2026-12-22T09:05:00.000Z',
    },
    // Mitford Central Depot: Received ৳1200 (unpaid) -> Payable ৳1200, with 1 correction audit entry
    {
      id: 'tx_sample_6',
      ownerId,
      pharmacyId: 'ph_mitford_depot',
      pharmacyName: 'Mitford Central Depot',
      type: 'received',
      medicineId: 'med_sergel_20',
      medicineName: 'Sergel 20mg',
      quantity: 12,
      unit: 'boxes',
      totalAmount: 1200,
      originalAmount: 1250,
      transactionDate: '2026-12-19',
      notes: 'Wholesale rate adjusted by ৳50',
      editCount: 1,
      createdAt: '2026-12-19T14:00:00.000Z',
      updatedAt: '2026-12-19T15:10:00.000Z',
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'pay_sample_1',
      ownerId,
      transactionId: 'tx_sample_1',
      pharmacyId: 'ph_al_madina',
      transactionType: 'received',
      amount: 200,
      paymentDate: '2026-12-20',
      note: 'Cash installment 1',
      editCount: 0,
      createdAt: '2026-12-20T18:00:00.000Z',
      updatedAt: '2026-12-20T18:00:00.000Z',
    },
    {
      id: 'pay_sample_2',
      ownerId,
      transactionId: 'tx_sample_1',
      pharmacyId: 'ph_al_madina',
      transactionType: 'received',
      amount: 100,
      paymentDate: '2026-12-21',
      note: 'bKash transfer',
      editCount: 0,
      createdAt: '2026-12-21T19:00:00.000Z',
      updatedAt: '2026-12-21T19:00:00.000Z',
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: 'aud_sample_1',
      ownerId,
      entityType: 'transaction',
      entityId: 'tx_sample_6',
      transactionId: 'tx_sample_6',
      pharmacyId: 'ph_mitford_depot',
      action: 'correction_entry',
      reason: 'Wholesale discount verified against printed memo',
      adjustmentDelta: -50,
      originalValues: { totalAmount: 1250 },
      updatedValues: { totalAmount: 1200 },
      createdAt: '2026-12-19T15:10:00.000Z',
    },
  ];

  return {
    categories,
    pharmacies,
    medicines,
    transactions,
    payments,
    auditLogs,
  };
}

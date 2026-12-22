export type TransactionType = 'received' | 'given';

export type PaymentStatus = 'paid' | 'partial' | 'unpaid' | 'no_amount';

export type AuditAction = 'edit' | 'amount_added' | 'correction_entry' | 'payment_edited';

export type AppLanguage = 'en' | 'bn';

export type AppTheme = 'light' | 'dark' | 'system';

export type CurrencyCode = 'BDT' | 'USD' | 'INR' | 'GBP' | 'EUR';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  labelEn: string;
  labelBn: string;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'BDT', symbol: '৳', labelEn: 'Bangladeshi Taka (৳)', labelBn: 'বাংলাদেশি টাকা (৳)' },
  { code: 'USD', symbol: '$', labelEn: 'US Dollar ($)', labelBn: 'মার্কিন ডলার ($)' },
  { code: 'INR', symbol: '₹', labelEn: 'Indian Rupee (₹)', labelBn: 'ভারতীয় রুপি (₹)' },
  { code: 'GBP', symbol: '£', labelEn: 'British Pound (£)', labelBn: 'ব্রিটিশ পাউন্ড (£)' },
  { code: 'EUR', symbol: '€', labelEn: 'Euro (€)', labelBn: 'ইউরো (€)' },
];

export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  ID_MAX: 128,
  CATEGORY_NAME_MAX: 80,
  PHARMACY_NAME_MAX: 120,
  PHONE_MAX: 40,
  ADDRESS_MAX: 300,
  MEDICINE_NAME_MAX: 140,
  UNIT_MAX: 32,
  NOTES_MAX: 500,
  PAYMENT_NOTE_MAX: 300,
  AUDIT_REASON_MAX: 300,
  MAX_AMOUNT: 999_999_999,
  MAX_QUANTITY: 9_999_999,
} as const;

export const AUTHORIZED_OWNER_EMAIL = 'contact.econode.official@gmail.com';

export interface CategoryRecord {
  id: string;
  ownerId: string;
  name: string;
  normalizedName: string;
  createdAt: string;
  updatedAt: string;
}

export interface PharmacyRecord {
  id: string;
  ownerId: string;
  name: string;
  normalizedName: string;
  phone: string;
  address: string;
  categoryId: string;
  categoryName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicineRecord {
  id: string;
  ownerId: string;
  name: string;
  normalizedName: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  ownerId: string;
  pharmacyId: string;
  pharmacyName: string;
  type: TransactionType;
  medicineId: string;
  medicineName: string;
  quantity: number;
  unit: string;
  totalAmount: number | null;
  originalAmount: number | null;
  transactionDate: string; // YYYY-MM-DD
  notes: string;
  editCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  ownerId: string;
  transactionId: string;
  pharmacyId: string;
  transactionType: TransactionType;
  amount: number;
  paymentDate: string; // YYYY-MM-DD
  note: string;
  editCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  ownerId: string;
  entityType: 'transaction' | 'payment';
  entityId: string;
  transactionId: string;
  pharmacyId: string;
  action: AuditAction;
  reason: string;
  adjustmentDelta: number | null;
  originalValues: Record<string, string | number | null>;
  updatedValues: Record<string, string | number | null>;
  createdAt: string;
}

export interface UserSettingsRecord {
  ownerId: string;
  language: AppLanguage;
  theme: AppTheme;
  currencyCode: CurrencyCode;
  currencySymbol: string;
  pharmacyName: string;
  createdAt: string;
  updatedAt: string;
}

export interface EnrichedTransaction extends TransactionRecord {
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: PaymentStatus;
  payments: PaymentRecord[];
  auditLogs: AuditLogRecord[];
}

export interface PharmacySummary {
  pharmacy: PharmacyRecord;
  totalReceivable: number;
  totalPayable: number;
  netBalance: number; // Receivable - Payable
  transactionCount: number;
  unpricedCount: number;
  lastTransactionDate: string | null;
}

export interface GlobalAccountingSummary {
  totalReceivable: number;
  totalPayable: number;
  netBalance: number;
  pharmacyCount: number;
  activeDuePharmacyCount: number;
  transactionCount: number;
  unpricedTransactionCount: number;
}

export interface TransactionFilters {
  search: string;
  pharmacyId: string;
  type: 'all' | TransactionType;
  paymentStatus: 'all' | PaymentStatus;
  dateFrom: string;
  dateTo: string;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  app: 'MEDI list' | 'MedLedger';
  categories: CategoryRecord[];
  pharmacies: PharmacyRecord[];
  medicines: MedicineRecord[];
  transactions: TransactionRecord[];
  payments: PaymentRecord[];
  auditLogs: AuditLogRecord[];
}

export type NavTab = 'dashboard' | 'pharmacies' | 'medicines' | 'transactions' | 'settings';

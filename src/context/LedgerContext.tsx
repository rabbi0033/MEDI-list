import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  isFirebaseConfigured,
  testFirestoreConnection,
} from '../lib/firebase';
import { isNativeAndroid } from '../lib/androidBridge';
import {
  createCategoryDoc,
  createMedicineDoc,
  createPaymentDoc,
  createPharmacyDoc,
  createTransactionDoc,
  deleteCategoryDoc,
  deleteMedicineDoc,
  deletePharmacyDoc,
  loadUserSettingsDoc,
  restoreBackupToFirestore,
  saveUserSettingsDoc,
  subscribeOwnerLedger,
  updateCategoryDoc,
  updateMedicineDoc,
  updatePaymentWithAudit,
  updatePharmacyDoc,
  updateTransactionWithAudit,
} from '../services/ledgerService';
import { createSampleDataset } from '../data/demoSeed';
import {
  AUTHORIZED_OWNER_EMAIL,
  SUPPORTED_CURRENCIES,
  type AppLanguage,
  type AppTheme,
  type AuditAction,
  type AuditLogRecord,
  type BackupPayload,
  type CategoryRecord,
  type CurrencyCode,
  type EnrichedTransaction,
  type GlobalAccountingSummary,
  type MedicineRecord,
  type PaymentRecord,
  type PharmacyRecord,
  type PharmacySummary,
  type TransactionRecord,
  type TransactionType,
} from '../types/ledger';
import {
  calculateAllPharmacySummaries,
  enrichTransactions,
  roundMoney,
  roundQuantity,
} from '../utils/accounting';
import {
  computeMissingRecordsForTarget,
  loadLastBackupAt,
  loadLocalLedgerSnapshot,
  mergeLedgerSnapshots,
  saveLastBackupAt,
  saveLocalLedgerSnapshot,
} from '../utils/localStore';
import {
  findDuplicateCategory,
  findDuplicateMedicine,
  findDuplicatePharmacy,
  generateStableId,
  normalizeName,
  sanitizeText,
} from '../utils/validation';
import { formatQuantity, getTranslations, type TranslationDict } from '../i18n/translations';

export type SyncStatus = 'local' | 'synced' | 'syncing' | 'offline' | 'sample' | 'error';

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface LedgerContextValue {
  // Auth & Mode
  authReady: boolean;
  user: User | null;
  isAuthorized: boolean;
  isCloudSignedIn: boolean;
  isSampleMode: boolean;
  authLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  enterSampleMode: () => void;
  exitSampleMode: () => void;
  loadSampleDataIntoLocal: () => Promise<void>;

  // Backup Metadata
  lastBackupAt: string | null;
  recordBackupCompleted: () => void;

  // Preferences & i18n
  language: AppLanguage;
  t: TranslationDict;
  theme: AppTheme;
  currencyCode: CurrencyCode;
  currencySymbol: string;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  setTheme: (theme: AppTheme) => Promise<void>;
  setCurrency: (code: CurrencyCode) => Promise<void>;

  // Data & Accounting
  dataLoading: boolean;
  syncStatus: SyncStatus;
  dataError: string | null;
  categories: CategoryRecord[];
  pharmacies: PharmacyRecord[];
  medicines: MedicineRecord[];
  transactions: EnrichedTransaction[];
  rawTransactions: TransactionRecord[];
  payments: PaymentRecord[];
  auditLogs: AuditLogRecord[];
  pharmacySummaries: PharmacySummary[];
  globalSummary: GlobalAccountingSummary;

  // Mutations
  addCategory: (name: string) => Promise<string>;
  renameCategory: (id: string, name: string) => Promise<void>;
  removeCategory: (id: string) => Promise<void>;
  addPharmacy: (input: {
    name: string;
    phone: string;
    address: string;
    categoryId: string;
  }) => Promise<string>;
  editPharmacy: (
    id: string,
    input: {
      name: string;
      phone: string;
      address: string;
      categoryId: string;
    },
  ) => Promise<void>;
  removePharmacy: (id: string) => Promise<void>;
  addMedicine: (name: string) => Promise<string>;
  renameMedicine: (id: string, name: string) => Promise<void>;
  removeMedicine: (id: string) => Promise<void>;
  addTransaction: (input: {
    pharmacyId: string;
    type: TransactionType;
    medicineName: string;
    quantity: number;
    unit: string;
    totalAmount: number | null;
    transactionDate: string;
    notes: string;
    saveNewMedicine?: boolean;
  }) => Promise<string>;
  editTransaction: (
    tx: EnrichedTransaction,
    updates: {
      medicineName: string;
      quantity: number;
      unit: string;
      totalAmount: number | null;
      transactionDate: string;
      notes: string;
    },
    reason: string,
  ) => Promise<void>;
  recordCorrectionEntry: (
    tx: EnrichedTransaction,
    adjustmentDelta: number,
    reason: string,
  ) => Promise<void>;
  addPayment: (input: {
    transaction: EnrichedTransaction;
    amount: number;
    paymentDate: string;
    note: string;
  }) => Promise<string>;
  editPayment: (
    payment: PaymentRecord,
    updates: {
      amount: number;
      paymentDate: string;
      note: string;
    },
    reason: string,
  ) => Promise<void>;
  restoreBackup: (payload: BackupPayload) => Promise<{ addedCount: number; skippedCount: number }>;

  // Toast
  toast: ToastNotice | null;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  clearToast: () => void;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

function readInitialLanguage(): AppLanguage {
  try {
    return localStorage.getItem('medledger_lang') === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

function readInitialTheme(): AppTheme {
  try {
    const val = localStorage.getItem('medledger_theme');
    if (val === 'light' || val === 'dark' || val === 'system') return val;
    return 'system';
  } catch {
    return 'system';
  }
}

function readInitialCurrency(): CurrencyCode {
  try {
    const val = localStorage.getItem('medledger_currency') as CurrencyCode | null;
    if (val && SUPPORTED_CURRENCIES.some((c) => c.code === val)) return val;
    return 'BDT';
  } catch {
    return 'BDT';
  }
}

function checkInitialSampleQuery(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' || params.get('preview') === 'demo';
  } catch {
    return false;
  }
}

function readInitialLedgerState(sampleOnBoot: boolean) {
  if (sampleOnBoot) {
    const sample = createSampleDataset();
    return {
      categories: sample.categories,
      pharmacies: sample.pharmacies,
      medicines: sample.medicines,
      transactions: sample.transactions,
      payments: sample.payments,
      auditLogs: sample.auditLogs,
    };
  }
  return loadLocalLedgerSnapshot();
}

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const nativeAndroid = useMemo(() => isNativeAndroid(), []);
  const initialSample = useMemo(() => checkInitialSampleQuery(), []);
  const initialData = useMemo(() => readInitialLedgerState(initialSample), [initialSample]);

  const [authReady, setAuthReady] = useState<boolean>(nativeAndroid);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSampleMode, setIsSampleMode] = useState<boolean>(initialSample);

  const [language, setLanguageState] = useState<AppLanguage>(readInitialLanguage);
  const [theme, setThemeState] = useState<AppTheme>(readInitialTheme);
  const [currencyCode, setCurrencyCodeState] = useState<CurrencyCode>(readInitialCurrency);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(loadLastBackupAt);
  const settingsExistRef = useRef(false);

  const [categories, setCategories] = useState<CategoryRecord[]>(initialData.categories);
  const [pharmacies, setPharmacies] = useState<PharmacyRecord[]>(initialData.pharmacies);
  const [medicines, setMedicines] = useState<MedicineRecord[]>(initialData.medicines);
  const [rawTransactions, setRawTransactions] = useState<TransactionRecord[]>(initialData.transactions);
  const [payments, setPayments] = useState<PaymentRecord[]>(initialData.payments);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>(initialData.auditLogs);

  const localHydratedRef = useRef<boolean>(!initialSample);
  const cloudStreamsReadyRef = useRef<boolean>(false);
  const mergedCloudUidRef = useRef<string | null>(null);

  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pendingFlags, setPendingFlags] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const t = useMemo(() => getTranslations(language), [language]);
  const currencySymbol = useMemo(
    () => SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode)?.symbol ?? '৳',
    [currencyCode],
  );

  const isAuthorized = useMemo(() => {
    if (!user) return false;
    return (
      Boolean(user.emailVerified) &&
      user.email?.toLowerCase() === AUTHORIZED_OWNER_EMAIL.toLowerCase()
    );
  }, [user]);

  const isCloudSignedIn = !nativeAndroid && !isSampleMode && Boolean(user && isAuthorized);
  const isLocalOnly = isSampleMode || !isCloudSignedIn;

  const showToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: generateStableId('tst'), message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(null);
  }, []);

  const recordBackupCompleted = useCallback(() => {
    const iso = new Date().toISOString();
    saveLastBackupAt(iso);
    setLastBackupAt(iso);
  }, []);

  // Apply theme & language to <html>
  useEffect(() => {
    const applyTheme = () => {
      const prefersDark =
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldBeDark = theme === 'dark' || (theme === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', shouldBeDark);
    };
    applyTheme();
    try {
      localStorage.setItem('medledger_theme', theme);
    } catch {
      // Ignore storage failures
    }
    if (theme === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', applyTheme);
      return () => mq.removeEventListener('change', applyTheme);
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language === 'bn' ? 'bn' : 'en';
    try {
      localStorage.setItem('medledger_lang', language);
    } catch {
      // Ignore storage failures
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem('medledger_currency', currencyCode);
    } catch {
      // Ignore storage failures
    }
  }, [currencyCode]);

  // Network online/offline listeners
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Web-only Firebase Auth subscription (never invokes WebView OAuth redirect on native Android)
  useEffect(() => {
    if (nativeAndroid || !isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    void testFirestoreConnection();
    void getRedirectResult(auth).catch((error) => {
      const code = (error as { code?: string })?.code ?? '';
      if (code && code !== 'auth/no-auth-event') {
        setAuthError(t.auth.authFailed);
      }
    });
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setIsSampleMode(false);
      }
    });
    return unsub;
  }, [nativeAndroid, t.auth.authFailed]);

  // Persist local ledger snapshot automatically on every real local change (and mirror synced cloud snapshots)
  useEffect(() => {
    if (isSampleMode) return;
    if (!isCloudSignedIn && !localHydratedRef.current) return;
    if (isCloudSignedIn && !cloudStreamsReadyRef.current) return;
    saveLocalLedgerSnapshot({
      categories,
      pharmacies,
      medicines,
      transactions: rawTransactions,
      payments,
      auditLogs,
    });
  }, [
    isSampleMode,
    isCloudSignedIn,
    categories,
    pharmacies,
    medicines,
    rawTransactions,
    payments,
    auditLogs,
  ]);

  // Data orchestration: Sample Mode OR Local-First Device Storage OR Web Cloud Sync with Auto-Merge
  useEffect(() => {
    if (isSampleMode) {
      localHydratedRef.current = false;
      cloudStreamsReadyRef.current = false;
      const sample = createSampleDataset();
      setCategories(sample.categories);
      setPharmacies(sample.pharmacies);
      setMedicines(sample.medicines);
      setRawTransactions(sample.transactions);
      setPayments(sample.payments);
      setAuditLogs(sample.auditLogs);
      setDataLoading(false);
      setDataError(null);
      return;
    }

    if (!isCloudSignedIn || !user) {
      cloudStreamsReadyRef.current = false;
      mergedCloudUidRef.current = null;
      const localSnap = loadLocalLedgerSnapshot();
      setCategories(localSnap.categories);
      setPharmacies(localSnap.pharmacies);
      setMedicines(localSnap.medicines);
      setRawTransactions(localSnap.transactions);
      setPayments(localSnap.payments);
      setAuditLogs(localSnap.auditLogs);
      localHydratedRef.current = true;
      setDataLoading(false);
      setDataError(null);
      return;
    }

    // Signed-in authorized Web user -> live Firestore listeners + one-time non-destructive auto-merge of local records
    cloudStreamsReadyRef.current = false;
    setDataError(null);
    const uid = user.uid;

    void loadUserSettingsDoc(uid)
      .then((docSettings) => {
        if (docSettings) {
          settingsExistRef.current = true;
          setLanguageState(docSettings.language);
          setThemeState(docSettings.theme);
          setCurrencyCodeState(docSettings.currencyCode);
        } else {
          settingsExistRef.current = false;
        }
      })
      .catch((err) => {
        console.error('Failed loading user settings:', err);
      });

    const latestCloud = {
      categories: [] as CategoryRecord[],
      pharmacies: [] as PharmacyRecord[],
      medicines: [] as MedicineRecord[],
      transactions: [] as TransactionRecord[],
      payments: [] as PaymentRecord[],
      auditLogs: [] as AuditLogRecord[],
    };
    const seen = new Set<string>();

    const maybeAutoMergeLocalIntoCloud = () => {
      if (seen.size < 6) return;
      cloudStreamsReadyRef.current = true;
      setDataLoading(false);

      if (mergedCloudUidRef.current === uid) return;
      mergedCloudUidRef.current = uid;

      const localSnap = loadLocalLedgerSnapshot();
      const { payload, missingCount } = computeMissingRecordsForTarget(localSnap, latestCloud);
      if (missingCount > 0) {
        const existingCloudIds = {
          categories: new Set(latestCloud.categories.map((c) => c.id)),
          pharmacies: new Set(latestCloud.pharmacies.map((p) => p.id)),
          medicines: new Set(latestCloud.medicines.map((m) => m.id)),
          transactions: new Set(latestCloud.transactions.map((tx) => tx.id)),
          payments: new Set(latestCloud.payments.map((p) => p.id)),
          auditLogs: new Set(latestCloud.auditLogs.map((l) => l.id)),
        };
        void restoreBackupToFirestore(uid, payload, existingCloudIds)
          .then((res) => {
            if (res.addedCount > 0) {
              const msg =
                language === 'bn'
                  ? `লোকাল +${formatQuantity(res.addedCount, 'bn')}টি হিসাব ক্লাউডে অটো সিঙ্ক হয়েছে`
                  : `Auto-synced +${res.addedCount} local records to Cloud`;
              showToast(msg, 'success');
            }
          })
          .catch((err) => {
            console.error('Auto-merge local records into Firestore failed:', err);
          });
      }
    };

    const markLoaded = (name: string, pending: boolean) => {
      seen.add(name);
      setPendingFlags((prev) =>
        prev[name] === pending ? prev : { ...prev, [name]: pending },
      );
      maybeAutoMergeLocalIntoCloud();
    };

    const unsubscribe = subscribeOwnerLedger(uid, {
      onCategories: (items, pending) => {
        const sorted = items.sort((a, b) => a.name.localeCompare(b.name));
        latestCloud.categories = sorted;
        setCategories(sorted);
        markLoaded('categories', pending);
      },
      onPharmacies: (items, pending) => {
        const sorted = items.sort((a, b) => a.name.localeCompare(b.name));
        latestCloud.pharmacies = sorted;
        setPharmacies(sorted);
        markLoaded('pharmacies', pending);
      },
      onMedicines: (items, pending) => {
        const sorted = items.sort((a, b) => a.name.localeCompare(b.name));
        latestCloud.medicines = sorted;
        setMedicines(sorted);
        markLoaded('medicines', pending);
      },
      onTransactions: (items, pending) => {
        latestCloud.transactions = items;
        setRawTransactions(items);
        markLoaded('transactions', pending);
      },
      onPayments: (items, pending) => {
        latestCloud.payments = items;
        setPayments(items);
        markLoaded('payments', pending);
      },
      onAuditLogs: (items, pending) => {
        latestCloud.auditLogs = items;
        setAuditLogs(items);
        markLoaded('auditLogs', pending);
      },
      onError: (err) => {
        setDataError(err.message);
        setDataLoading(false);
      },
    });

    return unsubscribe;
  }, [isSampleMode, isCloudSignedIn, user, language, showToast]);

  const syncStatus: SyncStatus = useMemo(() => {
    if (isSampleMode) return 'sample';
    if (!isCloudSignedIn) return 'local';
    if (dataError) return 'error';
    if (!isOnline) return 'offline';
    if (Object.values(pendingFlags).some(Boolean)) return 'syncing';
    return 'synced';
  }, [isSampleMode, isCloudSignedIn, dataError, isOnline, pendingFlags]);

  // Keep pharmacy category labels dynamically aligned with the active category catalog
  const syncedPharmacies = useMemo(() => {
    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
    return pharmacies.map((ph) => {
      if (!ph.categoryId) return ph;
      const liveCatName = categoryMap.get(ph.categoryId);
      if (liveCatName === undefined) {
        return { ...ph, categoryId: '', categoryName: '' };
      }
      if (liveCatName !== ph.categoryName) {
        return { ...ph, categoryName: liveCatName };
      }
      return ph;
    });
  }, [categories, pharmacies]);

  // Derived Accounting Calculations
  const enrichedTransactions = useMemo(() => {
    const pharmacyNameMap = new Map(syncedPharmacies.map((p) => [p.id, p.name]));
    const syncedNameTxs = rawTransactions.map((tx) => ({
      ...tx,
      pharmacyName: pharmacyNameMap.get(tx.pharmacyId) ?? tx.pharmacyName,
    }));
    return enrichTransactions(syncedNameTxs, payments, auditLogs);
  }, [syncedPharmacies, rawTransactions, payments, auditLogs]);

  const { pharmacySummaries, globalSummary } = useMemo(
    () => calculateAllPharmacySummaries(syncedPharmacies, enrichedTransactions),
    [syncedPharmacies, enrichedTransactions],
  );

  // Auth Actions (Web optional Cloud Sync only)
  const signInWithGoogle = useCallback(async () => {
    if (nativeAndroid) {
      showToast(
        language === 'bn'
          ? 'অ্যান্ড্রয়েড অ্যাপে ১-ট্যাপ ড্রাইভ ব্যাকআপ ব্যবহার করুন।'
          : 'Use 1-tap Backup to Drive right here in Settings.',
        'info',
      );
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setIsSampleMode(false);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          setAuthError(t.auth.authFailed);
        }
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(t.auth.popupClosed);
      } else {
        setAuthError(t.auth.authFailed);
      }
    } finally {
      setAuthLoading(false);
    }
  }, [language, nativeAndroid, showToast, t.auth.authFailed, t.auth.popupClosed]);

  const signOut = useCallback(async () => {
    if (isSampleMode) {
      setIsSampleMode(false);
      return;
    }
    if (user) {
      // Ensure latest snapshot is safely preserved on-device before disconnecting Cloud Sync
      saveLocalLedgerSnapshot({
        categories,
        pharmacies,
        medicines,
        transactions: rawTransactions,
        payments,
        auditLogs,
      });
      await firebaseSignOut(auth);
      showToast(
        language === 'bn'
          ? 'ক্লাউড ডিসকানেক্ট হয়েছে — আপনার হিসাব ফোনেই সেভ আছে'
          : 'Disconnected from Cloud — your ledger stays saved on this device',
        'info',
      );
    }
  }, [
    auditLogs,
    categories,
    isSampleMode,
    language,
    medicines,
    payments,
    pharmacies,
    rawTransactions,
    showToast,
    user,
  ]);

  const enterSampleMode = useCallback(() => {
    setAuthError(null);
    setIsSampleMode(true);
  }, []);

  const exitSampleMode = useCallback(() => {
    setIsSampleMode(false);
  }, []);

  // Preferences persistence
  const persistPreferences = useCallback(
    async (next: { language: AppLanguage; theme: AppTheme; currencyCode: CurrencyCode }) => {
      if (!isCloudSignedIn || !user) return;
      const sym =
        SUPPORTED_CURRENCIES.find((c) => c.code === next.currencyCode)?.symbol ?? '৳';
      await saveUserSettingsDoc(
        user.uid,
        {
          language: next.language,
          theme: next.theme,
          currencyCode: next.currencyCode,
          currencySymbol: sym,
          pharmacyName: '',
        },
        settingsExistRef.current,
      );
      settingsExistRef.current = true;
    },
    [isCloudSignedIn, user],
  );

  const setLanguage = useCallback(
    async (lang: AppLanguage) => {
      setLanguageState(lang);
      await persistPreferences({ language: lang, theme, currencyCode });
    },
    [currencyCode, persistPreferences, theme],
  );

  const setTheme = useCallback(
    async (nextTheme: AppTheme) => {
      setThemeState(nextTheme);
      await persistPreferences({ language, theme: nextTheme, currencyCode });
    },
    [currencyCode, language, persistPreferences],
  );

  const setCurrency = useCallback(
    async (code: CurrencyCode) => {
      setCurrencyCodeState(code);
      await persistPreferences({ language, theme, currencyCode: code });
    },
    [language, persistPreferences, theme],
  );

  const localOwnerId = isSampleMode ? 'sample_owner' : 'local_owner';

  // Category CRUD
  const addCategory = useCallback(
    async (name: string): Promise<string> => {
      const cleanName = sanitizeText(name, 80);
      if (!cleanName) throw new Error(t.validation.categoryNameRequired);
      if (findDuplicateCategory(categories, cleanName)) {
        throw new Error(t.validation.categoryDuplicate);
      }
      if (isLocalOnly) {
        const now = new Date().toISOString();
        const id = generateStableId('cat');
        const nextCat: CategoryRecord = {
          id,
          ownerId: localOwnerId,
          name: cleanName,
          normalizedName: normalizeName(cleanName),
          createdAt: now,
          updatedAt: now,
        };
        setCategories((prev) => [...prev, nextCat].sort((a, b) => a.name.localeCompare(b.name)));
        return id;
      }
      if (!user) throw new Error('Not authenticated');
      return createCategoryDoc(user.uid, cleanName);
    },
    [categories, isLocalOnly, localOwnerId, t.validation.categoryDuplicate, t.validation.categoryNameRequired, user],
  );

  const renameCategory = useCallback(
    async (id: string, name: string): Promise<void> => {
      const cleanName = sanitizeText(name, 80);
      if (!cleanName) throw new Error(t.validation.categoryNameRequired);
      if (findDuplicateCategory(categories, cleanName, id)) {
        throw new Error(t.validation.categoryDuplicate);
      }
      const affectedIds = pharmacies.filter((p) => p.categoryId === id).map((p) => p.id);
      if (isLocalOnly) {
        const now = new Date().toISOString();
        setCategories((prev) =>
          prev
            .map((c) =>
              c.id === id
                ? { ...c, name: cleanName, normalizedName: normalizeName(cleanName), updatedAt: now }
                : c,
            )
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        setPharmacies((prev) =>
          prev.map((p) => (p.categoryId === id ? { ...p, categoryName: cleanName } : p)),
        );
        return;
      }
      await updateCategoryDoc(id, cleanName, affectedIds);
    },
    [categories, isLocalOnly, pharmacies, t.validation.categoryDuplicate, t.validation.categoryNameRequired],
  );

  const removeCategory = useCallback(
    async (id: string): Promise<void> => {
      const affectedIds = pharmacies.filter((p) => p.categoryId === id).map((p) => p.id);
      if (isLocalOnly) {
        setCategories((prev) => prev.filter((c) => c.id !== id));
        setPharmacies((prev) =>
          prev.map((p) =>
            p.categoryId === id ? { ...p, categoryId: '', categoryName: '' } : p,
          ),
        );
        return;
      }
      await deleteCategoryDoc(id, affectedIds);
    },
    [isLocalOnly, pharmacies],
  );

  // Pharmacy CRUD
  const addPharmacy = useCallback(
    async (input: {
      name: string;
      phone: string;
      address: string;
      categoryId: string;
    }): Promise<string> => {
      const cleanName = sanitizeText(input.name, 120);
      if (!cleanName) throw new Error(t.validation.pharmacyNameRequired);
      if (findDuplicatePharmacy(pharmacies, cleanName)) {
        throw new Error(t.validation.pharmacyDuplicate);
      }
      const cat = categories.find((c) => c.id === input.categoryId);
      const payload = {
        name: cleanName,
        phone: sanitizeText(input.phone, 40),
        address: sanitizeText(input.address, 300),
        categoryId: cat?.id ?? '',
        categoryName: cat?.name ?? '',
      };
      if (isLocalOnly) {
        const now = new Date().toISOString();
        const id = generateStableId('ph');
        const nextPh: PharmacyRecord = {
          id,
          ownerId: localOwnerId,
          normalizedName: normalizeName(cleanName),
          ...payload,
          createdAt: now,
          updatedAt: now,
        };
        setPharmacies((prev) => [...prev, nextPh].sort((a, b) => a.name.localeCompare(b.name)));
        return id;
      }
      if (!user) throw new Error('Not authenticated');
      return createPharmacyDoc(user.uid, payload);
    },
    [categories, isLocalOnly, localOwnerId, pharmacies, t.validation.pharmacyDuplicate, t.validation.pharmacyNameRequired, user],
  );

  const editPharmacy = useCallback(
    async (
      id: string,
      input: {
        name: string;
        phone: string;
        address: string;
        categoryId: string;
      },
    ): Promise<void> => {
      const cleanName = sanitizeText(input.name, 120);
      if (!cleanName) throw new Error(t.validation.pharmacyNameRequired);
      if (findDuplicatePharmacy(pharmacies, cleanName, id)) {
        throw new Error(t.validation.pharmacyDuplicate);
      }
      const cat = categories.find((c) => c.id === input.categoryId);
      const payload = {
        name: cleanName,
        phone: sanitizeText(input.phone, 40),
        address: sanitizeText(input.address, 300),
        categoryId: cat?.id ?? '',
        categoryName: cat?.name ?? '',
      };
      if (isLocalOnly) {
        const now = new Date().toISOString();
        setPharmacies((prev) =>
          prev
            .map((p) =>
              p.id === id
                ? { ...p, ...payload, normalizedName: normalizeName(cleanName), updatedAt: now }
                : p,
            )
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        return;
      }
      await updatePharmacyDoc(id, payload);
    },
    [categories, isLocalOnly, pharmacies, t.validation.pharmacyDuplicate, t.validation.pharmacyNameRequired],
  );

  const removePharmacy = useCallback(
    async (id: string): Promise<void> => {
      const hasLinkedTransactions = rawTransactions.some((tx) => tx.pharmacyId === id);
      if (hasLinkedTransactions) {
        throw new Error(t.validation.pharmacyHasTransactions);
      }
      if (isLocalOnly) {
        setPharmacies((prev) => prev.filter((p) => p.id !== id));
        return;
      }
      await deletePharmacyDoc(id);
    },
    [isLocalOnly, rawTransactions, t.validation.pharmacyHasTransactions],
  );

  // Medicine CRUD
  const addMedicine = useCallback(
    async (name: string): Promise<string> => {
      const cleanName = sanitizeText(name, 140);
      if (!cleanName) throw new Error(t.validation.medicineRequired);
      const existing = findDuplicateMedicine(medicines, cleanName);
      if (existing) {
        throw new Error(t.medicines.duplicateError);
      }
      if (isLocalOnly) {
        const now = new Date().toISOString();
        const id = generateStableId('med');
        const nextMed: MedicineRecord = {
          id,
          ownerId: localOwnerId,
          name: cleanName,
          normalizedName: normalizeName(cleanName),
          createdAt: now,
          updatedAt: now,
        };
        setMedicines((prev) => [...prev, nextMed].sort((a, b) => a.name.localeCompare(b.name)));
        return id;
      }
      if (!user) throw new Error('Not authenticated');
      return createMedicineDoc(user.uid, cleanName);
    },
    [isLocalOnly, localOwnerId, medicines, t.medicines.duplicateError, t.validation.medicineRequired, user],
  );

  const renameMedicine = useCallback(
    async (id: string, name: string): Promise<void> => {
      const cleanName = sanitizeText(name, 140);
      if (!cleanName) throw new Error(t.validation.medicineRequired);
      if (findDuplicateMedicine(medicines, cleanName, id)) {
        throw new Error(t.medicines.duplicateError);
      }
      if (isLocalOnly) {
        const now = new Date().toISOString();
        setMedicines((prev) =>
          prev
            .map((m) =>
              m.id === id
                ? { ...m, name: cleanName, normalizedName: normalizeName(cleanName), updatedAt: now }
                : m,
            )
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        return;
      }
      await updateMedicineDoc(id, cleanName);
    },
    [isLocalOnly, medicines, t.medicines.duplicateError, t.validation.medicineRequired],
  );

  const removeMedicine = useCallback(
    async (id: string): Promise<void> => {
      if (isLocalOnly) {
        setMedicines((prev) => prev.filter((m) => m.id !== id));
        return;
      }
      await deleteMedicineDoc(id);
    },
    [isLocalOnly],
  );

  // Transaction Create (with auto-save to shared medicine list if new)
  const addTransaction = useCallback(
    async (input: {
      pharmacyId: string;
      type: TransactionType;
      medicineName: string;
      quantity: number;
      unit: string;
      totalAmount: number | null;
      transactionDate: string;
      notes: string;
      saveNewMedicine?: boolean;
    }): Promise<string> => {
      const pharmacy = pharmacies.find((p) => p.id === input.pharmacyId);
      if (!pharmacy) throw new Error(t.validation.pharmacyRequired);

      const cleanMedName = sanitizeText(input.medicineName, 140);
      const existingMed = findDuplicateMedicine(medicines, cleanMedName);
      let medicineId = existingMed?.id ?? '';
      const resolvedMedName = existingMed?.name ?? cleanMedName;

      if (!existingMed && input.saveNewMedicine !== false) {
        if (isLocalOnly) {
          const now = new Date().toISOString();
          medicineId = generateStableId('med');
          setMedicines((prev) =>
            [
              ...prev,
              {
                id: medicineId,
                ownerId: localOwnerId,
                name: cleanMedName,
                normalizedName: normalizeName(cleanMedName),
                createdAt: now,
                updatedAt: now,
              },
            ].sort((a, b) => a.name.localeCompare(b.name)),
          );
        } else if (user) {
          medicineId = await createMedicineDoc(user.uid, cleanMedName);
        }
      }

      if (isLocalOnly) {
        const now = new Date().toISOString();
        const id = generateStableId('tx');
        const cleanAmt = input.totalAmount === null ? null : roundMoney(input.totalAmount);
        const newTx: TransactionRecord = {
          id,
          ownerId: localOwnerId,
          pharmacyId: pharmacy.id,
          pharmacyName: pharmacy.name,
          type: input.type,
          medicineId,
          medicineName: resolvedMedName,
          quantity: roundQuantity(input.quantity),
          unit: sanitizeText(input.unit, 32),
          totalAmount: cleanAmt,
          originalAmount: cleanAmt,
          transactionDate: input.transactionDate,
          notes: sanitizeText(input.notes, 500),
          editCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        setRawTransactions((prev) => [newTx, ...prev]);
        return id;
      }

      if (!user) throw new Error('Not authenticated');
      return createTransactionDoc(user.uid, {
        pharmacyId: pharmacy.id,
        pharmacyName: pharmacy.name,
        type: input.type,
        medicineId,
        medicineName: resolvedMedName,
        quantity: input.quantity,
        unit: input.unit,
        totalAmount: input.totalAmount,
        transactionDate: input.transactionDate,
        notes: input.notes,
      });
    },
    [isLocalOnly, localOwnerId, medicines, pharmacies, t.validation.pharmacyRequired, user],
  );

  // Audited Transaction Edit / Add Amount
  const editTransaction = useCallback(
    async (
      tx: EnrichedTransaction,
      updates: {
        medicineName: string;
        quantity: number;
        unit: string;
        totalAmount: number | null;
        transactionDate: string;
        notes: string;
      },
      reason: string,
    ): Promise<void> => {
      const nextTotal = updates.totalAmount === null ? null : roundMoney(updates.totalAmount);
      if (nextTotal === null && tx.paidAmount > 0) {
        throw new Error(t.validation.cannotClearPaidAmount);
      }
      if (nextTotal !== null && nextTotal < tx.paidAmount) {
        throw new Error(t.validation.adjustmentBelowPaid);
      }

      const cleanMedName = sanitizeText(updates.medicineName, 140);
      const existingMed = findDuplicateMedicine(medicines, cleanMedName);
      let medicineId = existingMed?.id ?? tx.medicineId;
      if (!existingMed && cleanMedName) {
        if (isLocalOnly) {
          const now = new Date().toISOString();
          medicineId = generateStableId('med');
          setMedicines((prev) =>
            [
              ...prev,
              {
                id: medicineId,
                ownerId: localOwnerId,
                name: cleanMedName,
                normalizedName: normalizeName(cleanMedName),
                createdAt: now,
                updatedAt: now,
              },
            ].sort((a, b) => a.name.localeCompare(b.name)),
          );
        } else if (user) {
          medicineId = await createMedicineDoc(user.uid, cleanMedName);
        }
      }

      const action: AuditAction =
        tx.totalAmount === null && nextTotal !== null ? 'amount_added' : 'edit';
      const delta =
        tx.totalAmount !== null && nextTotal !== null
          ? roundMoney(nextTotal - tx.totalAmount)
          : nextTotal;

      if (isLocalOnly) {
        const now = new Date().toISOString();
        const auditEntry: AuditLogRecord = {
          id: generateStableId('aud'),
          ownerId: localOwnerId,
          entityType: 'transaction',
          entityId: tx.id,
          transactionId: tx.id,
          pharmacyId: tx.pharmacyId,
          action,
          reason: sanitizeText(reason, 300),
          adjustmentDelta: delta,
          originalValues: {
            medicineName: tx.medicineName,
            quantity: tx.quantity,
            unit: tx.unit,
            totalAmount: tx.totalAmount,
            transactionDate: tx.transactionDate,
            notes: tx.notes,
          },
          updatedValues: {
            medicineName: cleanMedName,
            quantity: roundQuantity(updates.quantity),
            unit: sanitizeText(updates.unit, 32),
            totalAmount: nextTotal,
            transactionDate: updates.transactionDate,
            notes: sanitizeText(updates.notes, 500),
          },
          createdAt: now,
        };

        setRawTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id
              ? {
                  ...item,
                  medicineId,
                  medicineName: cleanMedName,
                  quantity: roundQuantity(updates.quantity),
                  unit: sanitizeText(updates.unit, 32),
                  totalAmount: nextTotal,
                  originalAmount: item.originalAmount !== null ? item.originalAmount : nextTotal,
                  transactionDate: updates.transactionDate,
                  notes: sanitizeText(updates.notes, 500),
                  editCount: item.editCount + 1,
                  updatedAt: now,
                }
              : item,
          ),
        );
        setAuditLogs((prev) => [auditEntry, ...prev]);
        return;
      }

      if (!user) throw new Error('Not authenticated');
      await updateTransactionWithAudit(
        user.uid,
        tx,
        {
          medicineId,
          medicineName: cleanMedName,
          quantity: updates.quantity,
          unit: updates.unit,
          totalAmount: nextTotal,
          transactionDate: updates.transactionDate,
          notes: updates.notes,
        },
        {
          action,
          reason,
          adjustmentDelta: delta,
        },
      );
    },
    [isLocalOnly, localOwnerId, medicines, t.validation.adjustmentBelowPaid, t.validation.cannotClearPaidAmount, user],
  );

  // Correction Entry (explicit signed adjustment to monetary amount)
  const recordCorrectionEntry = useCallback(
    async (
      tx: EnrichedTransaction,
      adjustmentDelta: number,
      reason: string,
    ): Promise<void> => {
      const cleanDelta = roundMoney(adjustmentDelta);
      if (!Number.isFinite(cleanDelta) || cleanDelta === 0) {
        throw new Error(t.validation.adjustmentInvalid);
      }
      const base = tx.totalAmount ?? 0;
      const nextTotal = roundMoney(base + cleanDelta);
      if (nextTotal < 0 || nextTotal < tx.paidAmount) {
        throw new Error(t.validation.adjustmentBelowPaid);
      }

      if (isLocalOnly) {
        const now = new Date().toISOString();
        const auditEntry: AuditLogRecord = {
          id: generateStableId('aud'),
          ownerId: localOwnerId,
          entityType: 'transaction',
          entityId: tx.id,
          transactionId: tx.id,
          pharmacyId: tx.pharmacyId,
          action: 'correction_entry',
          reason: sanitizeText(reason, 300),
          adjustmentDelta: roundMoney(adjustmentDelta),
          originalValues: { totalAmount: tx.totalAmount },
          updatedValues: { totalAmount: nextTotal },
          createdAt: now,
        };
        setRawTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id
              ? {
                  ...item,
                  totalAmount: nextTotal,
                  originalAmount: item.originalAmount !== null ? item.originalAmount : nextTotal,
                  editCount: item.editCount + 1,
                  updatedAt: now,
                }
              : item,
          ),
        );
        setAuditLogs((prev) => [auditEntry, ...prev]);
        return;
      }

      if (!user) throw new Error('Not authenticated');
      await updateTransactionWithAudit(
        user.uid,
        tx,
        {
          medicineId: tx.medicineId,
          medicineName: tx.medicineName,
          quantity: tx.quantity,
          unit: tx.unit,
          totalAmount: nextTotal,
          transactionDate: tx.transactionDate,
          notes: tx.notes,
        },
        {
          action: 'correction_entry',
          reason,
          adjustmentDelta: roundMoney(adjustmentDelta),
        },
      );
    },
    [isLocalOnly, localOwnerId, t.validation.adjustmentBelowPaid, t.validation.adjustmentInvalid, user],
  );

  // Record Payment
  const addPayment = useCallback(
    async (input: {
      transaction: EnrichedTransaction;
      amount: number;
      paymentDate: string;
      note: string;
    }): Promise<string> => {
      const cleanAmt = roundMoney(input.amount);
      if (input.transaction.totalAmount === null) {
        throw new Error(t.validation.paymentNoAmount);
      }
      if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
        throw new Error(t.validation.paymentInvalidAmount);
      }
      if (cleanAmt > input.transaction.remainingAmount) {
        throw new Error(t.validation.paymentExceedsRemaining);
      }

      if (isLocalOnly) {
        const now = new Date().toISOString();
        const id = generateStableId('pay');
        const nextPay: PaymentRecord = {
          id,
          ownerId: localOwnerId,
          transactionId: input.transaction.id,
          pharmacyId: input.transaction.pharmacyId,
          transactionType: input.transaction.type,
          amount: cleanAmt,
          paymentDate: input.paymentDate,
          note: sanitizeText(input.note, 300),
          editCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        setPayments((prev) => [nextPay, ...prev]);
        return id;
      }

      if (!user) throw new Error('Not authenticated');
      return createPaymentDoc(user.uid, {
        transactionId: input.transaction.id,
        pharmacyId: input.transaction.pharmacyId,
        transactionType: input.transaction.type,
        amount: cleanAmt,
        paymentDate: input.paymentDate,
        note: input.note,
      });
    },
    [
      isLocalOnly,
      localOwnerId,
      t.validation.paymentExceedsRemaining,
      t.validation.paymentInvalidAmount,
      t.validation.paymentNoAmount,
      user,
    ],
  );

  // Audited Payment Edit
  const editPayment = useCallback(
    async (
      payment: PaymentRecord,
      updates: {
        amount: number;
        paymentDate: string;
        note: string;
      },
      reason: string,
    ): Promise<void> => {
      const cleanAmt = roundMoney(updates.amount);
      if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
        throw new Error(t.validation.paymentInvalidAmount);
      }
      const parentTx = enrichedTransactions.find((tx) => tx.id === payment.transactionId);
      if (parentTx && parentTx.totalAmount !== null) {
        const otherPaid = roundMoney(parentTx.paidAmount - payment.amount);
        if (roundMoney(otherPaid + cleanAmt) > parentTx.totalAmount) {
          throw new Error(t.validation.paymentEditExceeds);
        }
      }

      if (isLocalOnly) {
        const now = new Date().toISOString();
        const auditEntry: AuditLogRecord = {
          id: generateStableId('aud'),
          ownerId: localOwnerId,
          entityType: 'payment',
          entityId: payment.id,
          transactionId: payment.transactionId,
          pharmacyId: payment.pharmacyId,
          action: 'payment_edited',
          reason: sanitizeText(reason, 300),
          adjustmentDelta: roundMoney(cleanAmt - payment.amount),
          originalValues: {
            amount: payment.amount,
            paymentDate: payment.paymentDate,
            note: payment.note,
          },
          updatedValues: {
            amount: cleanAmt,
            paymentDate: updates.paymentDate,
            note: sanitizeText(updates.note, 300),
          },
          createdAt: now,
        };
        setPayments((prev) =>
          prev.map((item) =>
            item.id === payment.id
              ? {
                  ...item,
                  amount: cleanAmt,
                  paymentDate: updates.paymentDate,
                  note: sanitizeText(updates.note, 300),
                  editCount: item.editCount + 1,
                  updatedAt: now,
                }
              : item,
          ),
        );
        setAuditLogs((prev) => [auditEntry, ...prev]);
        return;
      }

      if (!user) throw new Error('Not authenticated');
      await updatePaymentWithAudit(user.uid, payment, updates, reason);
    },
    [
      enrichedTransactions,
      isLocalOnly,
      localOwnerId,
      t.validation.paymentEditExceeds,
      t.validation.paymentInvalidAmount,
      user,
    ],
  );

  // Safe Non-Overwriting Backup Restore & Merge
  const restoreBackup = useCallback(
    async (payload: BackupPayload): Promise<{ addedCount: number; skippedCount: number }> => {
      if (isLocalOnly) {
        const { merged, addedCount, skippedCount } = mergeLedgerSnapshots(
          {
            categories,
            pharmacies,
            medicines,
            transactions: rawTransactions,
            payments,
            auditLogs,
          },
          {
            categories: payload.categories.map((c) => ({ ...c, ownerId: localOwnerId })),
            pharmacies: payload.pharmacies.map((p) => ({ ...p, ownerId: localOwnerId })),
            medicines: payload.medicines.map((m) => ({ ...m, ownerId: localOwnerId })),
            transactions: payload.transactions.map((tx) => ({ ...tx, ownerId: localOwnerId })),
            payments: payload.payments.map((p) => ({ ...p, ownerId: localOwnerId })),
            auditLogs: payload.auditLogs.map((l) => ({ ...l, ownerId: localOwnerId })),
          },
        );
        setCategories(merged.categories);
        setPharmacies(merged.pharmacies);
        setMedicines(merged.medicines);
        setRawTransactions(merged.transactions);
        setPayments(merged.payments);
        setAuditLogs(merged.auditLogs);
        return { addedCount, skippedCount };
      }

      if (!user) throw new Error('Not authenticated');
      const existingIds = {
        categories: new Set(categories.map((c) => c.id)),
        pharmacies: new Set(pharmacies.map((p) => p.id)),
        medicines: new Set(medicines.map((m) => m.id)),
        transactions: new Set(rawTransactions.map((tx) => tx.id)),
        payments: new Set(payments.map((p) => p.id)),
        auditLogs: new Set(auditLogs.map((l) => l.id)),
      };
      return restoreBackupToFirestore(user.uid, payload, existingIds);
    },
    [auditLogs, categories, isLocalOnly, localOwnerId, medicines, payments, pharmacies, rawTransactions, user],
  );

  const loadSampleDataIntoLocal = useCallback(async () => {
    const sample = createSampleDataset();
    const payload: BackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'MEDI list',
      categories: sample.categories,
      pharmacies: sample.pharmacies,
      medicines: sample.medicines,
      transactions: sample.transactions,
      payments: sample.payments,
      auditLogs: sample.auditLogs,
    };
    const res = await restoreBackup(payload);
    showToast(
      language === 'bn'
        ? `নমুনা হিসাব যোগ হয়েছে (+${formatQuantity(res.addedCount, 'bn')})`
        : `Sample ledger loaded (+${res.addedCount} records)`,
      'success',
    );
  }, [language, restoreBackup, showToast]);

  const value: LedgerContextValue = {
    authReady,
    user,
    isAuthorized,
    isCloudSignedIn,
    isSampleMode,
    authLoading,
    authError,
    signInWithGoogle,
    signOut,
    enterSampleMode,
    exitSampleMode,
    loadSampleDataIntoLocal,
    lastBackupAt,
    recordBackupCompleted,
    language,
    t,
    theme,
    currencyCode,
    currencySymbol,
    setLanguage,
    setTheme,
    setCurrency,
    dataLoading,
    syncStatus,
    dataError,
    categories,
    pharmacies: syncedPharmacies,
    medicines,
    transactions: enrichedTransactions,
    rawTransactions,
    payments,
    auditLogs,
    pharmacySummaries,
    globalSummary,
    addCategory,
    renameCategory,
    removeCategory,
    addPharmacy,
    editPharmacy,
    removePharmacy,
    addMedicine,
    renameMedicine,
    removeMedicine,
    addTransaction,
    editTransaction,
    recordCorrectionEntry,
    addPayment,
    editPayment,
    restoreBackup,
    toast,
    showToast,
    clearToast,
  };

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error('useLedger must be used inside LedgerProvider');
  }
  return ctx;
}

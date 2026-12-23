import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { useTwoTapConfirm } from '../hooks/useTwoTapConfirm';
import { formatQuantity, getValidationMessage } from '../i18n/translations';
import type { TransactionType } from '../types/ledger';
import {
  findDuplicateMedicine,
  findDuplicatePharmacy,
  getTodayDateString,
  validateTransactionInput,
} from '../utils/validation';
import { Modal } from './Modal';
import { DatePickerField } from './DatePickerField';

interface AddTransactionModalProps {
  open: boolean;
  onClose: () => void;
  defaultPharmacyId?: string;
}

const QUICK_UNITS = ['packets', 'boxes', 'strips', 'pcs'];

export function AddTransactionModal({
  open,
  onClose,
  defaultPharmacyId,
}: AddTransactionModalProps) {
  const {
    t,
    language,
    currencySymbol,
    categories,
    pharmacies,
    medicines,
    rawTransactions,
    addPharmacy,
    removePharmacy,
    addMedicine,
    removeMedicine,
    addTransaction,
    showToast,
  } = useLedger();

  const [pharmacyId, setPharmacyId] = useState(defaultPharmacyId ?? '');
  const [pharmacyQuery, setPharmacyQuery] = useState('');
  const [showPharmacyList, setShowPharmacyList] = useState(false);
  const [pharmacyDeleteMode, setPharmacyDeleteMode] = useState(false);

  // Inline Quick Add Pharmacy state
  const [quickAddPharmacyOpen, setQuickAddPharmacyOpen] = useState(false);
  const [quickPhName, setQuickPhName] = useState('');
  const [quickPhCategoryId, setQuickPhCategoryId] = useState('');
  const [quickPhPhone, setQuickPhPhone] = useState('');
  const [quickPhSaving, setQuickPhSaving] = useState(false);

  const [type, setType] = useState<TransactionType>('received');
  const [medicineName, setMedicineName] = useState('');
  const [showMedicineSuggestions, setShowMedicineSuggestions] = useState(false);
  const [medicineDeleteMode, setMedicineDeleteMode] = useState(false);

  // Inline Quick Add Medicine state
  const [quickAddMedicineOpen, setQuickAddMedicineOpen] = useState(false);
  const [quickMedName, setQuickMedName] = useState('');
  const [quickMedSaving, setQuickMedSaving] = useState(false);

  const [quantityRaw, setQuantityRaw] = useState('');
  const [unit, setUnit] = useState('packets');
  const [totalAmountRaw, setTotalAmountRaw] = useState('');
  const [transactionDate, setTransactionDate] = useState(getTodayDateString());
  const [notes, setNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const prevOpenRef = useRef(false);
  const pharmacyPickerRef = useRef<HTMLDivElement | null>(null);
  const medicinePickerRef = useRef<HTMLDivElement | null>(null);
  const pharmacyDeleteConfirm = useTwoTapConfirm();
  const medicineDeleteConfirm = useTwoTapConfirm();

  // Close open search dropdowns cleanly when tapping outside their containers
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        showPharmacyList &&
        pharmacyPickerRef.current &&
        !pharmacyPickerRef.current.contains(target)
      ) {
        setShowPharmacyList(false);
        setPharmacyDeleteMode(false);
        pharmacyDeleteConfirm.disarm();
      }
      if (
        showMedicineSuggestions &&
        medicinePickerRef.current &&
        !medicinePickerRef.current.contains(target)
      ) {
        setShowMedicineSuggestions(false);
        setMedicineDeleteMode(false);
        medicineDeleteConfirm.disarm();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [
    open,
    showPharmacyList,
    showMedicineSuggestions,
    pharmacyDeleteConfirm,
    medicineDeleteConfirm,
  ]);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;

    const preselected = defaultPharmacyId
      ? pharmacies.find((p) => p.id === defaultPharmacyId)
      : undefined;
    setPharmacyId(preselected?.id ?? '');
    setPharmacyQuery(preselected?.name ?? '');
    setShowPharmacyList(false);
    setPharmacyDeleteMode(false);
    pharmacyDeleteConfirm.disarm();
    setQuickAddPharmacyOpen(false);
    setQuickPhName('');
    setQuickPhCategoryId('');
    setQuickPhPhone('');

    setType('received');
    setMedicineName('');
    setShowMedicineSuggestions(false);
    setMedicineDeleteMode(false);
    medicineDeleteConfirm.disarm();
    setQuickAddMedicineOpen(false);
    setQuickMedName('');

    setQuantityRaw('');
    setUnit('packets');
    setTotalAmountRaw('');
    setTransactionDate(getTodayDateString());
    setNotes('');
    setError(null);
    setSubmitting(false);
  }, [open, defaultPharmacyId, pharmacies, pharmacyDeleteConfirm, medicineDeleteConfirm]);

  const txCountByPharmacy = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of rawTransactions) {
      counts.set(tx.pharmacyId, (counts.get(tx.pharmacyId) ?? 0) + 1);
    }
    return counts;
  }, [rawTransactions]);

  const matchingPharmacies = useMemo(() => {
    const q = pharmacyQuery.trim().toLowerCase();
    if (!q || pharmacyDeleteMode) return pharmacies;
    return pharmacies.filter(
      (p) =>
        p.normalizedName.includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q),
    );
  }, [pharmacies, pharmacyQuery, pharmacyDeleteMode]);

  const isBrandNewPharmacyQuery = useMemo(() => {
    const trimmed = pharmacyQuery.trim();
    if (!trimmed) return false;
    return !findDuplicatePharmacy(pharmacies, trimmed);
  }, [pharmacies, pharmacyQuery]);

  const matchingMedicines = useMemo(() => {
    const q = medicineName.trim().toLowerCase();
    if (!q || medicineDeleteMode) return medicines;
    return medicines.filter((m) => m.normalizedName.includes(q));
  }, [medicines, medicineName, medicineDeleteMode]);

  const isBrandNewMedicine = useMemo(() => {
    if (!medicineName.trim()) return false;
    return !findDuplicateMedicine(medicines, medicineName);
  }, [medicines, medicineName]);

  const handleOpenQuickAddPharmacy = () => {
    setError(null);
    setPharmacyDeleteMode(false);
    setShowPharmacyList(false);
    setQuickPhName(pharmacyQuery.trim());
    setQuickPhCategoryId('');
    setQuickPhPhone('');
    setQuickAddPharmacyOpen((prev) => !prev);
  };

  const handleSaveQuickPharmacy = async () => {
    if (quickPhSaving) return;
    setError(null);
    setQuickPhSaving(true);
    try {
      const cleanName = quickPhName.trim();
      const newId = await addPharmacy({
        name: cleanName,
        phone: quickPhPhone.trim(),
        address: '',
        categoryId: quickPhCategoryId,
      });
      setPharmacyId(newId);
      setPharmacyQuery(cleanName);
      setQuickAddPharmacyOpen(false);
      setShowPharmacyList(false);
      showToast(t.pharmacies.savePharmacy);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setQuickPhSaving(false);
    }
  };

  const handleDeletePharmacyInline = async (id: string, name: string, isProtected: boolean) => {
    setError(null);
    if (isProtected) {
      showToast(t.validation.pharmacyHasTransactions, 'error');
      return;
    }
    if (!pharmacyDeleteConfirm.tap(id)) return;
    try {
      await removePharmacy(id);
      if (pharmacyId === id) {
        setPharmacyId('');
        setPharmacyQuery('');
      }
      showToast(`${t.pharmacies.deletedPharmacy}: ${name}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const handleQuickAddMedicineClick = async () => {
    setError(null);
    setMedicineDeleteMode(false);

    // If the user already typed a brand-new medicine name in the search field, save & select it in 1 tap
    const typed = medicineName.trim();
    if (typed && !findDuplicateMedicine(medicines, typed)) {
      if (quickMedSaving) return;
      setQuickMedSaving(true);
      try {
        await addMedicine(typed);
        setMedicineName(typed);
        setShowMedicineSuggestions(false);
        setQuickAddMedicineOpen(false);
        showToast(t.medicines.saveMedicine);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setQuickMedSaving(false);
      }
      return;
    }

    // Otherwise toggle compact inline Quick Add Medicine form
    setShowMedicineSuggestions(false);
    setQuickMedName('');
    setQuickAddMedicineOpen((prev) => !prev);
  };

  const handleSaveQuickMedicine = async () => {
    if (quickMedSaving) return;
    setError(null);
    setQuickMedSaving(true);
    try {
      const cleanName = quickMedName.trim();
      await addMedicine(cleanName);
      setMedicineName(cleanName);
      setQuickMedName('');
      setQuickAddMedicineOpen(false);
      setShowMedicineSuggestions(false);
      showToast(t.medicines.saveMedicine);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setQuickMedSaving(false);
    }
  };

  const handleDeleteMedicineInline = async (id: string, name: string) => {
    setError(null);
    if (!medicineDeleteConfirm.tap(id)) return;
    try {
      await removeMedicine(id);
      if (medicineName.trim().toLowerCase() === name.trim().toLowerCase()) {
        setMedicineName('');
      }
      showToast(`${t.medicines.deletedMedicine}: ${name}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const resolvedPharmacyId =
      pharmacyId || findDuplicatePharmacy(pharmacies, pharmacyQuery)?.id || '';

    const validated = validateTransactionInput({
      pharmacyId: resolvedPharmacyId,
      type,
      medicineName,
      quantityRaw,
      unit,
      totalAmountRaw,
      transactionDate,
      notes,
    });

    if (!validated.ok) {
      setError(getValidationMessage(language, validated.errorKey));
      return;
    }

    setSubmitting(true);
    try {
      await addTransaction({
        ...validated.data,
        saveNewMedicine: true,
      });
      showToast(t.transactions.saveTransaction);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t.transactions.addTitle}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#DC2626]/8 border border-[#DC2626]/25 text-xs text-[#DC2626] dark:text-[#FB7185]"
          >
            {error}
          </div>
        )}

        {/* Step 1: Pharmacy & Direction */}
        <div className="space-y-3">
          <p className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF]">
            {t.transactions.step1Title}
          </p>

          {/* Searchable Pharmacy Selector with Inline Add + Grocery Delete Mode */}
          <div ref={pharmacyPickerRef} className="space-y-2 relative">
            <label
              htmlFor="tx-pharmacy-search"
              className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
            >
              {t.transactions.pharmacyLabel}
            </label>

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="tx-pharmacy-search"
                  type="text"
                  autoComplete="off"
                  value={pharmacyQuery}
                  onFocus={() => {
                    setShowPharmacyList(true);
                    setQuickAddPharmacyOpen(false);
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setPharmacyQuery(nextVal);
                    setShowPharmacyList(true);
                    setPharmacyDeleteMode(false);
                    pharmacyDeleteConfirm.disarm();
                    const exactMatch = findDuplicatePharmacy(pharmacies, nextVal);
                    setPharmacyId(exactMatch ? exactMatch.id : '');
                  }}
                  placeholder={t.transactions.pharmacySearchPlaceholder}
                  className="w-full min-h-[44px] pl-9 pr-2.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>

              <button
                type="button"
                onClick={handleOpenQuickAddPharmacy}
                aria-label={`${t.transactions.quickAddBtn} ${t.transactions.pharmacyLabel}`}
                className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer ${
                  quickAddPharmacyOpen
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/25 dark:border-[#2DD4BF]/30'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.transactions.quickAddBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setQuickAddPharmacyOpen(false);
                  setPharmacyDeleteMode((prev) => {
                    const next = !prev;
                    setShowPharmacyList(next);
                    return next;
                  });
                }}
                aria-label={
                  pharmacyDeleteMode
                    ? `${t.transactions.doneBtn} ${t.transactions.pharmacyLabel}`
                    : `${t.transactions.quickDeleteBtn} ${t.transactions.pharmacyLabel}`
                }
                aria-pressed={pharmacyDeleteMode}
                className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer ${
                  pharmacyDeleteMode
                    ? 'bg-[#DC2626] text-white shadow-xs'
                    : 'bg-[#F1F5F9] dark:bg-[#1C222D] text-[#64748B] dark:text-[#94A3B8] border border-[#E2E8F0] dark:border-[#252C38] hover:text-[#DC2626] dark:hover:text-[#FB7185]'
                }`}
              >
                {pharmacyDeleteMode ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{t.transactions.doneBtn}</span>
                  </>
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Inline Quick-Add Pharmacy Card */}
            {quickAddPharmacyOpen && (
              <div className="p-3 rounded-xl border border-[#0F766E]/35 dark:border-[#2DD4BF]/35 bg-[#F0FDFA]/70 dark:bg-[#0D1A1C] space-y-2.5 animate-panel-expand">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                    {t.transactions.quickAddPharmacyTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickAddPharmacyOpen(false)}
                    aria-label={t.common.close}
                    className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  maxLength={120}
                  value={quickPhName}
                  onChange={(e) => setQuickPhName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      if (quickPhName.trim()) void handleSaveQuickPharmacy();
                    }
                  }}
                  placeholder={t.pharmacies.namePlaceholder}
                  aria-label={t.pharmacies.nameLabel}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3442] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={quickPhCategoryId}
                    onChange={(e) => setQuickPhCategoryId(e.target.value)}
                    aria-label={t.pharmacies.categoryLabel}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3442] bg-white dark:bg-[#0B0E11] text-xs text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#0F766E]"
                  >
                    <option value="">{t.pharmacies.selectCategory}</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={40}
                    value={quickPhPhone}
                    onChange={(e) => setQuickPhPhone(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        if (quickPhName.trim()) void handleSaveQuickPharmacy();
                      }
                    }}
                    placeholder={t.pharmacies.phonePlaceholder}
                    aria-label={t.pharmacies.phoneLabel}
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3442] bg-white dark:bg-[#0B0E11] text-xs text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#0F766E]"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickAddPharmacyOpen(false)}
                    className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={quickPhSaving || !quickPhName.trim()}
                    onClick={() => void handleSaveQuickPharmacy()}
                    className="min-h-[36px] px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t.pharmacies.savePharmacy}
                  </button>
                </div>
              </div>
            )}

            {/* Pharmacy List (Zero-Scrollbar, Grocery Delete Mode + Inline Add Match) */}
            {showPharmacyList && !quickAddPharmacyOpen && (
              <div className="z-20 max-h-48 overflow-y-auto no-scrollbar rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0F131A] divide-y divide-[#EEF2F6] dark:divide-[#1E2530] shadow-lg animate-panel-expand">
                {pharmacyDeleteMode && (
                  <div className="px-3 py-2 bg-[#DC2626]/8 dark:bg-[#DC2626]/12 text-[11px] font-medium text-[#DC2626] dark:text-[#FB7185] flex items-center justify-between gap-2">
                    <span>{t.transactions.tapToRemoveHint}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPharmacyDeleteMode(false);
                        setShowPharmacyList(false);
                      }}
                      className="font-bold underline cursor-pointer"
                    >
                      {t.transactions.doneBtn}
                    </button>
                  </div>
                )}

                {matchingPharmacies.length === 0 ? (
                  <div className="p-3 space-y-2 text-center">
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {t.transactions.noPharmacyMatch}
                    </p>
                    {pharmacyQuery.trim() && (
                      <button
                        type="button"
                        onClick={handleOpenQuickAddPharmacy}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t.transactions.addInlineQueryPrefix} &ldquo;{pharmacyQuery.trim()}&rdquo;
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {matchingPharmacies.map((ph) => {
                      const isSelected = ph.id === pharmacyId;
                      const txCount = txCountByPharmacy.get(ph.id) ?? 0;

                      if (pharmacyDeleteMode) {
                        const isProtected = txCount > 0;
                        const isArmed = pharmacyDeleteConfirm.armedId === ph.id;
                        return (
                          <div
                            key={ph.id}
                            className="px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] block truncate">
                                {ph.name}
                              </span>
                              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] block truncate">
                                {isProtected
                                  ? `${formatQuantity(txCount, language)} ${t.pharmacies.transactionsCount} · ${t.pharmacies.deleteProtectedHint}`
                                  : ph.categoryName || t.pharmacies.uncategorized}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeletePharmacyInline(ph.id, ph.name, isProtected)}
                              aria-label={`${t.pharmacies.deletePharmacy} ${ph.name}`}
                              className={`min-w-[44px] min-h-[44px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1 text-xs font-semibold shrink-0 active:scale-95 transition-all cursor-pointer ${
                                isProtected
                                  ? 'bg-[#F1F5F9] dark:bg-[#1C222D] text-[#94A3B8]'
                                  : isArmed
                                    ? 'bg-[#DC2626] text-white shadow-xs'
                                    : 'bg-[#DC2626]/10 dark:bg-[#DC2626]/15 text-[#DC2626] dark:text-[#FB7185] hover:bg-[#DC2626] hover:text-white'
                              }`}
                            >
                              {isProtected ? (
                                <Lock className="w-3.5 h-3.5" />
                              ) : isArmed ? (
                                <span>{t.common.confirmDeleteShort}</span>
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={ph.id}
                          type="button"
                          onClick={() => {
                            setPharmacyId(ph.id);
                            setPharmacyQuery(ph.name);
                            setShowPharmacyList(false);
                          }}
                          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors active:bg-[#F4F7F9] dark:active:bg-[#19202B] text-sm cursor-pointer ${
                            isSelected ? 'bg-[#0F766E]/8 dark:bg-[#2DD4BF]/10' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] block truncate">
                              {ph.name}
                            </span>
                            {ph.categoryName && (
                              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                {ph.categoryName}
                              </span>
                            )}
                          </div>
                          {isSelected && (
                            <Check className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                          )}
                        </button>
                      );
                    })}

                    {!pharmacyDeleteMode && isBrandNewPharmacyQuery && (
                      <button
                        type="button"
                        onClick={handleOpenQuickAddPharmacy}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2 text-left text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] bg-[#F0FDFA]/60 dark:bg-[#0D1A1C] active:opacity-80 cursor-pointer"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {t.transactions.addInlineQueryPrefix} &ldquo;{pharmacyQuery.trim()}&rdquo;
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Compact 2-Column Transaction Direction Picker */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]">
              {t.transactions.typeLabel}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('received')}
                className={`p-3 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                  type === 'received'
                    ? 'border-[#DC2626]/70 bg-gradient-to-br from-[#FEF2F2] via-white to-[#FFF1F2] dark:from-[#260D13] dark:via-[#151820] dark:to-[#1F0E14] ring-1 ring-[#DC2626]/25 shadow-xs'
                    : 'border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0B0E11]'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <ArrowDownLeft
                    className={`w-4 h-4 shrink-0 ${
                      type === 'received'
                        ? 'text-[#DC2626] dark:text-[#FB7185]'
                        : 'text-[#64748B]'
                    }`}
                  />
                  <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                    {t.transactions.received}
                  </span>
                </div>
                <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-snug">
                  {t.transactions.receivedDesc}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setType('given')}
                className={`p-3 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                  type === 'given'
                    ? 'border-[#059669]/70 bg-gradient-to-br from-[#F0FDF4] via-white to-[#ECFDF5] dark:from-[#07261E] dark:via-[#121922] dark:to-[#0A221B] ring-1 ring-[#059669]/25 shadow-xs'
                    : 'border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0B0E11]'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <ArrowUpRight
                    className={`w-4 h-4 shrink-0 ${
                      type === 'given'
                        ? 'text-[#059669] dark:text-[#34D399]'
                        : 'text-[#64748B]'
                    }`}
                  />
                  <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                    {t.transactions.given}
                  </span>
                </div>
                <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-snug">
                  {t.transactions.givenDesc}
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* Step 2: Medicine & Exchange Details */}
        <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-[#252C38]">
          <p className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF]">
            {t.transactions.step2Title}
          </p>

          {/* Searchable Medicine Selector with Inline Add + Grocery Delete Mode */}
          <div ref={medicinePickerRef} className="space-y-2 relative">
            <label
              htmlFor="tx-medicine-input"
              className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
            >
              {t.transactions.medicineLabel}
            </label>

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="tx-medicine-input"
                  type="text"
                  required
                  autoComplete="off"
                  maxLength={140}
                  value={medicineName}
                  onFocus={() => {
                    setShowMedicineSuggestions(true);
                    setQuickAddMedicineOpen(false);
                  }}
                  onChange={(e) => {
                    setMedicineName(e.target.value);
                    setShowMedicineSuggestions(true);
                    setMedicineDeleteMode(false);
                    medicineDeleteConfirm.disarm();
                  }}
                  placeholder={t.transactions.medicinePlaceholder}
                  className="w-full min-h-[44px] pl-9 pr-2.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>

              <button
                type="button"
                disabled={quickMedSaving}
                onClick={() => void handleQuickAddMedicineClick()}
                aria-label={`${t.transactions.quickAddBtn} ${t.transactions.medicineLabel}`}
                className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer ${
                  quickAddMedicineOpen || isBrandNewMedicine
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'bg-[#0F766E]/10 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] border border-[#0F766E]/25 dark:border-[#2DD4BF]/30'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.transactions.quickAddBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setQuickAddMedicineOpen(false);
                  medicineDeleteConfirm.disarm();
                  setMedicineDeleteMode((prev) => {
                    const next = !prev;
                    setShowMedicineSuggestions(next);
                    return next;
                  });
                }}
                aria-label={
                  medicineDeleteMode
                    ? `${t.transactions.doneBtn} ${t.transactions.medicineLabel}`
                    : `${t.transactions.quickDeleteBtn} ${t.transactions.medicineLabel}`
                }
                aria-pressed={medicineDeleteMode}
                className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer ${
                  medicineDeleteMode
                    ? 'bg-[#DC2626] text-white shadow-xs'
                    : 'bg-[#F1F5F9] dark:bg-[#1C222D] text-[#64748B] dark:text-[#94A3B8] border border-[#E2E8F0] dark:border-[#252C38] hover:text-[#DC2626] dark:hover:text-[#FB7185]'
                }`}
              >
                {medicineDeleteMode ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{t.transactions.doneBtn}</span>
                  </>
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Inline Quick-Add Medicine Box */}
            {quickAddMedicineOpen && (
              <div className="p-3 rounded-xl border border-[#0F766E]/35 dark:border-[#2DD4BF]/35 bg-[#F0FDFA]/70 dark:bg-[#0D1A1C] space-y-2 animate-panel-expand">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                    {t.transactions.quickAddMedicineTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickAddMedicineOpen(false)}
                    aria-label={t.common.close}
                    className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={140}
                    value={quickMedName}
                    onChange={(e) => setQuickMedName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        if (quickMedName.trim()) void handleSaveQuickMedicine();
                      }
                    }}
                    placeholder={t.medicines.namePlaceholder}
                    aria-label={t.medicines.nameLabel}
                    className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#2B3442] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                  />
                  <button
                    type="button"
                    disabled={quickMedSaving || !quickMedName.trim()}
                    onClick={() => void handleSaveQuickMedicine()}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    {t.common.save}
                  </button>
                </div>
              </div>
            )}

            {isBrandNewMedicine && !quickAddMedicineOpen && !medicineDeleteMode && (
              <p className="text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                {t.transactions.willSaveNewMedicine}
              </p>
            )}

            {/* Medicine List (Zero-Scrollbar, Grocery Delete Mode + 1-Tap Inline Add) */}
            {showMedicineSuggestions && !quickAddMedicineOpen && (
              <div className="z-20 max-h-44 overflow-y-auto no-scrollbar rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0F131A] divide-y divide-[#EEF2F6] dark:divide-[#1E2530] shadow-lg animate-panel-expand">
                {medicineDeleteMode && (
                  <div className="px-3 py-2 bg-[#DC2626]/8 dark:bg-[#DC2626]/12 text-[11px] font-medium text-[#DC2626] dark:text-[#FB7185] flex items-center justify-between gap-2">
                    <span>{t.transactions.tapToRemoveHint}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMedicineDeleteMode(false);
                        setShowMedicineSuggestions(false);
                      }}
                      className="font-bold underline cursor-pointer"
                    >
                      {t.transactions.doneBtn}
                    </button>
                  </div>
                )}

                {matchingMedicines.length === 0 ? (
                  <div className="p-3 text-center space-y-2">
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {t.medicines.emptyTitle}
                    </p>
                    {isBrandNewMedicine && (
                      <button
                        type="button"
                        onClick={() => void handleQuickAddMedicineClick()}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t.transactions.addInlineQueryPrefix} &ldquo;{medicineName.trim()}&rdquo;
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {matchingMedicines.map((med) => {
                      const isSelected =
                        medicineName.trim().toLowerCase() === med.normalizedName;

                      if (medicineDeleteMode) {
                        const isArmed = medicineDeleteConfirm.armedId === med.id;
                        return (
                          <div
                            key={med.id}
                            className="px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <span className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {med.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMedicineInline(med.id, med.name)}
                              aria-label={`${t.medicines.deleteMedicine} ${med.name}`}
                              className={`min-w-[44px] min-h-[44px] px-2.5 rounded-xl inline-flex items-center justify-center text-xs font-semibold shrink-0 active:scale-95 transition-all cursor-pointer ${
                                isArmed
                                  ? 'bg-[#DC2626] text-white shadow-xs'
                                  : 'bg-[#DC2626]/10 dark:bg-[#DC2626]/15 text-[#DC2626] dark:text-[#FB7185] hover:bg-[#DC2626] hover:text-white'
                              }`}
                            >
                              {isArmed ? (
                                <span>{t.common.confirmDeleteShort}</span>
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={med.id}
                          type="button"
                          onClick={() => {
                            setMedicineName(med.name);
                            setShowMedicineSuggestions(false);
                          }}
                          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-sm text-[#0F172A] dark:text-[#F8FAFC] active:bg-[#F4F7F9] dark:active:bg-[#19202B] cursor-pointer ${
                            isSelected ? 'bg-[#0F766E]/8 dark:bg-[#2DD4BF]/10 font-semibold' : ''
                          }`}
                        >
                          <span className="truncate">{med.name}</span>
                          {isSelected && (
                            <Check className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                          )}
                        </button>
                      );
                    })}

                    {!medicineDeleteMode && isBrandNewMedicine && (
                      <button
                        type="button"
                        onClick={() => void handleQuickAddMedicineClick()}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2 text-left text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] bg-[#F0FDFA]/60 dark:bg-[#0D1A1C] active:opacity-80 cursor-pointer"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {t.transactions.addInlineQueryPrefix} &ldquo;{medicineName.trim()}&rdquo;
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Quantity & Optional Unit with Quick Unit Chips */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="tx-quantity"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  {t.transactions.quantityLabel}
                </label>
                <input
                  id="tx-quantity"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.001"
                  required
                  value={quantityRaw}
                  onChange={(e) => setQuantityRaw(e.target.value)}
                  placeholder={t.transactions.quantityPlaceholder}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0B0E11] text-sm tabular-nums text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tx-unit"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  {t.transactions.unitLabel}
                </label>
                <input
                  id="tx-unit"
                  type="text"
                  maxLength={32}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder={t.transactions.unitPlaceholder}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_UNITS.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    unit === u
                      ? 'bg-[#0F766E]/12 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]'
                      : 'bg-[#F1F5F9] dark:bg-[#0B0E11] text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Total Amount & Date */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label
                htmlFor="tx-total-amount"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] truncate"
              >
                {t.transactions.totalAmountLabel} ({currencySymbol})
              </label>
              <input
                id="tx-total-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={totalAmountRaw}
                onChange={(e) => setTotalAmountRaw(e.target.value)}
                placeholder={t.transactions.totalAmountPlaceholder}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0B0E11] text-sm tabular-nums text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tx-date"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                {t.transactions.dateLabel}
              </label>
              <DatePickerField
                id="tx-date"
                value={transactionDate}
                onChange={setTransactionDate}
                language={language}
                label={t.transactions.dateLabel}
                className="bg-white dark:bg-[#0B0E11] border-[#E2E8F0] dark:border-[#252C38]"
              />
            </div>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {t.transactions.noAmountHint}
          </p>

          {/* Optional Notes */}
          <div className="space-y-1.5">
            <label
              htmlFor="tx-notes"
              className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
            >
              {t.transactions.notesLabel}
            </label>
            <textarea
              id="tx-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.transactions.notesPlaceholder}
              className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#252C38] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E] resize-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#E2E8F0] dark:border-[#252C38]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#252C38] text-sm font-medium text-[#475569] dark:text-[#CBD5E1] active:scale-95 transition-transform cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] disabled:opacity-55 text-white text-sm font-semibold shadow-md shadow-[#0F766E]/25 active:scale-95 transition-all cursor-pointer"
          >
            {submitting ? t.transactions.saving : t.transactions.saveTransaction}
          </button>
        </div>
      </form>
    </Modal>
  );
}

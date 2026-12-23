import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  ChevronRight,
  Edit3,
  FolderKanban,
  MapPin,
  Phone,
  Plus,
  Scale,
  Search,
  Trash2,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { useTwoTapConfirm } from '../hooks/useTwoTapConfirm';
import {
  formatDateDisplay,
  formatMoney,
  formatQuantity,
  getStatusLabel,
  getTypeLabel,
} from '../i18n/translations';
import type { EnrichedTransaction, PharmacyRecord } from '../types/ledger';
import { sanitizePhoneHref } from '../utils/validation';
import { Modal } from './Modal';
import { DatePickerField } from './DatePickerField';

interface PharmaciesViewProps {
  selectedPharmacyId: string | null;
  onSelectPharmacy: (id: string | null) => void;
  onOpenAddTransaction: (pharmacyId?: string) => void;
  onSelectTransaction: (tx: EnrichedTransaction) => void;
  openAddPharmacySignal: number;
  onConsumeAddPharmacySignal?: () => void;
}

export function PharmaciesView({
  selectedPharmacyId,
  onSelectPharmacy,
  onOpenAddTransaction,
  onSelectTransaction,
  openAddPharmacySignal,
  onConsumeAddPharmacySignal,
}: PharmaciesViewProps) {
  const {
    t,
    language,
    currencySymbol,
    categories,
    pharmacySummaries,
    transactions,
    addCategory,
    renameCategory,
    removeCategory,
    addPharmacy,
    editPharmacy,
    removePharmacy,
    showToast,
  } = useLedger();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Pharmacy Add/Edit Modal State
  const [pharmacyModalOpen, setPharmacyModalOpen] = useState(false);
  const [editingPharmacy, setEditingPharmacy] = useState<PharmacyRecord | null>(null);
  const [phName, setPhName] = useState('');
  const [phPhone, setPhPhone] = useState('');
  const [phAddress, setPhAddress] = useState('');
  const [phCategoryId, setPhCategoryId] = useState('');
  const [phError, setPhError] = useState<string | null>(null);
  const [phSubmitting, setPhSubmitting] = useState(false);

  // Category Manager Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatValue, setEditingCatValue] = useState('');
  const [catError, setCatError] = useState<string | null>(null);
  const [catSubmitting, setCatSubmitting] = useState(false);

  // Pharmacy Profile local filters
  const [profileTab, setProfileTab] = useState<'all' | 'received' | 'given'>('all');
  const [profileSearch, setProfileSearch] = useState('');
  const [profileDatesOpen, setProfileDatesOpen] = useState(false);
  const [profileDateFrom, setProfileDateFrom] = useState('');
  const [profileDateTo, setProfileDateTo] = useState('');

  const pharmacyDeleteConfirm = useTwoTapConfirm();
  const categoryDeleteConfirm = useTwoTapConfirm();

  // Reset profile-scoped filters whenever the user switches to a different pharmacy
  React.useEffect(() => {
    setProfileTab('all');
    setProfileSearch('');
    setProfileDatesOpen(false);
    setProfileDateFrom('');
    setProfileDateTo('');
    pharmacyDeleteConfirm.disarm();
  }, [selectedPharmacyId, pharmacyDeleteConfirm]);

  React.useEffect(() => {
    if (openAddPharmacySignal > 0) {
      openCreatePharmacyModal();
      onConsumeAddPharmacySignal?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAddPharmacySignal]);

  const openCreatePharmacyModal = () => {
    setEditingPharmacy(null);
    setPhName('');
    setPhPhone('');
    setPhAddress('');
    setPhCategoryId('');
    setPhError(null);
    setPharmacyModalOpen(true);
  };

  const openEditPharmacyModal = (ph: PharmacyRecord) => {
    setEditingPharmacy(ph);
    setPhName(ph.name);
    setPhPhone(ph.phone);
    setPhAddress(ph.address);
    setPhCategoryId(ph.categoryId);
    setPhError(null);
    setPharmacyModalOpen(true);
  };

  const handleSavePharmacy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phSubmitting) return;
    setPhError(null);
    setPhSubmitting(true);
    try {
      if (editingPharmacy) {
        await editPharmacy(editingPharmacy.id, {
          name: phName,
          phone: phPhone,
          address: phAddress,
          categoryId: phCategoryId,
        });
        showToast(t.pharmacies.updatePharmacy);
      } else {
        await addPharmacy({
          name: phName,
          phone: phPhone,
          address: phAddress,
          categoryId: phCategoryId,
        });
        showToast(t.pharmacies.savePharmacy);
      }
      setPharmacyModalOpen(false);
    } catch (err) {
      setPhError(err instanceof Error ? err.message : String(err));
    } finally {
      setPhSubmitting(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catSubmitting) return;
    setCatError(null);
    setCatSubmitting(true);
    try {
      await addCategory(newCatName);
      setNewCatName('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : String(err));
    } finally {
      setCatSubmitting(false);
    }
  };

  const handleDeletePharmacy = async (ph: PharmacyRecord, hasTransactions: boolean) => {
    if (hasTransactions) {
      showToast(t.validation.pharmacyHasTransactions, 'error');
      return;
    }
    if (!pharmacyDeleteConfirm.tap(ph.id)) return;
    try {
      await removePharmacy(ph.id);
      if (selectedPharmacyId === ph.id) {
        onSelectPharmacy(null);
      }
      showToast(`${t.pharmacies.deletedPharmacy}: ${ph.name}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const handleRenameCategory = async (id: string) => {
    if (catSubmitting) return;
    setCatError(null);
    setCatSubmitting(true);
    try {
      await renameCategory(id, editingCatValue);
      setEditingCatId(null);
      setEditingCatValue('');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : String(err));
    } finally {
      setCatSubmitting(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (catSubmitting) return;
    if (!categoryDeleteConfirm.tap(id)) return;
    setCatError(null);
    setCatSubmitting(true);
    try {
      await removeCategory(id);
      if (categoryFilter === id) setCategoryFilter('all');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : String(err));
    } finally {
      setCatSubmitting(false);
    }
  };

  const filteredSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pharmacySummaries.filter((item) => {
      if (categoryFilter === 'uncategorized' && item.pharmacy.categoryId) {
        return false;
      }
      if (
        categoryFilter !== 'all' &&
        categoryFilter !== 'uncategorized' &&
        item.pharmacy.categoryId !== categoryFilter
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${item.pharmacy.name} ${item.pharmacy.phone} ${item.pharmacy.address} ${item.pharmacy.categoryName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [pharmacySummaries, categoryFilter, search]);

  const activeSummary = useMemo(
    () =>
      selectedPharmacyId
        ? pharmacySummaries.find((s) => s.pharmacy.id === selectedPharmacyId) ?? null
        : null,
    [pharmacySummaries, selectedPharmacyId],
  );

  const hasUncategorized = useMemo(
    () => pharmacySummaries.some((s) => !s.pharmacy.categoryId),
    [pharmacySummaries],
  );

  const profileDatesInverted =
    Boolean(profileDateFrom && profileDateTo) && profileDateFrom > profileDateTo;

  const profileTransactions = useMemo(() => {
    if (!activeSummary) return [];
    const q = profileSearch.trim().toLowerCase();
    const effectiveFrom = profileDatesInverted ? profileDateTo : profileDateFrom;
    const effectiveTo = profileDatesInverted ? profileDateFrom : profileDateTo;
    return transactions.filter((tx) => {
      if (tx.pharmacyId !== activeSummary.pharmacy.id) return false;
      if (profileTab !== 'all' && tx.type !== profileTab) return false;
      if (effectiveFrom && tx.transactionDate < effectiveFrom) return false;
      if (effectiveTo && tx.transactionDate > effectiveTo) return false;
      if (q) {
        const hay = `${tx.medicineName} ${tx.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeSummary,
    profileDateFrom,
    profileDateTo,
    profileDatesInverted,
    profileSearch,
    profileTab,
    transactions,
  ]);

  const renderPharmacyFormModal = () => (
    <Modal
      open={pharmacyModalOpen}
      onClose={() => setPharmacyModalOpen(false)}
      title={editingPharmacy ? t.pharmacies.editPharmacy : t.pharmacies.addPharmacy}
    >
      <form onSubmit={handleSavePharmacy} className="space-y-4">
        {phError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#DC2626]/5 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#FB7185]"
          >
            {phError}
          </div>
        )}
        <div className="space-y-1.5">
          <label
            htmlFor="ph-name-field"
            className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
          >
            {t.pharmacies.nameLabel}
          </label>
          <input
            id="ph-name-field"
            type="text"
            required
            maxLength={120}
            value={phName}
            onChange={(e) => setPhName(e.target.value)}
            placeholder={t.pharmacies.namePlaceholder}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="ph-cat-field"
            className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
          >
            {t.pharmacies.categoryLabel}
          </label>
          <select
            id="ph-cat-field"
            value={phCategoryId}
            onChange={(e) => setPhCategoryId(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          >
            <option value="">{t.pharmacies.selectCategory}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="ph-phone-field"
            className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
          >
            {t.pharmacies.phoneLabel}
          </label>
          <input
            id="ph-phone-field"
            type="tel"
            inputMode="tel"
            maxLength={40}
            value={phPhone}
            onChange={(e) => setPhPhone(e.target.value)}
            placeholder={t.pharmacies.phonePlaceholder}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="ph-addr-field"
            className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
          >
            {t.pharmacies.addressLabel}
          </label>
          <input
            id="ph-addr-field"
            type="text"
            maxLength={300}
            value={phAddress}
            onChange={(e) => setPhAddress(e.target.value)}
            placeholder={t.pharmacies.addressPlaceholder}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setPharmacyModalOpen(false)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-sm font-medium text-[#475569] dark:text-[#CBD5E1] active:scale-95 transition-transform cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={phSubmitting}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold active:scale-95 transition-all cursor-pointer"
          >
            {editingPharmacy ? t.pharmacies.updatePharmacy : t.pharmacies.savePharmacy}
          </button>
        </div>
      </form>
    </Modal>
  );

  // --- PHARMACY PROFILE SUB-VIEW (Phone-Native) ---
  if (activeSummary) {
    const { pharmacy, totalReceivable, totalPayable, netBalance } = activeSummary;
    const netColor =
      netBalance > 0
        ? 'text-[#059669] dark:text-[#34D399]'
        : netBalance < 0
          ? 'text-[#DC2626] dark:text-[#FB7185]'
          : 'text-[#64748B] dark:text-[#94A3B8]';

    const netCardSurface =
      netBalance > 0
        ? 'border-[#059669]/30 dark:border-[#34D399]/30 bg-gradient-to-br from-[#F0FDF4] via-white to-[#ECFDF5] dark:from-[#07261E] dark:via-[#121922] dark:to-[#0A221B]'
        : netBalance < 0
          ? 'border-[#DC2626]/30 dark:border-[#FB7185]/30 bg-gradient-to-br from-[#FEF2F2] via-white to-[#FFF1F2] dark:from-[#260D13] dark:via-[#151820] dark:to-[#1F0E14]'
          : 'border-[#0F766E]/25 dark:border-[#2DD4BF]/25 bg-gradient-to-br from-[#F0FDFA] via-white to-white dark:from-[#0F2426] dark:via-[#151920] dark:to-[#151920]';

    const mutualSentence =
      netBalance > 0
        ? `${t.pharmacies.mutualExplanationReceive} ${formatMoney(netBalance, currencySymbol, language)}.`
        : netBalance < 0
          ? `${t.pharmacies.mutualExplanationOwe} ${formatMoney(Math.abs(netBalance), currencySymbol, language)}.`
          : t.pharmacies.mutualExplanationSettled;

    const hasDateFilter = Boolean(profileDateFrom || profileDateTo);
    const safePhoneHref = sanitizePhoneHref(pharmacy.phone);

    return (
      <div className="space-y-3.5">
        {/* Compact Pharmacy Meta Strip (Header already displays Back Arrow + Name) */}
        <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl p-3.5 flex items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-1">
            <h1 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {pharmacy.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
              <span>{pharmacy.categoryName || t.pharmacies.uncategorized}</span>
              {pharmacy.phone && safePhoneHref && (
                <a
                  href={`tel:${safePhoneHref}`}
                  className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] font-medium"
                >
                  <Phone className="w-3 h-3" />
                  {pharmacy.phone}
                </a>
              )}
              {pharmacy.address && (
                <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{pharmacy.address}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openEditPharmacyModal(pharmacy)}
              aria-label={`${t.pharmacies.editPharmacy} ${pharmacy.name}`}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-[#475569] dark:text-[#CBD5E1] active:scale-95 transition-all cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTransaction(pharmacy.id)}
              className="min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] text-white text-xs font-semibold shadow-sm shadow-[#0F766E]/25 inline-flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.nav.quickAdd}
            </button>
          </div>
        </div>

        {/* Profile 3-Card Financial Summary (2-Up + Net Balance Hero) */}
        <section className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5 animate-stagger-1">
            <div className="bg-gradient-to-br from-[#F0FDF4]/85 via-white to-white dark:from-[#07231B]/80 dark:via-[#151920] dark:to-[#151920] border border-[#059669]/20 dark:border-[#34D399]/20 rounded-2xl p-3.5 space-y-1.5 shadow-[0_3px_12px_rgba(5,150,105,0.06)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.24)]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                  {t.pharmacies.profileReceivable}
                </span>
                <span className="w-6 h-6 rounded-lg bg-[#059669]/12 dark:bg-[#34D399]/18 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399]" />
                </span>
              </div>
              <p className="text-lg font-bold tabular-nums text-[#059669] dark:text-[#34D399] truncate">
                {formatMoney(totalReceivable, currencySymbol, language)}
              </p>
            </div>
            <div className="bg-gradient-to-br from-[#FEF2F2]/85 via-white to-white dark:from-[#240E14]/80 dark:via-[#151920] dark:to-[#151920] border border-[#DC2626]/20 dark:border-[#FB7185]/20 rounded-2xl p-3.5 space-y-1.5 shadow-[0_3px_12px_rgba(220,38,38,0.06)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.24)]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                  {t.pharmacies.profilePayable}
                </span>
                <span className="w-6 h-6 rounded-lg bg-[#DC2626]/12 dark:bg-[#FB7185]/18 flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#FB7185]" />
                </span>
              </div>
              <p className="text-lg font-bold tabular-nums text-[#DC2626] dark:text-[#FB7185] truncate">
                {formatMoney(totalPayable, currencySymbol, language)}
              </p>
            </div>
          </div>

          <div
            className={`border ${netCardSurface} rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-[0_4px_14px_rgba(15,23,42,0.05)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.28)] animate-stagger-2`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t.pharmacies.profileNet}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                {mutualSentence}
              </p>
            </div>
            <p className={`text-xl font-bold tabular-nums shrink-0 ${netColor}`}>
              {formatMoney(netBalance, currencySymbol, language, { signed: true })}
            </p>
          </div>
        </section>

        {/* Tabs + Compact Search & Date Toggle */}
        <section className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)] animate-stagger-3">
          <div className="p-3 border-b border-[#E2E8F0] dark:border-[#232934] space-y-2.5">
            <div
              role="tablist"
              aria-label="Pharmacy transaction direction"
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0B0E11]"
            >
              {(
                [
                  { id: 'all', label: t.pharmacies.tabAll },
                  { id: 'received', label: t.pharmacies.tabReceived },
                  { id: 'given', label: t.pharmacies.tabGiven },
                ] as const
              ).map((tab) => {
                const active = profileTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setProfileTab(tab.id)}
                    className={`min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-all truncate cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#151920] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                        : 'text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={profileSearch}
                  onChange={(e) => setProfileSearch(e.target.value)}
                  placeholder={t.transactions.searchPlaceholder}
                  aria-label={t.transactions.searchPlaceholder}
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>
              <button
                type="button"
                onClick={() => setProfileDatesOpen((v) => !v)}
                aria-expanded={profileDatesOpen}
                aria-label="Date filters"
                className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer ${
                  profileDatesOpen || hasDateFilter
                    ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#2DD4BF] dark:text-[#2DD4BF]'
                    : 'border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-[#64748B]'
                }`}
              >
                <Calendar className="w-4 h-4" />
              </button>
            </div>

            {profileDatesOpen && (
              <div className="space-y-1.5 animate-panel-expand">
                <div className="grid grid-cols-2 gap-2">
                  <DatePickerField
                    value={profileDateFrom}
                    onChange={setProfileDateFrom}
                    language={language}
                    label={t.transactions.filterDateFrom}
                    placeholder={t.transactions.filterDateFrom}
                    clearable
                    compact
                  />
                  <DatePickerField
                    value={profileDateTo}
                    onChange={setProfileDateTo}
                    language={language}
                    label={t.transactions.filterDateTo}
                    placeholder={t.transactions.filterDateTo}
                    clearable
                    compact
                  />
                </div>
                {profileDatesInverted && (
                  <p className="text-[11px] text-[#D97706] dark:text-[#FBBF24]">
                    {t.validation.dateRangeAdjusted}
                  </p>
                )}
              </div>
            )}
          </div>

          {profileTransactions.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.transactions.emptyTitle}
              </p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {t.transactions.emptyDesc}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F6] dark:divide-[#202631]">
              {profileTransactions.map((tx) => {
                const isGiven = tx.type === 'given';
                const statusColor =
                  tx.paymentStatus === 'paid'
                    ? 'text-[#059669] dark:text-[#34D399]'
                    : tx.paymentStatus === 'partial'
                      ? 'text-[#D97706] dark:text-[#FBBF24]'
                      : tx.paymentStatus === 'unpaid'
                        ? 'text-[#DC2626] dark:text-[#FB7185]'
                        : 'text-[#64748B] dark:text-[#94A3B8]';

                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onSelectTransaction(tx)}
                    className="w-full px-3.5 py-3.5 flex items-center justify-between gap-3 text-left active:bg-[#F4F7F9] dark:active:bg-[#1C212B] transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isGiven
                            ? 'bg-[#059669]/10 text-[#059669] dark:text-[#34D399]'
                            : 'bg-[#DC2626]/10 text-[#DC2626] dark:text-[#FB7185]'
                        }`}
                      >
                        {isGiven ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownLeft className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                          {tx.medicineName}{' '}
                          <span className="font-normal text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                            × {formatQuantity(tx.quantity, language)}
                            {tx.unit ? ` ${tx.unit}` : ''}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                          {getTypeLabel(tx.type, language)} ·{' '}
                          {formatDateDisplay(tx.transactionDate, language)}
                          {tx.editCount > 0 ? ` · ${t.transactions.editedBadge}` : ''}
                        </p>
                        {tx.notes && (
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                            {tx.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      <p className="text-[13.5px] font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                        {tx.totalAmount !== null
                          ? formatMoney(tx.totalAmount, currencySymbol, language)
                          : t.transactions.noAmountShort}
                      </p>
                      {tx.totalAmount !== null && tx.remainingAmount > 0 && tx.paidAmount > 0 && (
                        <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                          {t.transactions.colRemaining}:{' '}
                          {formatMoney(tx.remainingAmount, currencySymbol, language)}
                        </p>
                      )}
                      <p className={`text-[10.5px] font-semibold ${statusColor}`}>
                        {getStatusLabel(tx.paymentStatus, language)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {renderPharmacyFormModal()}
      </div>
    );
  }

  // --- PHARMACIES LIST VIEW (Phone-Native) ---
  return (
    <div className="space-y-3.5">
      <h1 className="sr-only">{t.pharmacies.title}</h1>

      {/* Compact Action Strip */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setCatError(null);
            setCatModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 rounded-2xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] active:scale-[0.98] text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] transition-all whitespace-nowrap cursor-pointer"
        >
          <FolderKanban className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
          {t.pharmacies.manageCategories}
        </button>
        <button
          type="button"
          onClick={openCreatePharmacyModal}
          className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] active:scale-[0.98] text-white text-xs font-semibold shadow-sm shadow-[#0F766E]/25 transition-all whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {t.pharmacies.addPharmacy}
        </button>
      </div>

      {/* Search + Horizontal Category Chips */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.pharmacies.searchPlaceholder}
            aria-label={t.pharmacies.searchPlaceholder}
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-2xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] text-[#475569] dark:text-[#CBD5E1]'
            }`}
          >
            {t.pharmacies.allCategories}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              {cat.name}
            </button>
          ))}
          {hasUncategorized && (
            <button
              type="button"
              onClick={() => setCategoryFilter('uncategorized')}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                categoryFilter === 'uncategorized'
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              {t.pharmacies.uncategorized}
            </button>
          )}
        </div>
      </div>

      {/* Single-Column Phone Pharmacy Cards */}
      {filteredSummaries.length === 0 ? (
        <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[#F1F5F9] dark:bg-[#222833] text-[#64748B] mx-auto flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.pharmacies.emptyTitle}
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.pharmacies.emptyDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreatePharmacyModal}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer"
          >
            {t.pharmacies.addPharmacy}
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredSummaries.map((item) => {
            const netClass =
              item.netBalance > 0
                ? 'text-[#059669] dark:text-[#34D399]'
                : item.netBalance < 0
                  ? 'text-[#DC2626] dark:text-[#FB7185]'
                  : 'text-[#64748B] dark:text-[#94A3B8]';
            const statusText =
              item.netBalance > 0
                ? t.pharmacies.owesYou
                : item.netBalance < 0
                  ? t.pharmacies.youOwe
                  : t.pharmacies.settled;

            return (
              <div
                key={item.pharmacy.id}
                className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] hover:border-[#0F766E]/35 dark:hover:border-[#2DD4BF]/35 rounded-2xl p-3.5 space-y-3 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)] transition-all duration-150"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectPharmacy(item.pharmacy.id)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <h2 className="text-[15px] font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {item.pharmacy.name}
                    </h2>
                    <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate tabular-nums">
                      {item.pharmacy.categoryName || t.pharmacies.uncategorized}
                      {' · '}
                      {formatQuantity(item.transactionCount, language)} {t.pharmacies.transactionsCount}
                    </p>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditPharmacyModal(item.pharmacy)}
                      aria-label={`${t.pharmacies.editPharmacy} ${item.pharmacy.name}`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white active:bg-[#F1F5F9] dark:active:bg-[#222833] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleDeletePharmacy(item.pharmacy, item.transactionCount > 0)
                      }
                      aria-label={`${t.pharmacies.deletePharmacy} ${item.pharmacy.name}`}
                      className={`min-w-[44px] min-h-[44px] px-2 flex items-center justify-center rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        item.transactionCount > 0
                          ? 'text-[#CBD5E1] dark:text-[#334155]'
                          : pharmacyDeleteConfirm.armedId === item.pharmacy.id
                            ? 'bg-[#DC2626] text-white shadow-xs'
                            : 'text-[#64748B] hover:text-[#DC2626] dark:text-[#94A3B8] dark:hover:text-[#FB7185] active:bg-[#DC2626]/10'
                      }`}
                    >
                      {pharmacyDeleteConfirm.armedId === item.pharmacy.id ? (
                        <span>{t.common.confirmDeleteShort}</span>
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[#EEF2F6] dark:border-[#202631]">
                  <div>
                    <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                      {t.pharmacies.profileReceivable}
                    </span>
                    <span className="text-[13.5px] font-bold tabular-nums text-[#059669] dark:text-[#34D399]">
                      {formatMoney(item.totalReceivable, currencySymbol, language)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                      {t.pharmacies.profilePayable}
                    </span>
                    <span className="text-[13.5px] font-bold tabular-nums text-[#DC2626] dark:text-[#FB7185]">
                      {formatMoney(item.totalPayable, currencySymbol, language)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPharmacy(item.pharmacy.id)}
                  className="w-full pt-2.5 border-t border-[#EEF2F6] dark:border-[#202631] flex items-center justify-between gap-2 text-left active:opacity-75 cursor-pointer"
                >
                  <div>
                    <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                      {t.pharmacies.profileNet} · {statusText}
                    </span>
                    <span className={`text-[15px] font-bold tabular-nums ${netClass}`}>
                      {formatMoney(item.netBalance, currencySymbol, language, {
                        signed: true,
                      })}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {renderPharmacyFormModal()}

      {/* Custom Categories Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={t.pharmacies.manageCategories}
      >
        <div className="space-y-4">
          {catError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#DC2626]/5 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#FB7185]"
            >
              {catError}
            </div>
          )}

          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              maxLength={80}
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder={t.pharmacies.createCategoryPlaceholder}
              aria-label={t.pharmacies.createCategoryPlaceholder}
              className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
            <button
              type="submit"
              disabled={catSubmitting || !newCatName.trim()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {t.pharmacies.addCategoryBtn}
            </button>
          </form>

          {categories.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center">
              {t.pharmacies.noCategoriesYet}
            </p>
          ) : (
            <div className="divide-y divide-[#EEF2F6] dark:divide-[#202631] border border-[#E2E8F0] dark:border-[#232934] rounded-xl overflow-hidden">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white dark:bg-[#0B0E11]"
                >
                  {editingCatId === cat.id ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <input
                        type="text"
                        maxLength={80}
                        value={editingCatValue}
                        onChange={(e) => setEditingCatValue(e.target.value)}
                        className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1 rounded-lg border border-[#0F766E] bg-white dark:bg-[#151920] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameCategory(cat.id)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                      >
                        {t.common.save}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCatId(null)}
                        className="min-h-[36px] px-2 rounded-lg text-xs text-[#64748B] cursor-pointer"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {cat.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditingCatValue(cat.name);
                            setCatError(null);
                            categoryDeleteConfirm.disarm();
                          }}
                          aria-label={`${t.pharmacies.renameCategory} ${cat.name}`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0F172A] dark:hover:text-white active:bg-[#F1F5F9] dark:active:bg-[#222833] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(cat.id)}
                          aria-label={`${t.pharmacies.deleteCategory} ${cat.name}`}
                          className={`min-w-[44px] min-h-[44px] px-2 flex items-center justify-center rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                            categoryDeleteConfirm.armedId === cat.id
                              ? 'bg-[#DC2626] text-white shadow-xs'
                              : 'text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#FB7185] active:bg-[#DC2626]/5'
                          }`}
                        >
                          {categoryDeleteConfirm.armedId === cat.id ? (
                            <span>{t.common.confirmDeleteShort}</span>
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

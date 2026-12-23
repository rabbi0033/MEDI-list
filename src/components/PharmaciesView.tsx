import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  Building2,
  Calendar,
  Check,
  ChevronRight,
  Copy,
  Edit3,
  FolderKanban,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Scale,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { useTwoTapConfirm } from '../hooks/useTwoTapConfirm';
import {
  formatDateDisplay,
  formatMoney,
  formatQuantity,
  getTypeLabel,
} from '../i18n/translations';
import type { EnrichedTransaction, PharmacyRecord, PharmacySummary } from '../types/ledger';
import { buildPharmacyStatementText, buildWhatsAppShareUrl } from '../utils/ledgerInsights';
import { getTodayDateString, sanitizePhoneHref } from '../utils/validation';
import { Modal } from './Modal';
import { DatePickerField } from './DatePickerField';
import type { QuickActionMode } from './TransactionsView';

interface PharmaciesViewProps {
  selectedPharmacyId: string | null;
  onSelectPharmacy: (id: string | null) => void;
  onOpenAddTransaction: (pharmacyId?: string) => void;
  onSelectTransaction: (tx: EnrichedTransaction, initialPanel?: QuickActionMode) => void;
  openAddPharmacySignal: number;
  onConsumeAddPharmacySignal?: () => void;
}

type BalanceFilter = 'all' | 'owes_you' | 'you_owe' | 'settled';
type SortMode = 'highest_due' | 'alpha';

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
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('highest_due');

  // Statement Share Modal State
  const [sharePharmacyId, setSharePharmacyId] = useState<string | null>(null);
  const [copiedStatement, setCopiedStatement] = useState(false);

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

  const openShareStatement = (pharmacyId: string) => {
    setCopiedStatement(false);
    setSharePharmacyId(pharmacyId);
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

  const balanceCounts = useMemo(() => {
    let owesYou = 0;
    let youOwe = 0;
    let settled = 0;
    for (const s of pharmacySummaries) {
      if (s.netBalance > 0) owesYou += 1;
      else if (s.netBalance < 0) youOwe += 1;
      else settled += 1;
    }
    return { total: pharmacySummaries.length, owesYou, youOwe, settled };
  }, [pharmacySummaries]);

  const filteredSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = pharmacySummaries.filter((item) => {
      if (balanceFilter === 'owes_you' && item.netBalance <= 0) return false;
      if (balanceFilter === 'you_owe' && item.netBalance >= 0) return false;
      if (balanceFilter === 'settled' && item.netBalance !== 0) return false;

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

    return [...list].sort((a, b) => {
      if (sortMode === 'highest_due') {
        const diff = Math.abs(b.netBalance) - Math.abs(a.netBalance);
        if (diff !== 0) return diff;
      }
      return a.pharmacy.name.localeCompare(b.pharmacy.name);
    });
  }, [pharmacySummaries, balanceFilter, categoryFilter, search, sortMode]);

  const activeSummary = useMemo(
    () =>
      selectedPharmacyId
        ? pharmacySummaries.find((s) => s.pharmacy.id === selectedPharmacyId) ?? null
        : null,
    [pharmacySummaries, selectedPharmacyId],
  );

  const shareSummary: PharmacySummary | null = useMemo(
    () =>
      sharePharmacyId
        ? pharmacySummaries.find((s) => s.pharmacy.id === sharePharmacyId) ?? null
        : null,
    [pharmacySummaries, sharePharmacyId],
  );

  const statementText = useMemo(() => {
    if (!shareSummary) return '';
    return buildPharmacyStatementText({
      summary: shareSummary,
      transactions,
      currencySymbol,
      language,
      todayDateStr: getTodayDateString(),
    });
  }, [shareSummary, transactions, currencySymbol, language]);

  const whatsappUrl = useMemo(() => {
    if (!shareSummary || !statementText) return '';
    return buildWhatsAppShareUrl(shareSummary.pharmacy.phone, statementText);
  }, [shareSummary, statementText]);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyStatement = async () => {
    if (!statementText) return;
    try {
      await navigator.clipboard.writeText(statementText);
      setCopiedStatement(true);
      showToast(language === 'bn' ? 'হিসাব কপি হয়েছে' : 'Statement copied');
      window.setTimeout(() => setCopiedStatement(false), 2000);
    } catch {
      showToast(
        language === 'bn' ? 'কপি করা যায়নি, লেখা সিলেক্ট করে কপি করুন' : 'Could not copy automatically',
        'error',
      );
    }
  };

  const handleNativeShare = async () => {
    if (!statementText || !shareSummary || !canNativeShare) return;
    try {
      await navigator.share({
        title: `${shareSummary.pharmacy.name} — MEDI list`,
        text: statementText,
      });
    } catch {
      // User dismissed share sheet; ignore silently
    }
  };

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

  const renderShareModal = () => (
    <Modal
      open={Boolean(shareSummary)}
      onClose={() => setSharePharmacyId(null)}
      title={language === 'bn' ? 'ফার্মেসির হিসাব শেয়ার' : 'Share Pharmacy Statement'}
      subtitle={shareSummary ? shareSummary.pharmacy.name : undefined}
    >
      {shareSummary && (
        <div className="space-y-3.5">
          <div
            data-testid="statement-preview"
            className="p-3.5 rounded-2xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] text-[12px] leading-relaxed text-[#0F172A] dark:text-[#E2E8F0] whitespace-pre-wrap select-all max-h-[260px] overflow-y-auto tabular-nums"
          >
            {statementText}
          </div>

          <div className={`grid ${canNativeShare ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
            <button
              type="button"
              data-testid="copy-statement-btn"
              onClick={() => void handleCopyStatement()}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-[#0F172A] dark:text-[#F8FAFC] text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              {copiedStatement ? (
                <Check className="w-4 h-4 text-[#059669] dark:text-[#34D399]" />
              ) : (
                <Copy className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              )}
              <span>
                {copiedStatement
                  ? language === 'bn'
                    ? 'কপি হয়েছে'
                    : 'Copied'
                  : language === 'bn'
                    ? 'কপি করুন'
                    : 'Copy'}
              </span>
            </button>

            <a
              data-testid="whatsapp-share-link"
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] text-white text-xs font-semibold shadow-sm shadow-[#059669]/25 inline-flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </a>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>{language === 'bn' ? 'শেয়ার' : 'Share'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );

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
        {/* Compact Pharmacy Meta Strip */}
        <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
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

            <button
              type="button"
              onClick={() => openEditPharmacyModal(pharmacy)}
              aria-label={`${t.pharmacies.editPharmacy} ${pharmacy.name}`}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-[#475569] dark:text-[#CBD5E1] active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EEF2F6] dark:border-[#202631]">
            <button
              type="button"
              data-testid="profile-share-statement-btn"
              onClick={() => openShareStatement(pharmacy.id)}
              className="min-h-[38px] px-3 rounded-xl border border-[#0F766E]/25 dark:border-[#2DD4BF]/25 bg-[#F0FDFA] dark:bg-[#0D2224] text-[#0F766E] dark:text-[#2DD4BF] text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {language === 'bn' ? 'হিসাব শেয়ার' : 'Share Statement'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTransaction(pharmacy.id)}
              className="min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] text-white text-xs font-semibold shadow-sm shadow-[#0F766E]/25 inline-flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.nav.quickAdd}</span>
            </button>
          </div>
        </div>

        {/* Profile 3-Card Financial Summary (2-Up + Non-Wrapping Net Balance Hero) */}
        <section className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5 animate-stagger-1">
            <div className="bg-gradient-to-br from-[#F0FDF4]/85 via-white to-white dark:from-[#07231B]/80 dark:via-[#151920] dark:to-[#151920] border border-[#059669]/20 dark:border-[#34D399]/20 rounded-2xl p-3.5 space-y-1.5 shadow-[0_3px_12px_rgba(5,150,105,0.06)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.24)]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                  {t.pharmacies.profileReceivable}
                </span>
                <span className="w-6 h-6 rounded-lg bg-[#059669]/12 dark:bg-[#34D399]/18 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399]" />
                </span>
              </div>
              <p className="text-[18px] font-bold tabular-nums text-[#059669] dark:text-[#34D399] truncate">
                {formatMoney(totalReceivable, currencySymbol, language)}
              </p>
            </div>
            <div className="bg-gradient-to-br from-[#FEF2F2]/85 via-white to-white dark:from-[#240E14]/80 dark:via-[#151920] dark:to-[#151920] border border-[#DC2626]/20 dark:border-[#FB7185]/20 rounded-2xl p-3.5 space-y-1.5 shadow-[0_3px_12px_rgba(220,38,38,0.06)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.24)]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                  {t.pharmacies.profilePayable}
                </span>
                <span className="w-6 h-6 rounded-lg bg-[#DC2626]/12 dark:bg-[#FB7185]/18 flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#FB7185]" />
                </span>
              </div>
              <p className="text-[18px] font-bold tabular-nums text-[#DC2626] dark:text-[#FB7185] truncate">
                {formatMoney(totalPayable, currencySymbol, language)}
              </p>
            </div>
          </div>

          <div
            className={`border ${netCardSurface} rounded-2xl px-4 py-3.5 space-y-1.5 shadow-[0_4px_14px_rgba(15,23,42,0.05)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.28)] animate-stagger-2`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Scale className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap">
                  {t.pharmacies.profileNet}
                </span>
              </div>
              <p className={`text-xl font-bold tabular-nums shrink-0 ${netColor}`}>
                {formatMoney(netBalance, currencySymbol, language, { signed: true })}
              </p>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
              {mutualSentence}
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
                const isUnpriced = tx.totalAmount === null;
                const isPaid = tx.paymentStatus === 'paid';
                const hasDue = !isUnpriced && tx.remainingAmount > 0;
                const primaryAmountText = isUnpriced
                  ? language === 'bn'
                    ? 'দাম বাকি'
                    : 'No price'
                  : isPaid
                    ? formatMoney(tx.totalAmount ?? 0, currencySymbol, language)
                    : `${isGiven ? '+' : '-'}${formatMoney(tx.remainingAmount, currencySymbol, language)}`;

                const primaryColor = isUnpriced
                  ? 'text-[#D97706] dark:text-[#FBBF24]'
                  : isPaid
                    ? 'text-[#059669] dark:text-[#34D399]'
                    : isGiven
                      ? 'text-[#059669] dark:text-[#34D399]'
                      : 'text-[#DC2626] dark:text-[#FB7185]';

                const whoLabel = isUnpriced
                  ? language === 'bn'
                    ? 'দাম যোগ করুন'
                    : 'Add price'
                  : isPaid
                    ? language === 'bn'
                      ? 'পরিশোধিত'
                      : 'Settled'
                    : isGiven
                      ? language === 'bn'
                        ? 'আপনি পাবেন'
                        : 'Owes you'
                      : language === 'bn'
                        ? 'আপনি দেবেন'
                        : 'You owe';

                return (
                  <div
                    key={tx.id}
                    className="px-3.5 py-3 flex items-center justify-between gap-2.5 hover:bg-[#F8FAFC] dark:hover:bg-[#1A202A] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTransaction(tx, 'overview')}
                      className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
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
                      <div className="min-w-0 flex-1">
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
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectTransaction(tx, 'overview')}
                        className="text-right cursor-pointer"
                      >
                        <p className={`text-[13.5px] font-bold tabular-nums ${primaryColor}`}>
                          {primaryAmountText}
                        </p>
                        <p className={`text-[10.5px] font-semibold ${primaryColor}`}>{whoLabel}</p>
                      </button>

                      {(hasDue || isUnpriced) && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectTransaction(tx, isUnpriced ? 'edit_tx' : 'add_payment')
                          }
                          className={`min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-semibold active:scale-95 transition-all whitespace-nowrap cursor-pointer ${
                            isUnpriced
                              ? 'bg-[#D97706]/12 text-[#B45309] dark:text-[#FBBF24]'
                              : isGiven
                                ? 'bg-[#059669]/12 text-[#059669] dark:text-[#34D399]'
                                : 'bg-[#DC2626]/12 text-[#DC2626] dark:text-[#FB7185]'
                          }`}
                        >
                          {isUnpriced
                            ? language === 'bn'
                              ? 'দাম দিন'
                              : 'Price'
                            : isGiven
                              ? language === 'bn'
                                ? 'আদায়'
                                : 'Collect'
                              : language === 'bn'
                                ? 'পরিশোধ'
                                : 'Pay'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {renderPharmacyFormModal()}
        {renderShareModal()}
      </div>
    );
  }

  // --- PHARMACIES LIST VIEW (Phone-Native) ---
  return (
    <div className="space-y-3">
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

      {/* Search + Sort Toggle */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.pharmacies.searchPlaceholder}
            aria-label={t.pharmacies.searchPlaceholder}
            className="w-full min-h-[42px] pl-10 pr-3 py-2 rounded-2xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>
        <button
          type="button"
          data-testid="pharmacy-sort-toggle"
          onClick={() =>
            setSortMode((m) => (m === 'highest_due' ? 'alpha' : 'highest_due'))
          }
          aria-label={language === 'bn' ? 'সাজানোর ধরন বদলান' : 'Toggle sort order'}
          className="min-h-[42px] px-3 rounded-2xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer"
        >
          <ArrowUpDown className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span>
            {sortMode === 'highest_due'
              ? language === 'bn'
                ? 'বাকি বেশি'
                : 'Due'
              : 'A–Z'}
          </span>
        </button>
      </div>

      {/* Balance Status Filter Bar */}
      <div
        role="tablist"
        aria-label={language === 'bn' ? 'বাকি ফিল্টার' : 'Filter by due balance'}
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
      >
        {(
          [
            {
              id: 'all',
              label: language === 'bn' ? 'সব' : 'All',
              count: balanceCounts.total,
            },
            {
              id: 'owes_you',
              label: language === 'bn' ? 'যারা দেবে' : 'Owes You',
              count: balanceCounts.owesYou,
            },
            {
              id: 'you_owe',
              label: language === 'bn' ? 'যাদের দেবেন' : 'You Owe',
              count: balanceCounts.youOwe,
            },
            {
              id: 'settled',
              label: language === 'bn' ? 'ক্লিয়ার' : 'Settled',
              count: balanceCounts.settled,
            },
          ] as const
        ).map((tab) => {
          const active = balanceFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`pharmacy-filter-${tab.id}`}
              onClick={() => setBalanceFilter(tab.id)}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                active
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] text-[#475569] dark:text-[#CBD5E1]'
              }`}
            >
              {tab.label} ({formatQuantity(tab.count, language)})
            </button>
          );
        })}
      </div>

      {/* Category Chips (shown only when categories exist) */}
      {categories.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#0F172A] dark:bg-[#F8FAFC] text-white dark:text-[#0F172A]'
                : 'bg-[#F1F5F9] dark:bg-[#1A202A] text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            {t.pharmacies.allCategories}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-[#0F172A] dark:bg-[#F8FAFC] text-white dark:text-[#0F172A]'
                  : 'bg-[#F1F5F9] dark:bg-[#1A202A] text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              {cat.name}
            </button>
          ))}
          {hasUncategorized && (
            <button
              type="button"
              onClick={() => setCategoryFilter('uncategorized')}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                categoryFilter === 'uncategorized'
                  ? 'bg-[#0F172A] dark:bg-[#F8FAFC] text-white dark:text-[#0F172A]'
                  : 'bg-[#F1F5F9] dark:bg-[#1A202A] text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              {t.pharmacies.uncategorized}
            </button>
          )}
        </div>
      )}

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
          {balanceFilter !== 'all' || categoryFilter !== 'all' || search.trim() ? (
            <button
              type="button"
              onClick={() => {
                setBalanceFilter('all');
                setCategoryFilter('all');
                setSearch('');
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
            >
              {language === 'bn' ? 'সব ফার্মেসি দেখুন' : 'Show all pharmacies'}
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreatePharmacyModal}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer"
            >
              {t.pharmacies.addPharmacy}
            </button>
          )}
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
                ? language === 'bn'
                  ? 'আপনি পাবেন'
                  : t.pharmacies.owesYou
                : item.netBalance < 0
                  ? language === 'bn'
                    ? 'আপনি দেবেন'
                    : t.pharmacies.youOwe
                  : t.pharmacies.settled;
            const safePhoneHref = sanitizePhoneHref(item.pharmacy.phone);

            return (
              <div
                key={item.pharmacy.id}
                className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] hover:border-[#0F766E]/35 dark:hover:border-[#2DD4BF]/35 rounded-2xl p-3.5 space-y-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)] transition-all duration-150"
              >
                <div className="flex items-start justify-between gap-1.5">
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
                      {formatQuantity(item.transactionCount, language)}{' '}
                      {t.pharmacies.transactionsCount}
                    </p>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditPharmacyModal(item.pharmacy)}
                      aria-label={`${t.pharmacies.editPharmacy} ${item.pharmacy.name}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white active:bg-[#F1F5F9] dark:active:bg-[#222833] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleDeletePharmacy(item.pharmacy, item.transactionCount > 0)
                      }
                      aria-label={`${t.pharmacies.deletePharmacy} ${item.pharmacy.name}`}
                      className={`min-w-[36px] min-h-[36px] px-1.5 flex items-center justify-center rounded-xl text-xs font-semibold transition-all cursor-pointer ${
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

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#EEF2F6] dark:border-[#202631]">
                  <div>
                    <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                      {language === 'bn' ? 'পাওনা' : 'You Get'}
                    </span>
                    <span className="text-[13.5px] font-bold tabular-nums text-[#059669] dark:text-[#34D399]">
                      {formatMoney(item.totalReceivable, currencySymbol, language)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                      {language === 'bn' ? 'দেনা' : 'You Owe'}
                    </span>
                    <span className="text-[13.5px] font-bold tabular-nums text-[#DC2626] dark:text-[#FB7185]">
                      {formatMoney(item.totalPayable, currencySymbol, language)}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#EEF2F6] dark:border-[#202631] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectPharmacy(item.pharmacy.id)}
                    className="min-w-0 flex-1 text-left active:opacity-75 cursor-pointer"
                  >
                    <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                      {t.pharmacies.profileNet} ·{' '}
                      <span className={`font-semibold ${netClass}`}>{statusText}</span>
                    </span>
                    <span className={`text-[15px] font-bold tabular-nums ${netClass}`}>
                      {formatMoney(item.netBalance, currencySymbol, language, {
                        signed: true,
                      })}
                    </span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {safePhoneHref && (
                      <a
                        href={`tel:${safePhoneHref}`}
                        aria-label={`${language === 'bn' ? 'কল করুন' : 'Call'} ${item.pharmacy.name}`}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] text-[#0F766E] dark:text-[#2DD4BF] active:scale-95 transition-all"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      data-testid={`share-pharmacy-${item.pharmacy.id}`}
                      onClick={() => openShareStatement(item.pharmacy.id)}
                      aria-label={`${language === 'bn' ? 'হিসাব শেয়ার' : 'Share statement'} ${item.pharmacy.name}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-[#0F766E]/25 dark:border-[#2DD4BF]/25 bg-[#F0FDFA] dark:bg-[#0D2224] text-[#0F766E] dark:text-[#2DD4BF] active:scale-95 transition-all cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectPharmacy(item.pharmacy.id)}
                      aria-label={`${language === 'bn' ? 'বিস্তারিত দেখুন' : 'Open ledger'} ${item.pharmacy.name}`}
                      className="min-w-[32px] min-h-[36px] flex items-center justify-center rounded-xl text-[#94A3B8] active:opacity-70 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {renderPharmacyFormModal()}
      {renderShareModal()}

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

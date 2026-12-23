import React, { useMemo, useState } from 'react';
import { Edit3, Pill, Plus, Search, Trash2 } from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import { useTwoTapConfirm } from '../hooks/useTwoTapConfirm';
import { formatQuantity } from '../i18n/translations';
import type { MedicineRecord } from '../types/ledger';
import { aggregateMedicineFlow } from '../utils/ledgerInsights';
import { Modal } from './Modal';

interface MedicinesViewProps {
  onSelectMedicine: (medicineName: string) => void;
  openAddMedicineSignal?: number;
  onConsumeAddMedicineSignal?: () => void;
}

export function MedicinesView({
  onSelectMedicine,
  openAddMedicineSignal = 0,
  onConsumeAddMedicineSignal,
}: MedicinesViewProps) {
  const {
    t,
    language,
    medicines,
    transactions,
    addMedicine,
    renameMedicine,
    removeMedicine,
    showToast,
  } = useLedger();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MedicineRecord | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const deleteConfirm = useTwoTapConfirm();

  const flowMap = useMemo(() => aggregateMedicineFlow(transactions), [transactions]);

  const filteredMedicines = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return medicines;
    return medicines.filter((m) => m.normalizedName.includes(q));
  }, [medicines, search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setError(null);
    setModalOpen(true);
  };

  React.useEffect(() => {
    if (openAddMedicineSignal > 0) {
      openCreate();
      onConsumeAddMedicineSignal?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAddMedicineSignal]);

  const openEdit = (med: MedicineRecord) => {
    setEditing(med);
    setName(med.name);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      if (editing) {
        await renameMedicine(editing.id, name);
        showToast(t.medicines.updateMedicine);
      } else {
        await addMedicine(name);
        showToast(t.medicines.saveMedicine);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (med: MedicineRecord) => {
    if (!deleteConfirm.tap(med.id)) return;
    try {
      await removeMedicine(med.id);
      showToast(`${t.medicines.deletedMedicine}: ${med.name}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  return (
    <div className="space-y-3.5">
      <h1 className="sr-only">{t.medicines.title}</h1>

      {/* Compact Search + Add Medicine Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.medicines.searchPlaceholder}
            aria-label={t.medicines.searchPlaceholder}
            className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-2xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] active:scale-95 text-white text-xs font-semibold shadow-sm shadow-[#0F766E]/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {t.medicines.addMedicine}
        </button>
      </div>

      {filteredMedicines.length === 0 ? (
        <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[#F1F5F9] dark:bg-[#222833] text-[#64748B] mx-auto flex items-center justify-center">
            <Pill className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.medicines.emptyTitle}
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.medicines.emptyDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer"
          >
            {t.medicines.addMedicine}
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#151920] border border-[#E2E8F0]/90 dark:border-[#252C38] rounded-2xl overflow-hidden divide-y divide-[#EEF2F6] dark:divide-[#202631] shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.22)]">
          {filteredMedicines.map((med) => {
            const flow = flowMap.get(med.id) ?? flowMap.get(med.normalizedName);
            const count = flow?.totalCount ?? 0;
            const isArmed = deleteConfirm.armedId === med.id;
            return (
              <div
                key={med.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[#F8FAFC] dark:hover:bg-[#1A202A] transition-colors duration-150"
              >
                <button
                  type="button"
                  onClick={() => onSelectMedicine(med.name)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left py-1 rounded-xl active:opacity-75 transition-opacity cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0F766E]/16 to-[#0B4F6C]/10 dark:from-[#2DD4BF]/20 dark:to-[#0F766E]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                    <Pill className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {med.name}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums mt-0.5 truncate">
                      <span>
                        {formatQuantity(count, language)} {t.medicines.usageCount}
                      </span>
                      {flow && flow.givenQty > 0 && (
                        <>
                          {' · '}
                          <span className="text-[#059669] dark:text-[#34D399] font-medium">
                            {language === 'bn' ? 'দেওয়া' : 'Given'}{' '}
                            {formatQuantity(flow.givenQty, language)}
                          </span>
                        </>
                      )}
                      {flow && flow.receivedQty > 0 && (
                        <>
                          {' · '}
                          <span className="text-[#DC2626] dark:text-[#FB7185] font-medium">
                            {language === 'bn' ? 'নেওয়া' : 'Recv'}{' '}
                            {formatQuantity(flow.receivedQty, language)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      deleteConfirm.disarm();
                      openEdit(med);
                    }}
                    aria-label={`${t.medicines.editMedicine} ${med.name}`}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white active:bg-[#F1F5F9] dark:active:bg-[#222833] transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(med)}
                    aria-label={`${t.medicines.deleteMedicine} ${med.name}`}
                    className={`min-w-[44px] min-h-[44px] px-2 flex items-center justify-center rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isArmed
                        ? 'bg-[#DC2626] text-white shadow-xs'
                        : 'text-[#64748B] hover:text-[#DC2626] dark:text-[#94A3B8] dark:hover:text-[#FB7185] active:bg-[#DC2626]/10'
                    }`}
                  >
                    {isArmed ? (
                      <span>{t.common.confirmDeleteShort}</span>
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t.medicines.editMedicine : t.medicines.addMedicine}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#DC2626]/5 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#FB7185]"
            >
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <label
              htmlFor="medicine-name-input"
              className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
            >
              {t.medicines.nameLabel}
            </label>
            <input
              id="medicine-name-input"
              type="text"
              required
              maxLength={140}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.medicines.namePlaceholder}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {t.medicines.helperNote}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-sm font-medium text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {editing ? t.medicines.updateMedicine : t.medicines.saveMedicine}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

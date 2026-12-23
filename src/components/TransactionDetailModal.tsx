import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Edit3,
  History,
  Lock,
  Plus,
} from 'lucide-react';
import { useLedger } from '../context/LedgerContext';
import {
  formatDateDisplay,
  formatDateTimeDisplay,
  formatMoney,
  formatQuantity,
  getStatusLabel,
  getTypeLabel,
} from '../i18n/translations';
import type { EnrichedTransaction, PaymentRecord } from '../types/ledger';
import { roundMoney, roundQuantity, validatePaymentAgainstTransaction } from '../utils/accounting';
import { getTodayDateString, isValidDateString } from '../utils/validation';
import { Modal } from './Modal';
import { DatePickerField } from './DatePickerField';

export type DetailInitialPanel = 'overview' | 'add_payment' | 'edit_tx';

interface TransactionDetailModalProps {
  transactionId: string | null;
  initialPanel?: DetailInitialPanel;
  openKey?: number;
  onClose: () => void;
}

type ActiveSubPanel = 'overview' | 'add_payment' | 'edit_payment' | 'edit_tx';

export function TransactionDetailModal({
  transactionId,
  initialPanel = 'overview',
  openKey = 0,
  onClose,
}: TransactionDetailModalProps) {
  const {
    t,
    language,
    currencySymbol,
    transactions,
    addPayment,
    editPayment,
    editTransaction,
    recordCorrectionEntry,
    showToast,
  } = useLedger();

  const tx: EnrichedTransaction | null = transactionId
    ? transactions.find((item) => item.id === transactionId) ?? null
    : null;

  const [panel, setPanel] = useState<ActiveSubPanel>('overview');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add Payment Form
  const [payAmountRaw, setPayAmountRaw] = useState('');
  const [payDate, setPayDate] = useState(getTodayDateString());
  const [payNote, setPayNote] = useState('');

  // Edit Payment Form
  const [editingPayment, setEditingPayment] = useState<PaymentRecord | null>(null);
  const [editPayAmountRaw, setEditPayAmountRaw] = useState('');
  const [editPayDate, setEditPayDate] = useState('');
  const [editPayNote, setEditPayNote] = useState('');
  const [editPayReason, setEditPayReason] = useState('');

  // Edit / Correction Transaction Form
  const [correctionTab, setCorrectionTab] = useState<'edit' | 'adjustment'>('edit');
  const [editMedicineName, setEditMedicineName] = useState('');
  const [editQtyRaw, setEditQtyRaw] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editTotalRaw, setEditTotalRaw] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');

  const [adjDirection, setAdjDirection] = useState<'increase' | 'decrease'>('increase');
  const [adjAmountRaw, setAdjAmountRaw] = useState('');
  const [adjReason, setAdjReason] = useState('');

  useEffect(() => {
    setError(null);
    setSubmitting(false);
    setEditingPayment(null);
    if (!tx) {
      setPanel('overview');
      return;
    }
    if (initialPanel === 'add_payment' && tx.totalAmount !== null && tx.remainingAmount > 0) {
      setPayAmountRaw(String(tx.remainingAmount));
      setPayDate(getTodayDateString());
      setPayNote('');
      setPanel('add_payment');
      return;
    }
    if (initialPanel === 'edit_tx') {
      setCorrectionTab('edit');
      setEditMedicineName(tx.medicineName);
      setEditQtyRaw(String(tx.quantity));
      setEditUnit(tx.unit);
      setEditTotalRaw(tx.totalAmount !== null ? String(tx.totalAmount) : '');
      setEditDate(tx.transactionDate);
      setEditNotes(tx.notes);
      setEditReason('');
      setAdjDirection('increase');
      setAdjAmountRaw('');
      setAdjReason('');
      setPanel('edit_tx');
      return;
    }
    setPanel('overview');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactionId, initialPanel, openKey]);

  if (!tx) return null;

  const isGiven = tx.type === 'given';
  const progressPct =
    tx.totalAmount && tx.totalAmount > 0
      ? Math.min(100, Math.round((tx.paidAmount / tx.totalAmount) * 100))
      : 0;

  const openAddPayment = () => {
    setPayAmountRaw(tx.remainingAmount > 0 ? String(tx.remainingAmount) : '');
    setPayDate(getTodayDateString());
    setPayNote('');
    setError(null);
    setPanel('add_payment');
  };

  const openEditPayment = (payment: PaymentRecord) => {
    setEditingPayment(payment);
    setEditPayAmountRaw(String(payment.amount));
    setEditPayDate(payment.paymentDate);
    setEditPayNote(payment.note);
    setEditPayReason('');
    setError(null);
    setPanel('edit_payment');
  };

  const openEditTransaction = (defaultTab: 'edit' | 'adjustment' = 'edit') => {
    setCorrectionTab(defaultTab);
    setEditMedicineName(tx.medicineName);
    setEditQtyRaw(String(tx.quantity));
    setEditUnit(tx.unit);
    setEditTotalRaw(tx.totalAmount !== null ? String(tx.totalAmount) : '');
    setEditDate(tx.transactionDate);
    setEditNotes(tx.notes);
    setEditReason('');
    setAdjDirection('increase');
    setAdjAmountRaw('');
    setAdjReason('');
    setError(null);
    setPanel('edit_tx');
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    const amountNum = Number(payAmountRaw);
    const check = validatePaymentAgainstTransaction(tx, amountNum);
    if (!check.valid) {
      if (check.reasonKey === 'noAmount') setError(t.validation.paymentNoAmount);
      else if (check.reasonKey === 'exceedsRemaining')
        setError(t.validation.paymentExceedsRemaining);
      else setError(t.validation.paymentInvalidAmount);
      return;
    }
    if (!isValidDateString(payDate)) {
      setError(t.validation.dateInvalid);
      return;
    }
    setSubmitting(true);
    try {
      await addPayment({
        transaction: tx,
        amount: amountNum,
        paymentDate: payDate,
        note: payNote,
      });
      showToast(t.payments.savePayment);
      setPanel('overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEditPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment || submitting) return;
    setError(null);
    const amountNum = Number(editPayAmountRaw);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError(t.validation.paymentInvalidAmount);
      return;
    }
    if (!isValidDateString(editPayDate)) {
      setError(t.validation.dateInvalid);
      return;
    }
    const unchanged =
      roundMoney(amountNum) === roundMoney(editingPayment.amount) &&
      editPayDate === editingPayment.paymentDate &&
      editPayNote.trim() === editingPayment.note.trim();
    if (unchanged) {
      setError(t.validation.noChangesDetected);
      return;
    }
    if (!editPayReason.trim()) {
      setError(t.validation.reasonRequired);
      return;
    }
    setSubmitting(true);
    try {
      await editPayment(
        editingPayment,
        {
          amount: amountNum,
          paymentDate: editPayDate,
          note: editPayNote,
        },
        editPayReason,
      );
      showToast(t.payments.updatePayment);
      setPanel('overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const hasNonAmountChanges =
    editMedicineName.trim() !== tx.medicineName.trim() ||
    (Number.isFinite(Number(editQtyRaw)) &&
      roundQuantity(Number(editQtyRaw)) !== roundQuantity(tx.quantity)) ||
    editUnit.trim() !== tx.unit.trim() ||
    editDate !== tx.transactionDate ||
    editNotes.trim() !== tx.notes.trim();

  const isOnlyAddingFirstAmountPreview =
    tx.totalAmount === null && editTotalRaw.trim() !== '' && !hasNonAmountChanges;

  const handleSaveEditTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const qtyNum = Number(editQtyRaw);
    if (!editMedicineName.trim()) {
      setError(t.validation.medicineRequired);
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError(t.validation.quantityInvalid);
      return;
    }
    let nextTotal: number | null = null;
    if (editTotalRaw.trim() !== '') {
      const amtNum = Number(editTotalRaw);
      if (!Number.isFinite(amtNum) || amtNum < 0) {
        setError(t.validation.amountInvalid);
        return;
      }
      nextTotal = roundMoney(amtNum);
    }
    if (nextTotal === null && tx.paidAmount > 0) {
      setError(t.validation.cannotClearPaidAmount);
      return;
    }
    if (!isValidDateString(editDate)) {
      setError(t.validation.dateInvalid);
      return;
    }

    const amountChanged = nextTotal !== tx.totalAmount;
    const otherFieldsChanged =
      editMedicineName.trim() !== tx.medicineName.trim() ||
      roundQuantity(qtyNum) !== roundQuantity(tx.quantity) ||
      editUnit.trim() !== tx.unit.trim() ||
      editDate !== tx.transactionDate ||
      editNotes.trim() !== tx.notes.trim();

    if (!amountChanged && !otherFieldsChanged) {
      setError(t.validation.noChangesDetected);
      return;
    }

    const isOnlyAddingFirstAmount =
      tx.totalAmount === null && nextTotal !== null && !otherFieldsChanged;
    if (!isOnlyAddingFirstAmount && !editReason.trim()) {
      setError(t.validation.reasonRequired);
      return;
    }

    setSubmitting(true);
    try {
      await editTransaction(
        tx,
        {
          medicineName: editMedicineName,
          quantity: qtyNum,
          unit: editUnit,
          totalAmount: nextTotal,
          transactionDate: editDate,
          notes: editNotes,
        },
        editReason.trim() || t.correction.actionAmountAdded,
      );
      showToast(t.correction.saveChanges);
      setPanel('overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    const rawNum = Number(adjAmountRaw);
    if (!Number.isFinite(rawNum) || rawNum <= 0) {
      setError(t.validation.adjustmentInvalid);
      return;
    }
    if (!adjReason.trim()) {
      setError(t.validation.reasonRequired);
      return;
    }
    const delta = adjDirection === 'increase' ? roundMoney(rawNum) : -roundMoney(rawNum);
    setSubmitting(true);
    try {
      await recordCorrectionEntry(tx, delta, adjReason);
      showToast(t.correction.saveAdjustment);
      setPanel('overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const adjPreviewTotal = (() => {
    const base = tx.totalAmount ?? 0;
    const rawNum = Number(adjAmountRaw);
    if (!Number.isFinite(rawNum) || rawNum <= 0) return base;
    return roundMoney(base + (adjDirection === 'increase' ? rawNum : -rawNum));
  })();

  const actionTitle = (action: string) => {
    switch (action) {
      case 'amount_added':
        return t.correction.actionAmountAdded;
      case 'correction_entry':
        return t.correction.actionCorrectionEntry;
      case 'payment_edited':
        return t.correction.actionPaymentEdited;
      default:
        return t.correction.actionEdit;
    }
  };

  const formatAuditMap = (map: Record<string, string | number | null>) => {
    const parts: string[] = [];
    for (const [key, val] of Object.entries(map)) {
      if (val === undefined) continue;
      if (key === 'totalAmount' || key === 'amount') {
        parts.push(
          `${key === 'totalAmount' ? t.transactions.colTotal : t.payments.amountLabel}: ${
            val === null
              ? t.transactions.noAmountShort
              : formatMoney(Number(val), currencySymbol, language)
          }`,
        );
      } else if (key === 'quantity') {
        parts.push(`${t.transactions.quantityLabel}: ${formatQuantity(Number(val), language)}`);
      } else if (key === 'medicineName') {
        parts.push(String(val));
      } else if (key === 'transactionDate' || key === 'paymentDate') {
        parts.push(formatDateDisplay(String(val), language));
      } else if (key === 'notes' || key === 'note') {
        if (val) parts.push(String(val));
      }
    }
    return parts.join(' · ') || '—';
  };

  return (
    <Modal
      open={Boolean(transactionId)}
      onClose={onClose}
      title={t.transactions.detailTitle}
      subtitle={`${tx.pharmacyName} · ${formatDateDisplay(tx.transactionDate, language)}`}
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#DC2626]/5 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#FB7185]"
          >
            {error}
          </div>
        )}

        {/* --- ADD PAYMENT SUB-PANEL --- */}
        {panel === 'add_payment' && (
          <form onSubmit={handleSavePayment} className="space-y-3.5 animate-panel-expand">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.payments.recordTitle}
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {isGiven ? t.payments.givenDirectionNote : t.payments.receivedDirectionNote}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B] dark:text-[#94A3B8]">
                {t.payments.remainingAvailable}{' '}
                <strong className="text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                  {formatMoney(tx.remainingAmount, currencySymbol, language)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setPayAmountRaw(String(tx.remainingAmount))}
                className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
              >
                {t.payments.payFullAmount}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="pay-amount"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  {t.payments.amountLabel} ({currencySymbol})
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  required
                  value={payAmountRaw}
                  onChange={(e) => setPayAmountRaw(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm tabular-nums text-[#0F172A] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="pay-date"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  {t.payments.dateLabel}
                </label>
                <DatePickerField
                  id="pay-date"
                  value={payDate}
                  onChange={setPayDate}
                  language={language}
                  label={t.payments.dateLabel}
                  className="bg-white dark:bg-[#0B0E11]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="pay-note"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                {t.payments.noteLabel}
              </label>
              <input
                id="pay-note"
                type="text"
                maxLength={300}
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder={t.payments.notePlaceholder}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setPanel('overview');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-sm font-medium text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {t.payments.savePayment}
              </button>
            </div>
          </form>
        )}

        {/* --- EDIT PAYMENT SUB-PANEL --- */}
        {panel === 'edit_payment' && editingPayment && (
          <form onSubmit={handleSaveEditPayment} className="space-y-3.5 animate-panel-expand">
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.payments.editTitle}
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-pay-amount"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  {t.payments.amountLabel} ({currencySymbol})
                </label>
                <input
                  id="edit-pay-amount"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  required
                  value={editPayAmountRaw}
                  onChange={(e) => setEditPayAmountRaw(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm tabular-nums text-[#0F172A] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-pay-date"
                  className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                >
                  {t.payments.dateLabel}
                </label>
                <DatePickerField
                  id="edit-pay-date"
                  value={editPayDate}
                  onChange={setEditPayDate}
                  language={language}
                  label={t.payments.dateLabel}
                  className="bg-white dark:bg-[#0B0E11]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-pay-note"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                {t.payments.noteLabel}
              </label>
              <input
                id="edit-pay-note"
                type="text"
                maxLength={300}
                value={editPayNote}
                onChange={(e) => setEditPayNote(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-pay-reason"
                className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
              >
                {t.payments.reasonLabel}
              </label>
              <input
                id="edit-pay-reason"
                type="text"
                required
                maxLength={300}
                value={editPayReason}
                onChange={(e) => setEditPayReason(e.target.value)}
                placeholder={t.payments.reasonPlaceholder}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setPanel('overview');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-sm font-medium text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {t.payments.updatePayment}
              </button>
            </div>
          </form>
        )}

        {/* --- EDIT / CORRECTION ENTRY SUB-PANEL --- */}
        {panel === 'edit_tx' && (
          <div className="space-y-3.5 animate-panel-expand">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0B0E11]">
              <button
                type="button"
                onClick={() => {
                  setCorrectionTab('edit');
                  setError(null);
                }}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer ${
                  correctionTab === 'edit'
                    ? 'bg-white dark:bg-[#151920] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {t.correction.tabEdit}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCorrectionTab('adjustment');
                  setError(null);
                }}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer ${
                  correctionTab === 'adjustment'
                    ? 'bg-white dark:bg-[#151920] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {t.correction.tabAdjustment}
              </button>
            </div>

            {correctionTab === 'edit' ? (
              <form onSubmit={handleSaveEditTransaction} className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-tx-med"
                    className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    {t.transactions.medicineLabel}
                  </label>
                  <input
                    id="edit-tx-med"
                    type="text"
                    required
                    maxLength={140}
                    value={editMedicineName}
                    onChange={(e) => setEditMedicineName(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-tx-qty"
                      className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                    >
                      {t.transactions.quantityLabel}
                    </label>
                    <input
                      id="edit-tx-qty"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0.001"
                      required
                      value={editQtyRaw}
                      onChange={(e) => setEditQtyRaw(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm tabular-nums text-[#0F172A] dark:text-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-tx-unit"
                      className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                    >
                      {t.transactions.unitLabel}
                    </label>
                    <input
                      id="edit-tx-unit"
                      type="text"
                      maxLength={32}
                      value={editUnit}
                      onChange={(e) => setEditUnit(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-tx-amount"
                      className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1] truncate"
                    >
                      {t.transactions.totalAmountLabel} ({currencySymbol})
                    </label>
                    <input
                      id="edit-tx-amount"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={editTotalRaw}
                      onChange={(e) => setEditTotalRaw(e.target.value)}
                      placeholder={t.transactions.totalAmountPlaceholder}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm tabular-nums text-[#0F172A] dark:text-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-tx-date"
                      className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                    >
                      {t.transactions.dateLabel}
                    </label>
                    <DatePickerField
                      id="edit-tx-date"
                      value={editDate}
                      onChange={setEditDate}
                      language={language}
                      label={t.transactions.dateLabel}
                      className="bg-white dark:bg-[#0B0E11]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-tx-notes"
                    className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    {t.transactions.notesLabel}
                  </label>
                  <input
                    id="edit-tx-notes"
                    type="text"
                    maxLength={500}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-tx-reason"
                    className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    {t.correction.reasonLabel}
                  </label>
                  <input
                    id="edit-tx-reason"
                    type="text"
                    maxLength={300}
                    required={!isOnlyAddingFirstAmountPreview}
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder={t.correction.reasonPlaceholder}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setPanel('overview');
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-sm font-medium text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {t.correction.saveChanges}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSaveAdjustment} className="space-y-3.5">
                {tx.totalAmount === null && (
                  <p className="p-2.5 rounded-xl bg-[#0F766E]/8 border border-[#0F766E]/20 text-[11.5px] text-[#0F766E] dark:text-[#99F6E4]">
                    {t.correction.unpricedAdjustmentHint}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjDirection('increase')}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      adjDirection === 'increase'
                        ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#2DD4BF] dark:text-[#2DD4BF]'
                        : 'border-[#E2E8F0] dark:border-[#232934] text-[#64748B]'
                    }`}
                  >
                    {t.correction.increaseAmount}
                  </button>
                  <button
                    type="button"
                    disabled={tx.totalAmount === null || tx.totalAmount <= tx.paidAmount}
                    onClick={() => setAdjDirection('decrease')}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                      adjDirection === 'decrease'
                        ? 'border-[#DC2626] bg-[#DC2626]/10 text-[#DC2626] dark:text-[#FB7185]'
                        : 'border-[#E2E8F0] dark:border-[#232934] text-[#64748B]'
                    }`}
                  >
                    {t.correction.decreaseAmount}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="adj-amount"
                    className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    {t.correction.adjustmentAmountLabel} ({currencySymbol})
                  </label>
                  <input
                    id="adj-amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0.01"
                    required
                    value={adjAmountRaw}
                    onChange={(e) => setAdjAmountRaw(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm tabular-nums text-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="p-3 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] flex items-center justify-between text-xs gap-2">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {t.correction.currentTotal}:{' '}
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      {formatMoney(tx.totalAmount ?? 0, currencySymbol, language)}
                    </strong>
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {t.correction.newTotalPreview}:{' '}
                    <strong className="text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                      {formatMoney(adjPreviewTotal, currencySymbol, language)}
                    </strong>
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="adj-reason"
                    className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    {t.correction.reasonLabel}
                  </label>
                  <input
                    id="adj-reason"
                    type="text"
                    required
                    maxLength={300}
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value)}
                    placeholder={t.correction.reasonPlaceholder}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#0B0E11] text-sm text-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setPanel('overview');
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-sm font-medium text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {t.correction.saveAdjustment}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* --- MAIN OVERVIEW --- */}
        {panel === 'overview' && (
          <>
            {/* Exchange Header Summary */}
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#E2E8F0] dark:border-[#232934]">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold ${
                      isGiven
                        ? 'text-[#059669] dark:text-[#34D399]'
                        : 'text-[#DC2626] dark:text-[#FB7185]'
                    }`}
                  >
                    {isGiven ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                    )}
                    {getTypeLabel(tx.type, language)}
                  </span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    · {getStatusLabel(tx.paymentStatus, language)}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {tx.medicineName}{' '}
                  <span className="font-normal text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    × {formatQuantity(tx.quantity, language)}
                    {tx.unit ? ` ${tx.unit}` : ''}
                  </span>
                </h3>
                {tx.notes && (
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{tx.notes}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => openEditTransaction('edit')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-white dark:bg-[#151920] text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] active:scale-[0.96] transition-all shrink-0 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {t.transactions.editOrCorrect}
              </button>
            </div>

            {/* Financial Figures Grid + Plain-Language Due Summary + Progress Bar */}
            <div
              className={`p-3.5 rounded-2xl border space-y-3 shadow-[0_2px_10px_rgba(15,23,42,0.04)] ${
                isGiven
                  ? 'bg-gradient-to-br from-[#F0FDF4]/80 via-[#F8FAFC] to-white dark:from-[#07231B]/75 dark:via-[#0F141B] dark:to-[#0B0E11] border-[#059669]/25 dark:border-[#34D399]/25'
                  : 'bg-gradient-to-br from-[#FEF2F2]/80 via-[#F8FAFC] to-white dark:from-[#240E14]/75 dark:via-[#0F141B] dark:to-[#0B0E11] border-[#DC2626]/25 dark:border-[#FB7185]/25'
              }`}
            >
              {/* Plain-language who-owes-whom summary line */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]/70 dark:border-[#232934]/80">
                <p
                  className={`text-xs font-bold leading-snug ${
                    tx.totalAmount === null
                      ? 'text-[#D97706] dark:text-[#FBBF24]'
                      : tx.remainingAmount <= 0
                        ? 'text-[#059669] dark:text-[#34D399]'
                        : isGiven
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : 'text-[#DC2626] dark:text-[#FB7185]'
                  }`}
                >
                  {tx.totalAmount === null
                    ? language === 'bn'
                      ? 'দাম এখনো লেখা হয়নি — হিসাব সম্পূর্ণ করতে দাম যোগ করুন'
                      : 'Price not added yet — add price to track due'
                    : tx.remainingAmount <= 0
                      ? language === 'bn'
                        ? 'এই লেনদেনের সম্পূর্ণ হিসাব পরিশোধিত'
                        : 'This exchange is fully settled'
                      : isGiven
                        ? language === 'bn'
                          ? `${tx.pharmacyName} থেকে আপনি আরও ${formatMoney(tx.remainingAmount, currencySymbol, language)} পাবেন`
                          : `${tx.pharmacyName} owes you ${formatMoney(tx.remainingAmount, currencySymbol, language)}`
                        : language === 'bn'
                          ? `${tx.pharmacyName}-কে আপনি আরও ${formatMoney(tx.remainingAmount, currencySymbol, language)} দেবেন`
                          : `You owe ${tx.pharmacyName} ${formatMoney(tx.remainingAmount, currencySymbol, language)}`}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0">
                  <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {t.transactions.colTotal}
                  </span>
                  <span className="text-[15px] font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC] block truncate">
                    {tx.totalAmount !== null
                      ? formatMoney(tx.totalAmount, currencySymbol, language)
                      : t.transactions.noAmountShort}
                  </span>
                  {tx.originalAmount !== null &&
                    tx.totalAmount !== null &&
                    tx.originalAmount !== tx.totalAmount && (
                      <span className="block text-[10px] text-[#64748B] dark:text-[#94A3B8] tabular-nums truncate">
                        {formatMoney(tx.originalAmount, currencySymbol, language)}
                      </span>
                    )}
                </div>
                <div className="min-w-0">
                  <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {t.transactions.paidAmountLabel}
                  </span>
                  <span className="text-[15px] font-bold tabular-nums text-[#059669] dark:text-[#34D399] block truncate">
                    {formatMoney(tx.paidAmount, currencySymbol, language)}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {t.transactions.remainingAmountLabel}
                  </span>
                  <span
                    className={`text-[15px] font-bold tabular-nums block truncate ${
                      tx.totalAmount === null
                        ? 'text-[#D97706] dark:text-[#FBBF24]'
                        : tx.remainingAmount <= 0
                          ? 'text-[#059669] dark:text-[#34D399]'
                          : isGiven
                            ? 'text-[#059669] dark:text-[#34D399]'
                            : 'text-[#DC2626] dark:text-[#FB7185]'
                    }`}
                  >
                    {tx.totalAmount !== null
                      ? formatMoney(tx.remainingAmount, currencySymbol, language)
                      : '—'}
                  </span>
                </div>
              </div>

              {tx.totalAmount !== null && tx.totalAmount > 0 && (
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-[#E2E8F0] dark:bg-[#232934] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        progressPct >= 100
                          ? 'bg-gradient-to-r from-[#059669] to-[#10B981] dark:from-[#10B981] dark:to-[#34D399]'
                          : 'bg-gradient-to-r from-[#0F766E] to-[#14B8A6] dark:from-[#14B8A6] dark:to-[#2DD4BF]'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Primary Context Action */}
            {tx.totalAmount === null ? (
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#F0FDFA] to-white dark:from-[#0C2425] dark:to-[#151920] border border-[#0F766E]/25 space-y-2.5">
                <p className="text-xs text-[#0F766E] dark:text-[#99F6E4]">
                  {t.payments.cannotPayNoAmount}
                </p>
                <button
                  type="button"
                  onClick={() => openEditTransaction('edit')}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] text-white text-xs font-semibold shadow-sm shadow-[#0F766E]/25 active:scale-[0.98] transition-all cursor-pointer"
                >
                  {t.transactions.addAmountNow}
                </button>
              </div>
            ) : tx.remainingAmount > 0 ? (
              <button
                type="button"
                onClick={openAddPayment}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#0B5D6B] hover:from-[#115E59] hover:to-[#0A4F5C] active:scale-[0.98] text-white text-sm font-semibold shadow-md shadow-[#0F766E]/25 transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t.transactions.recordPayment}
              </button>
            ) : (
              <p className="text-xs font-semibold text-[#059669] dark:text-[#34D399]">
                {t.payments.fullySettledNote}
              </p>
            )}

            {/* Payment History */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                {t.payments.sectionTitle} ({formatQuantity(tx.payments.length, language)})
              </h4>

              {tx.payments.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {t.payments.noPaymentsYet}
                </p>
              ) : (
                <div className="divide-y divide-[#EEF2F6] dark:divide-[#202631] border border-[#E2E8F0] dark:border-[#232934] rounded-xl overflow-hidden">
                  {tx.payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 bg-white dark:bg-[#0B0E11]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                          {formatMoney(pay.amount, currencySymbol, language)}
                          {pay.editCount > 0 && (
                            <span className="text-[10.5px] font-normal text-[#64748B] ml-1.5">
                              · {t.transactions.editedBadge}
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                          {formatDateDisplay(pay.paymentDate, language)}
                          {pay.note ? ` · ${pay.note}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditPayment(pay)}
                        className="min-h-[40px] px-3 py-1 rounded-xl border border-[#E2E8F0] dark:border-[#232934] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] shrink-0 cursor-pointer"
                      >
                        {t.payments.editPaymentBtn}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Immutable Audit & Correction History */}
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#232934]">
              <h4 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                {t.correction.auditSectionTitle} ({formatQuantity(tx.auditLogs.length, language)})
              </h4>

              {tx.auditLogs.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {t.correction.noAuditLogs}
                </p>
              ) : (
                <div className="space-y-2 border-l-2 border-[#0F766E]/25 pl-3 ml-1">
                  {tx.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#232934] text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {actionTitle(log.action)}
                          {log.adjustmentDelta !== null && log.adjustmentDelta !== 0 && (
                            <span className="ml-1 tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                              ({formatMoney(log.adjustmentDelta, currencySymbol, language, {
                                signed: true,
                              })}
                              )
                            </span>
                          )}
                        </span>
                        <span className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular-nums shrink-0">
                          {formatDateTimeDisplay(log.createdAt, language)}
                        </span>
                      </div>
                      {log.reason && (
                        <p className="text-[#334155] dark:text-[#CBD5E1]">
                          {t.correction.reasonPrefix} {log.reason}
                        </p>
                      )}
                      <div className="space-y-0.5 pt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        <div>
                          <span className="font-medium">{t.correction.originalLabel}: </span>
                          {formatAuditMap(log.originalValues)}
                        </div>
                        <div>
                          <span className="font-medium">{t.correction.updatedLabel}: </span>
                          {formatAuditMap(log.updatedValues)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Permanent History Guarantee Footer */}
            <div className="flex items-start gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#232934] text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>{t.transactions.permanentNotice}</span>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

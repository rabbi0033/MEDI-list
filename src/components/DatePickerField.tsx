import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatDateDisplay, toBanglaDigits } from '../i18n/translations';
import type { AppLanguage } from '../types/ledger';
import { getTodayDateString } from '../utils/validation';

interface DatePickerFieldProps {
  id?: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (nextDate: string) => void;
  language: AppLanguage;
  placeholder?: string;
  label?: string;
  clearable?: boolean;
  compact?: boolean;
  className?: string;
}

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTHS_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
}

export function DatePickerField({
  id,
  value,
  onChange,
  language,
  placeholder,
  label,
  clearable = false,
  compact = false,
  className = '',
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const [pickingMonthYear, setPickingMonthYear] = useState(false);
  const [monthAnimKey, setMonthAnimKey] = useState(0);

  const todayIso = getTodayDateString();
  const yesterdayIso = getYesterdayDateString();

  const initialView = useMemo(() => {
    const parsed = parseIsoDate(value) ?? parseIsoDate(todayIso);
    return parsed
      ? { year: parsed.year, month: parsed.month }
      : { year: new Date().getFullYear(), month: new Date().getMonth() };
  }, [value, todayIso]);

  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);

  useEffect(() => {
    if (!open) return;
    const parsed = parseIsoDate(value) ?? parseIsoDate(todayIso);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
    setPickingMonthYear(false);
  }, [open, value, todayIso]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => document.removeEventListener('keydown', handleKey, true);
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      iso: string;
      day: number;
      inCurrentMonth: boolean;
    }> = [];

    // Leading days from previous month
    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const d = prevMonthDays - i;
      cells.push({
        iso: toIsoDate(prevYear, prevMonth, d),
        day: d,
        inCurrentMonth: false,
      });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        iso: toIsoDate(viewYear, viewMonth, d),
        day: d,
        inCurrentMonth: true,
      });
    }

    // Trailing days to complete 6 rows (42 cells) or 5 rows (35 cells)
    const targetCount = cells.length <= 35 ? 35 : 42;
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
    let nextDay = 1;
    while (cells.length < targetCount) {
      cells.push({
        iso: toIsoDate(nextYear, nextMonth, nextDay),
        day: nextDay,
        inCurrentMonth: false,
      });
      nextDay += 1;
    }

    return cells;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    setMonthAnimKey((k) => k + 1);
    setViewMonth((m) => {
      const next = m + delta;
      if (next < 0) {
        setViewYear((y) => y - 1);
        return 11;
      }
      if (next > 11) {
        setViewYear((y) => y + 1);
        return 0;
      }
      return next;
    });
  };

  const selectDate = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  const displayNum = (n: number) => (language === 'bn' ? toBanglaDigits(String(n)) : String(n));
  const monthLabel = language === 'bn' ? MONTHS_BN[viewMonth] : MONTHS_EN[viewMonth];
  const yearLabel = displayNum(viewYear);
  const weekdays = language === 'bn' ? WEEKDAYS_BN : WEEKDAYS_EN;
  const formattedValue = value ? formatDateDisplay(value, language) : '';
  const defaultPlaceholder =
    placeholder ?? (language === 'bn' ? 'তারিখ নির্বাচন করুন' : 'Select date');

  const portalTarget =
    typeof document !== 'undefined'
      ? document.getElementById('phone-overlay-root') ?? document.body
      : null;
  const isScoped = portalTarget && portalTarget.id === 'phone-overlay-root';

  const sheet = open ? (
    <div
      className={`${
        isScoped ? 'absolute' : 'fixed'
      } inset-0 z-[70] pointer-events-auto flex items-end justify-center bg-[#0B0E11]/55 backdrop-blur-[4px] animate-fade-in`}
      role="dialog"
      aria-modal="true"
      aria-label={label || (language === 'bn' ? 'তারিখ নির্বাচন' : 'Select Date')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="w-full max-w-[420px] bg-white dark:bg-[#151920] border-t border-[#E2E8F0] dark:border-[#252C38] rounded-t-[28px] shadow-[0_-18px_50px_rgba(15,23,42,0.22)] dark:shadow-[0_-18px_50px_rgba(0,0,0,0.6)] overflow-hidden animate-sheet-spring pb-safe">
        {/* Sheet Drag Handle */}
        <div className="pt-2.5 pb-1 flex justify-center" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[#CBD5E1] dark:bg-[#333B4A]" />
        </div>

        {/* Header: Title + Selected Preview + Close */}
        <div className="px-4 pt-1 pb-3 flex items-center justify-between gap-2 border-b border-[#EEF2F6] dark:border-[#202631]">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {label || (language === 'bn' ? 'তারিখ নির্বাচন করুন' : 'Choose Date')}
            </p>
            <h3 className="text-[16px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug truncate">
              {formattedValue || defaultPlaceholder}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close calendar"
            className="min-w-[40px] min-h-[40px] -mr-1 rounded-full flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#222833] active:scale-90 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Preset Chips (Today / Yesterday / Clear) */}
        <div className="px-4 pt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => selectDate(todayIso)}
            className={`flex-1 min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-all active:scale-[0.96] cursor-pointer ${
              value === todayIso
                ? 'bg-[#0F766E] border-[#0F766E] text-white shadow-sm shadow-[#0F766E]/25'
                : 'bg-[#F8FAFC] dark:bg-[#0B0E11] border-[#E2E8F0] dark:border-[#252C38] text-[#0F172A] dark:text-[#E2E8F0] hover:border-[#0F766E]/40'
            }`}
          >
            {language === 'bn' ? 'আজ' : 'Today'}
          </button>
          <button
            type="button"
            onClick={() => selectDate(yesterdayIso)}
            className={`flex-1 min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-all active:scale-[0.96] cursor-pointer ${
              value === yesterdayIso
                ? 'bg-[#0F766E] border-[#0F766E] text-white shadow-sm shadow-[#0F766E]/25'
                : 'bg-[#F8FAFC] dark:bg-[#0B0E11] border-[#E2E8F0] dark:border-[#252C38] text-[#0F172A] dark:text-[#E2E8F0] hover:border-[#0F766E]/40'
            }`}
          >
            {language === 'bn' ? 'গতকাল' : 'Yesterday'}
          </button>
          {clearable && value && (
            <button
              type="button"
              onClick={() => selectDate('')}
              className="min-h-[36px] px-3 rounded-xl text-xs font-semibold border border-[#E2E8F0] dark:border-[#252C38] text-[#DC2626] dark:text-[#FB7185] bg-[#DC2626]/5 hover:bg-[#DC2626]/10 active:scale-[0.96] transition-all cursor-pointer"
            >
              {language === 'bn' ? 'মুছুন' : 'Clear'}
            </button>
          )}
        </div>

        {/* Month & Year Navigation Bar */}
        <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPickingMonthYear((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#252C38] text-[13.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#0F766E]/40 active:scale-[0.97] transition-all cursor-pointer"
          >
            <span>
              {monthLabel} {yearLabel}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] transition-transform duration-200 ${
                pickingMonthYear ? 'rotate-180' : ''
              }`}
            />
          </button>

          {!pickingMonthYear ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label={language === 'bn' ? 'আগের মাস' : 'Previous month'}
                className="w-9 h-9 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#252C38] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1] hover:border-[#0F766E]/40 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] active:scale-90 transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label={language === 'bn' ? 'পরের মাস' : 'Next month'}
                className="w-9 h-9 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#252C38] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1] hover:border-[#0F766E]/40 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] active:scale-90 transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                aria-label="Previous year"
                className="w-9 h-9 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#252C38] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1] active:scale-90 transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold tabular-nums px-1.5 text-[#0F172A] dark:text-[#F8FAFC]">
                {yearLabel}
              </span>
              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                aria-label="Next year"
                className="w-9 h-9 rounded-xl bg-[#F4F7F9] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#252C38] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1] active:scale-90 transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Body: Either Month Quick-Jump Grid OR 7-Column Calendar */}
        <div className="px-4 pb-5 pt-1">
          {pickingMonthYear ? (
            <div className="grid grid-cols-3 gap-2 py-2 animate-panel-expand">
              {(language === 'bn' ? MONTHS_BN : MONTHS_SHORT_EN).map((mName, idx) => {
                const isCurrent = idx === viewMonth;
                return (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => {
                      setViewMonth(idx);
                      setMonthAnimKey((k) => k + 1);
                      setPickingMonthYear(false);
                    }}
                    className={`min-h-[42px] rounded-xl text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                      isCurrent
                        ? 'bg-[#0F766E] text-white shadow-sm shadow-[#0F766E]/30'
                        : 'bg-[#F8FAFC] dark:bg-[#0B0E11] border border-[#E2E8F0] dark:border-[#252C38] text-[#0F172A] dark:text-[#E2E8F0] hover:border-[#0F766E]/40'
                    }`}
                  >
                    {mName}
                  </button>
                );
              })}
            </div>
          ) : (
            <div key={monthAnimKey} className="animate-calendar-swap">
              {/* Weekday Labels */}
              <div className="grid grid-cols-7 mb-1.5">
                {weekdays.map((wd, idx) => (
                  <div
                    key={wd}
                    className={`h-7 flex items-center justify-center text-[11px] font-semibold select-none ${
                      idx === 5
                        ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                        : 'text-[#64748B] dark:text-[#8A94A6]'
                    }`}
                  >
                    {wd}
                  </div>
                ))}
              </div>

              {/* Day Cells */}
              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell) => {
                  const isSelected = value === cell.iso;
                  const isToday = cell.iso === todayIso;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => selectDate(cell.iso)}
                      aria-label={formatDateDisplay(cell.iso, language)}
                      aria-pressed={isSelected}
                      className={`h-10 rounded-xl text-[13.5px] tabular-nums flex flex-col items-center justify-center relative transition-all duration-150 active:scale-90 cursor-pointer ${
                        isSelected
                          ? 'bg-[#0F766E] text-white font-bold shadow-md shadow-[#0F766E]/35 scale-[1.03]'
                          : isToday
                            ? 'bg-[#0F766E]/10 dark:bg-[#2DD4BF]/12 text-[#0F766E] dark:text-[#2DD4BF] font-bold ring-1 ring-[#0F766E]/45 dark:ring-[#2DD4BF]/45'
                            : cell.inCurrentMonth
                              ? 'text-[#0F172A] dark:text-[#F1F5F9] font-medium hover:bg-[#F1F5F9] dark:hover:bg-[#1E2430]'
                              : 'text-[#94A3B8] dark:text-[#475569] font-normal hover:bg-[#F8FAFC] dark:hover:bg-[#1A1F29]'
                      }`}
                    >
                      <span>{displayNum(cell.day)}</span>
                      {isToday && !isSelected && (
                        <span className="w-1 h-1 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] absolute bottom-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        id={id}
        type="button"
        onClick={() => setOpen(true)}
        className={`w-full ${
          compact ? 'min-h-[38px] px-2.5 py-1.5 text-xs' : 'min-h-[44px] px-3 py-2 text-sm'
        } rounded-xl border border-[#E2E8F0] dark:border-[#232934] bg-[#F8FAFC] dark:bg-[#0B0E11] hover:border-[#0F766E]/45 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E] flex items-center justify-between gap-2 text-left transition-all active:scale-[0.985] cursor-pointer ${className}`}
      >
        <span
          className={`truncate tabular-nums ${
            formattedValue
              ? 'text-[#0F172A] dark:text-[#F8FAFC] font-medium'
              : 'text-[#94A3B8] dark:text-[#64748B]'
          }`}
        >
          {formattedValue || defaultPlaceholder}
        </span>
        <Calendar
          className={`${
            compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
          } text-[#0F766E] dark:text-[#2DD4BF] shrink-0`}
        />
      </button>

      {sheet && (portalTarget ? createPortal(sheet, portalTarget) : sheet)}
    </>
  );
}

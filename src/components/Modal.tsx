import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const portalTarget =
    typeof document !== 'undefined'
      ? document.getElementById('phone-overlay-root') ?? document.body
      : null;

  const isScoped = portalTarget && portalTarget.id === 'phone-overlay-root';

  const content = (
    <div
      className={`${
        isScoped ? 'absolute' : 'fixed'
      } inset-0 z-50 pointer-events-auto flex items-end justify-center bg-[#0B0E11]/55 backdrop-blur-[3px] animate-fade-in`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-h-[88%] flex flex-col bg-white dark:bg-[#151920] border-t border-[#E2E8F0] dark:border-[#232934] rounded-t-[28px] shadow-[0_-18px_50px_rgba(15,23,42,0.2)] dark:shadow-[0_-18px_50px_rgba(0,0,0,0.58)] overflow-hidden animate-sheet-spring pb-safe">
        {/* Native Bottom Sheet Drag Handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[#CBD5E1] dark:bg-[#333B4A]" />
        </div>

        <div className="flex items-start justify-between gap-3 px-4 pt-1 pb-3 border-b border-[#E2E8F0] dark:border-[#232934] shrink-0">
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1.5 flex items-center justify-center rounded-full text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white active:bg-[#F1F5F9] dark:active:bg-[#222833] active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-4 flex-1 overscroll-contain">{children}</div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}

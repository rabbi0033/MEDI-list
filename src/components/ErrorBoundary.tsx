import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    const raw = error instanceof Error ? error.message : String(error);
    return { hasError: true, message: raw };
  }

  componentDidCatch(error: unknown) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let displayDetail = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed && typeof parsed.error === 'string') {
        displayDetail = `${parsed.error}${parsed.path ? ` (${parsed.operationType} ${parsed.path})` : ''}`;
      }
    } catch {
      // Plain error message
    }

    let isBangla = false;
    try {
      isBangla = localStorage.getItem('medledger_lang') === 'bn';
    } catch {
      isBangla = false;
    }

    return (
      <div className="min-h-screen bg-[#F4F7F9] dark:bg-[#0B0E11] flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white dark:bg-[#151920] border border-[#E2E8F0] dark:border-[#232934] rounded-3xl p-6 text-center space-y-4 shadow-lg">
          <div className="w-12 h-12 rounded-2xl bg-[#DC2626]/10 text-[#DC2626] dark:text-[#FB7185] mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {isBangla ? 'একটি ত্রুটি ঘটেছে' : 'Something went wrong'}
            </h1>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] break-words leading-relaxed">
              {displayDetail ||
                (isBangla
                  ? 'MEDI list লোড করার সময় অপ্রত্যাশিত সমস্যা হয়েছে।'
                  : 'An unexpected error occurred while accessing MEDI list.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] active:scale-[0.98] text-white text-sm font-semibold transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {isBangla ? 'পুনরায় লোড করুন' : 'Reload MEDI list'}
          </button>
        </div>
      </div>
    );
  }
}

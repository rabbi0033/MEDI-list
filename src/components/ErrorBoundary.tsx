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

    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101114] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#1B1D22] border border-[#E5E7EB] dark:border-[#2A2D35] rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#DC2626]/10 text-[#DC2626] dark:text-[#F87171] mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8] break-words">
              {displayDetail || 'An unexpected error occurred while accessing your ledger.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D3557] hover:bg-[#162944] text-white text-sm font-medium transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reload Application
          </button>
        </div>
      </div>
    );
  }
}

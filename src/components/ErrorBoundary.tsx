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

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Something went sideways.';
    try {
      const parsed = JSON.parse(readable);
      if (parsed?.error) {
        readable = `Database access error (${parsed.operationType || 'op'}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('myprint.lol ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAF9F6] dark:bg-[#0B0F19]">
          <div className="max-w-md w-full bg-white dark:bg-[#131A2A] rounded-xl p-6 tactile-card">
            <div className="flex items-center gap-3 mb-3 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="font-display text-xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                Printer Jammed (Minor Glitch)
              </h2>
            </div>
            <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] mb-5 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              className="tactile-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white font-semibold text-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset & Go Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

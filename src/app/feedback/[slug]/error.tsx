// src/app/feedback/[slug]/error.tsx
'use client';

import { useEffect } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function FeedbackError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Feedback portal error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#f6f8fb]">
      <header className="border-b border-slate-200/80 bg-[#0b1220] text-white">
        <div className="mx-auto flex max-w-4xl items-center px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand)]"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                <rect
                  x="2.25"
                  y="3.5"
                  width="15.5"
                  height="13"
                  rx="3"
                  stroke="white"
                  strokeWidth="1.75"
                />
                <path d="M8.5 7.4L13.1 10L8.5 12.6V7.4Z" fill="white" />
              </svg>
            </span>
            <div className="leading-tight">
              <span className="font-display block text-[15px] font-bold tracking-[-0.02em] text-white">
                DCS Video Review Portal
              </span>
              <span className="block text-[11px] text-slate-400">
                Center for Teaching &amp; Learning · UPH
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-8 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="font-display mt-4 text-xl font-bold text-slate-900">
            Something interrupted this page
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Please reload to get the latest version of the review portal and continue where you left
            off.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[var(--brand)] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--brand-hover)]"
            >
              <RefreshCw className="h-4 w-4" />
              Reload page
            </button>
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

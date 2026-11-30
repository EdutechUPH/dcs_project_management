// src/app/feedback/[slug]/loading.tsx
import { Skeleton } from '@/components/ui/skeleton';

export default function FeedbackLoading() {
  return (
    <div className="min-h-screen bg-[#f6f8fb]">
      <header className="border-b border-slate-200/80 bg-[#0b1220] text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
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
          <Skeleton className="h-6 w-28 rounded-full bg-white/15" />
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="mt-2 h-4 w-44" />
          <Skeleton className="mt-5 h-14 w-full rounded-xl" />
        </div>

        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <Skeleton className="h-5 w-52" />
                  <Skeleton className="h-4 w-32" />
                </div>
                <Skeleton className="h-9 w-28 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

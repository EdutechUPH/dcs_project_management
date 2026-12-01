// src/app/StatusTabsClient.tsx
'use client';

import { useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { GanttChart, List, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ProjectsViewMode = 'table' | 'timeline';

type StatusTabsClientProps = {
  statusFilter: string;
  viewMode?: ProjectsViewMode;
  counts: {
    ongoing: number;
    completed: number;
    pending: number;
    cancelled: number;
  };
  /** Optional filter toolbar rendered flush inside the same surface below the status tabs. */
  toolbar?: React.ReactNode;
  children: React.ReactNode;
};

export default function StatusTabsClient({
  statusFilter,
  viewMode = 'table',
  counts,
  toolbar,
  children,
}: StatusTabsClientProps) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const searchParams = useSearchParams();

  const navigate = (status: string) => {
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('status', status);
      params.delete('page');
      router.push('?' + params.toString());
    });
  };

  const switchView = (nextView: ProjectsViewMode) => {
    if (nextView === viewMode) return;
    startTransition(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (nextView === 'timeline') {
        params.set('view', 'timeline');
        params.delete('page');
      } else {
        params.delete('view');
      }
      const qs = params.toString();
      router.push(qs ? `?${qs}` : '?all=1');
    });
  };

  const TABS: { value: string; label: string; count: number }[] = [
    { value: 'ongoing', label: 'Ongoing', count: counts.ongoing },
    { value: 'completed', label: 'Completed', count: counts.completed },
    { value: 'pending', label: 'Pending', count: counts.pending },
    { value: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <section
      aria-label="Projects list"
      className="overflow-hidden rounded-2xl border border-slate-200/95 bg-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.05)]"
    >
      {/* Connected underline status tabs + top-right Table | Timeline view switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/90 bg-slate-100/80 px-4 sm:px-5">
        <div
          role="tablist"
          aria-label="Project status"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {TABS.map(tab => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => navigate(tab.value)}
                className={cn(
                  'relative -mb-px flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-3 text-[13.5px] font-medium transition-colors duration-150',
                  active
                    ? 'border-[var(--brand)] font-semibold text-slate-900'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900',
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'inline-flex h-5 min-w-[22px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums leading-none',
                    active
                      ? 'bg-[var(--brand)] text-white shadow-2xs'
                      : 'bg-slate-200/90 text-slate-600',
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* View Mode Switcher (Table is default; Timeline loads on demand) */}
        <div
          role="group"
          aria-label="Projects view mode"
          className="my-1.5 inline-flex shrink-0 items-center rounded-lg border border-slate-200/90 bg-slate-200/65 p-0.5 text-xs font-medium"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'table'}
            onClick={() => switchView('table')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 transition-all',
              viewMode === 'table'
                ? 'bg-white font-semibold text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            <List className="h-3.5 w-3.5" />
            <span>Table</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'timeline'}
            onClick={() => switchView('timeline')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 transition-all',
              viewMode === 'timeline'
                ? 'bg-white font-semibold text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            <GanttChart className="h-3.5 w-3.5" />
            <span>Timeline</span>
          </button>
        </div>
      </div>

      {/* Embedded filter toolbar stays sharp and clickable while rows load */}
      {toolbar}

      {/* Table body + pagination with subtle loading veil */}
      <div className="relative">
        {isPending && (
          <div className="pointer-events-none absolute inset-x-0 top-6 z-10 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-900 shadow-lg">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading projects…
            </span>
          </div>
        )}
        <div
          className={
            isPending
              ? 'select-none opacity-50 blur-[3px] saturate-50 transition-[filter,opacity] duration-200 motion-reduce:blur-none motion-reduce:saturate-100'
              : 'transition-[filter,opacity] duration-200'
          }
          aria-busy={isPending}
        >
          {children}
        </div>
      </div>
    </section>
  );
}

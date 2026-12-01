// src/app/projects/[id]/VideoSectionShell.tsx
'use client';

import { useState } from 'react';
import { Film, Plus } from 'lucide-react';

/**
 * Keeps non-video projects (e.g. Graphic Design, photo-only Event Documentation, Materials-only
 * Workshop) uncluttered by collapsing the empty Videos card behind a compact "+ Add video" button,
 * while always showing the full VideoList whenever videos exist or a video service is active.
 */
export default function VideoSectionShell({
  defaultOpen,
  categoryLabel,
  children,
}: {
  defaultOpen: boolean;
  categoryLabel: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  if (open) return <>{children}</>;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300/90 bg-white/80 px-5 py-4 shadow-2xs">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
          <Film className="h-4.5 w-4.5" />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-800">Optional Video Production</p>
          <p className="text-xs text-slate-500">
            No video service selected for this {categoryLabel} project. Add videos anytime if it
            expands into video.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
      >
        <Plus className="h-3.5 w-3.5" />
        Add video to project
      </button>
    </div>
  );
}

// src/app/projects/[id]/ProjectWorkSections.tsx
'use client';

import { useState } from 'react';
import { Film, Palette, Plus, Sparkles, X } from 'lucide-react';
import { type ProjectCategory } from '@/lib/project-categories';

type Props = {
  categoryLabel: string;
  projectCategory: ProjectCategory;
  defaultShowVideos: boolean;
  defaultShowDeliverables: boolean;
  hasVideos: boolean;
  hasDeliverables: boolean;
  videosNode: React.ReactNode;
  deliverablesNode: React.ReactNode;
};

/**
 * Symmetric workspace wrapper for `/projects/[id]`:
 * - Always renders the components that belong to the project (or already have items).
 * - Keeps unused components tucked behind a single compact "Add another component" bar
 *   so a Course Video project can easily add Graphic Design / other deliverables, and a
 *   Graphic Design / Workshop / Event project can easily add Video Production anytime.
 */
export default function ProjectWorkSections({
  categoryLabel,
  projectCategory,
  defaultShowVideos,
  defaultShowDeliverables,
  hasVideos,
  hasDeliverables,
  videosNode,
  deliverablesNode,
}: Props) {
  const [showVideos, setShowVideos] = useState(defaultShowVideos);
  const [showDeliverables, setShowDeliverables] = useState(defaultShowDeliverables);

  // Order primary component first: Videos first for Course Video / Video Chapel; Deliverables first otherwise.
  const videosFirst =
    projectCategory === 'Course Video' || projectCategory === 'Video Chapel';

  const canAddVideos = !showVideos;
  const canAddDeliverables = !showDeliverables;

  const videosBlock = showVideos ? (
    <div className="relative">
      {!defaultShowVideos && !hasVideos && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-blue-200/80 bg-blue-50/70 px-3.5 py-2 text-xs text-blue-900">
          <span>Video production added to this {categoryLabel} project.</span>
          <button
            type="button"
            onClick={() => setShowVideos(false)}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-blue-800 hover:underline"
          >
            <X className="h-3.5 w-3.5" />
            Hide
          </button>
        </div>
      )}
      {videosNode}
    </div>
  ) : null;

  const deliverablesBlock = showDeliverables ? (
    <div className="relative">
      {!defaultShowDeliverables && !hasDeliverables && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-violet-200/80 bg-violet-50/70 px-3.5 py-2 text-xs text-violet-900">
          <span>Deliverables added to this {categoryLabel} project.</span>
          <button
            type="button"
            onClick={() => setShowDeliverables(false)}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-violet-800 hover:underline"
          >
            <X className="h-3.5 w-3.5" />
            Hide
          </button>
        </div>
      )}
      {deliverablesNode}
    </div>
  ) : null;

  return (
    <>
      {videosFirst ? (
        <>
          {videosBlock}
          {deliverablesBlock}
        </>
      ) : (
        <>
          {deliverablesBlock}
          {videosBlock}
        </>
      )}

      {(canAddVideos || canAddDeliverables) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300/95 bg-white/90 px-5 py-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-500">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-800">Add another component</p>
              <p className="text-xs text-slate-500">
                {canAddDeliverables && !canAddVideos
                  ? 'Need graphic design (course card, slides, poster) or other deliverables on this project?'
                  : canAddVideos && !canAddDeliverables
                    ? 'Need video production alongside these deliverables?'
                    : 'Add video production, graphic design, or other deliverables to this project.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canAddVideos && (
              <button
                type="button"
                onClick={() => setShowVideos(true)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
              >
                <Film className="h-3.5 w-3.5 text-blue-600" />
                <Plus className="h-3 w-3" />
                Video Production
              </button>
            )}
            {canAddDeliverables && (
              <button
                type="button"
                onClick={() => setShowDeliverables(true)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-900"
              >
                <Palette className="h-3.5 w-3.5 text-violet-600" />
                <Plus className="h-3 w-3" />
                Graphic Design / Deliverables
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

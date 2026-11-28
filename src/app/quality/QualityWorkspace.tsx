'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  BookOpen,
  ClipboardCheck,
  Settings2,
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import ConfirmationModal from '@/components/ConfirmationModal';
import { cn } from '@/lib/utils';
import type {
  AdminPeerReviewAssignment,
  AnonymizedPeerReviewResult,
  BlindPeerReviewTask,
  PeerReviewCycle,
  PeerReviewProfileOption,
} from '@/lib/peer-review';
import { MyReviewsTab } from './MyReviewsTab';
import { MyScoresTab } from './MyScoresTab';
import { AdminCyclesTab } from './AdminCyclesTab';
import { QualityGuidelines } from './QualityGuidelines';

type QualityTab = 'reviews' | 'scores' | 'manage' | 'guidelines';

interface TermOption {
  id: number;
  name: string;
  yearName: string | null;
}

interface QualityWorkspaceProps {
  userId: string;
  isAdmin: boolean;
  isEditorRole: boolean;
  migrationMissing: boolean;
  initialTab?: string;
  cycles: PeerReviewCycle[];
  myTasks: BlindPeerReviewTask[];
  anonymizedResults: AnonymizedPeerReviewResult[];
  adminAssignments: AdminPeerReviewAssignment[];
  profiles: PeerReviewProfileOption[];
  terms: TermOption[];
  defaultPeriodStart: string;
  defaultPeriodEnd: string;
  defaultTermId: number | null;
  defaultCycleName: string;
}

export function QualityWorkspace({
  userId,
  isAdmin,
  isEditorRole,
  migrationMissing,
  initialTab,
  cycles,
  myTasks,
  anonymizedResults,
  adminAssignments,
  profiles,
  terms,
  defaultPeriodStart,
  defaultPeriodEnd,
  defaultTermId,
  defaultCycleName,
}: QualityWorkspaceProps) {
  const openCycles = useMemo(() => cycles.filter((c) => c.status === 'Open'), [cycles]);
  const openCycleIds = useMemo(() => new Set(openCycles.map((c) => c.id)), [openCycles]);

  const pendingReviewsCount = useMemo(
    () =>
      myTasks.filter((t) => t.status === 'Pending' && openCycleIds.has(t.cycle_id)).length,
    [myTasks, openCycleIds],
  );

  const myClosedScoresCount = useMemo(
    () =>
      anonymizedResults.filter((r) => r.editor_id === userId && r.cycle_status === 'Closed')
        .length,
    [anonymizedResults, userId],
  );

  const showMyScoresTab = isEditorRole || myClosedScoresCount > 0;

  const resolvedDefaultTab: QualityTab = useMemo(() => {
    if (
      initialTab === 'reviews' ||
      initialTab === 'scores' ||
      initialTab === 'manage' ||
      initialTab === 'guidelines'
    ) {
      if (initialTab === 'manage' && !isAdmin) return 'reviews';
      return initialTab;
    }
    if (migrationMissing) return 'guidelines';
    if (pendingReviewsCount > 0 || openCycles.length > 0) return 'reviews';
    if (isAdmin && cycles.length > 0) return 'manage';
    return 'guidelines';
  }, [initialTab, isAdmin, migrationMissing, pendingReviewsCount, openCycles.length, cycles.length]);

  const router = useRouter();
  const [activeTab, setActiveTab] = useState<QualityTab>(resolvedDefaultTab);
  const [unsavedReviewCount, setUnsavedReviewCount] = useState(0);
  const [pendingNav, setPendingNav] = useState<
    { type: 'tab'; tab: QualityTab } | { type: 'href'; href: string } | null
  >(null);

  const requestTabChange = (nextTab: QualityTab) => {
    if (nextTab === activeTab) return;
    if (activeTab === 'reviews' && unsavedReviewCount > 0) {
      setPendingNav({ type: 'tab', tab: nextTab });
      return;
    }
    setActiveTab(nextTab);
  };

  // Warn before closing/reloading browser tab when unsubmitted ratings exist
  useEffect(() => {
    if (unsavedReviewCount <= 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [unsavedReviewCount]);

  // Intercept in-app link clicks (e.g., sidebar navigation) to show app-styled warning modal
  useEffect(() => {
    if (unsavedReviewCount <= 0) return;

    const handleDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      // Never intercept external Watch Video links or new-tab links
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;

      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        const currentPath = window.location.pathname + window.location.search;
        const nextPath = dest.pathname + dest.search;
        if (nextPath === currentPath) return;

        e.preventDefault();
        e.stopPropagation();
        setPendingNav({ type: 'href', href: nextPath });
      } catch {
        // ignore invalid URLs
      }
    };

    document.addEventListener('click', handleDocumentClick, true);
    return () => document.removeEventListener('click', handleDocumentClick, true);
  }, [unsavedReviewCount]);

  const tabs: {
    id: QualityTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'reviews',
      label: 'Peer review',
      icon: ClipboardCheck,
      badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
    },
    ...(showMyScoresTab
      ? [
          {
            id: 'scores' as const,
            label: 'My scores',
            icon: Award,
            badge: myClosedScoresCount > 0 ? myClosedScoresCount : undefined,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'manage' as const,
            label: 'Manage cycles',
            icon: Settings2,
          },
        ]
      : []),
    {
      id: 'guidelines',
      label: 'Quality guidelines',
      icon: BookOpen,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f6f8fb]">
      <PageHeader
        title="Quality & Peer Review"
        maxWidth="6xl"
        actions={
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2">
            <ClipboardCheck className="h-4 w-4 text-emerald-600" />
            <span className="text-[13px] font-semibold text-slate-800">Standard v2.1</span>
          </div>
        }
      />

      <div className="mx-auto max-w-6xl space-y-6 px-5 py-6 sm:px-8">
        {/* Graceful notice if SQL migration has not been applied yet */}
        {migrationMissing && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-[13.5px] text-amber-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-semibold">Peer Review database setup required</p>
              <p className="text-amber-900/80">
                {isAdmin
                  ? 'Run db_schema_peer_review.sql once in the Supabase SQL Editor to enable semesterly blind peer reviews and Individual Report score blocks. Quality Guidelines remain available below.'
                  : 'The peer review system is not yet initialized in the database. Ask an Admin to run db_schema_peer_review.sql in Supabase.'}
              </p>
            </div>
          </div>
        )}

        {/* Connected tab navigation */}
        <div
          role="tablist"
          aria-label="Quality workspace sections"
          className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            const selected = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => requestTabChange(t.id)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-[13.5px] font-semibold transition-colors duration-150',
                  selected
                    ? 'bg-[#0b1220] text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{t.label}</span>
                {t.badge != null && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.25 text-[11px] font-bold tabular-nums',
                      selected
                        ? 'bg-[var(--brand)] text-white'
                        : t.id === 'reviews'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-blue-100 text-blue-800',
                    )}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active Tab Content */}
        {activeTab === 'reviews' && (
          <MyReviewsTab
            cycles={cycles}
            tasks={myTasks}
            isAdmin={isAdmin}
            onOpenManageCycles={isAdmin ? () => requestTabChange('manage') : undefined}
            onDirtyCountChange={setUnsavedReviewCount}
          />
        )}

        {activeTab === 'scores' && (
          <MyScoresTab userId={userId} results={anonymizedResults} />
        )}

        {activeTab === 'manage' && isAdmin && (
          <AdminCyclesTab
            cycles={cycles}
            allAssignments={adminAssignments}
            allResults={anonymizedResults}
            profiles={profiles}
            terms={terms}
            defaultPeriodStart={defaultPeriodStart}
            defaultPeriodEnd={defaultPeriodEnd}
            defaultTermId={defaultTermId}
            defaultCycleName={defaultCycleName}
          />
        )}

        {activeTab === 'guidelines' && (
          <QualityGuidelines
            pendingCount={pendingReviewsCount}
            activeCycleName={openCycles[0]?.name ?? null}
            onOpenPeerReview={() => requestTabChange('reviews')}
          />
        )}
      </div>

      {pendingNav && (
        <ConfirmationModal
          isOpen
          onClose={() => setPendingNav(null)}
          onConfirm={() => {
            const target = pendingNav;
            setPendingNav(null);
            setUnsavedReviewCount(0);
            if (target.type === 'tab') {
              setActiveTab(target.tab);
            } else {
              router.push(target.href);
            }
          }}
          title="Unsaved rating changes"
          description={
            <>
              You have unsubmitted changes on{' '}
              <strong className="font-semibold text-gray-800">
                {unsavedReviewCount} {unsavedReviewCount === 1 ? 'video' : 'videos'}
              </strong>
              . If you leave now, those changes won&rsquo;t be submitted.
            </>
          }
          cancelText="Stay on page"
          confirmText="Discard & leave"
          variant="warning"
        />
      )}
    </div>
  );
}

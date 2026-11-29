// src/app/reports/ReportControls.tsx
'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { Check, Printer, SlidersHorizontal } from 'lucide-react';
import { CheckboxFilter } from '@/components/CheckboxFilter';
import { useReportFilterStatus } from '@/components/insight/FilterStatus';
import { memberOptions } from '@/lib/roles';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ReportSectionVisibility } from './report-sections';

type TermOption = { id: number; name: string; yearName: string | null };
type YearOption = { id: number; name: string; code: string; is_active: boolean };

const SECTION_ITEMS: {
    key: keyof ReportSectionVisibility;
    paramKey: string;
    label: string;
    hint: string;
}[] = [
    {
        key: 'otherProductions',
        paramKey: 'other',
        label: 'Beyond course videos',
        hint: 'Team report · breakdown of non-course categories',
    },
    {
        key: 'peerReview',
        paramKey: 'peer',
        label: 'Peer quality review',
        hint: 'Team quality sheet & Editor Individual Sheets',
    },
    {
        key: 'lecturerComments',
        paramKey: 'comments',
        label: 'Lecturer comments',
        hint: 'Team comments sheet & Individual project notes',
    },
    {
        key: 'completeness',
        paramKey: 'completeness',
        label: 'Subtitles & data completion',
        hint: 'Record-keeping & subtitle coverage bars',
    },
];

function isoDaysAgo(days: number): { from: string; to: string } {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    const fmt = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { from: fmt(start), to: fmt(end) };
}

export default function ReportControls({
    view,
    scope,
    years,
    selectedYearCode,
    activityFrom,
    activityTo,
    terms,
    selectedTermIds,
    members,
    selectedMemberId,
    sheetCount,
    sections,
}: {
    view: 'team' | 'members';
    scope: 'activity' | 'term';
    years: YearOption[];
    selectedYearCode: string | null;
    activityFrom: string;
    activityTo: string;
    terms: TermOption[];
    selectedTermIds: number[];
    members: { id: string; full_name: string | null; role: string | null }[];
    selectedMemberId: string | null;
    sheetCount: number;
    sections: ReportSectionVisibility;
}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();

    const push = (mutate: (params: URLSearchParams) => void) => {
        const params = new URLSearchParams(searchParams.toString());
        mutate(params);
        startTransition(() => router.push(`/reports?${params.toString()}`));
    };

    // Draft state for the terms, committed when the panel closes.
    const [draftTerms, setDraftTerms] = useState(selectedTermIds.map(String));
    const applied = useMemo(() => selectedTermIds.map(String).join(','), [selectedTermIds]);
    const [panelOpen, setPanelOpen] = useState(false);

    const [lastApplied, setLastApplied] = useState(applied);
    if (applied !== lastApplied && !panelOpen) {
        setLastApplied(applied);
        setDraftTerms(selectedTermIds.map(String));
    }

    const isDirty = draftTerms.join(',') !== applied;

    const handleTermsOpenChange = (open: boolean) => {
        setPanelOpen(open);
        if (!open && isDirty) push(p => p.set('terms', draftTerms.join(',')));
    };

    useReportFilterStatus({ isPending, isDirty, willApplyOnClose: panelOpen });

    // Print sections popover
    const [sectionsOpen, setSectionsOpen] = useState(false);
    const sectionsRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!sectionsOpen) return;
        const onDocClick = (e: MouseEvent) => {
            if (sectionsRef.current && !sectionsRef.current.contains(e.target as Node)) {
                setSectionsOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, [sectionsOpen]);

    const hiddenCount = SECTION_ITEMS.filter(item => !sections[item.key]).length;

    const toggleSection = (key: keyof ReportSectionVisibility) => {
        const next: ReportSectionVisibility = { ...sections, [key]: !sections[key] };
        const hiddenKeys = SECTION_ITEMS.filter(item => !next[item.key]).map(i => i.paramKey);
        push(p => {
            if (hiddenKeys.length > 0) p.set('hide', hiddenKeys.join(','));
            else p.delete('hide');
        });
    };

    const last30 = isoDaysAgo(30);
    const last90 = isoDaysAgo(90);
    const isLast30 = activityFrom === last30.from && activityTo === last30.to && Boolean(searchParams.get('from'));
    const isLast90 = activityFrom === last90.from && activityTo === last90.to && Boolean(searchParams.get('from'));

    return (
        <div className="relative overflow-visible rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] print:hidden">
            {/* Row 1: Primary document & export controls */}
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                {/* Document toggle */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <ViewTab
                        active={view === 'team'}
                        onClick={() => push(p => { p.set('view', 'team'); p.delete('member'); })}
                    >
                        Team report
                    </ViewTab>
                    <ViewTab
                        active={view === 'members'}
                        onClick={() => push(p => p.set('view', 'members'))}
                    >
                        Individual sheets
                    </ViewTab>
                </div>

                {/* Member selector */}
                <CheckboxFilter
                    title="Member"
                    mode="single"
                    emptyLabel="Everyone"
                    options={memberOptions(members)}
                    selected={selectedMemberId ? [selectedMemberId] : []}
                    onChange={values => push(p => {
                        p.set('view', 'members');
                        if (values[0]) p.set('member', values[0]);
                        else p.delete('member');
                    })}
                />

                {/* Right-aligned print options + PDF CTA */}
                <div className="ml-auto flex flex-wrap items-center gap-2.5">
                    <span className="text-[13px] font-medium text-slate-500 tabular-nums">
                        {sheetCount} {sheetCount === 1 ? 'sheet' : 'sheets'}
                    </span>

                    {/* Sections to include in PDF popover */}
                    <div ref={sectionsRef} className="relative">
                        <button
                            type="button"
                            onClick={() => setSectionsOpen(prev => !prev)}
                            aria-expanded={sectionsOpen}
                            className={cn(
                                'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors duration-150',
                                hiddenCount > 0 || sectionsOpen
                                    ? 'border-blue-200 bg-blue-50 text-[var(--brand)]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                            )}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            <span>Sections</span>
                            {hiddenCount > 0 && (
                                <span className="rounded-full bg-[var(--brand)] px-1.5 py-0.25 text-[10.5px] font-bold text-white tabular-nums">
                                    {SECTION_ITEMS.length - hiddenCount}/{SECTION_ITEMS.length}
                                </span>
                            )}
                        </button>

                        {sectionsOpen && (
                            <div className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                                    <span className="text-xs font-bold text-slate-900">
                                        Include in report &amp; PDF
                                    </span>
                                    {hiddenCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => push(p => p.delete('hide'))}
                                            className="cursor-pointer text-[11px] font-semibold text-[var(--brand)] hover:underline"
                                        >
                                            Show all
                                        </button>
                                    )}
                                </div>
                                <div className="space-y-1">
                                    {SECTION_ITEMS.map(item => {
                                        const checked = sections[item.key];
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={() => toggleSection(item.key)}
                                                className="flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50"
                                            >
                                                <span
                                                    className={cn(
                                                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                                                        checked
                                                            ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                                                            : 'border-slate-300 bg-white',
                                                    )}
                                                >
                                                    {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block text-[13px] font-semibold text-slate-800">
                                                        {item.label}
                                                    </span>
                                                    <span className="block text-[11.5px] text-slate-500">
                                                        {item.hint}
                                                    </span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    <Button
                        type="button"
                        onClick={() => window.print()}
                        disabled={sheetCount === 0 || isPending || isDirty}
                        title="Choose “Save as PDF”, and turn off “Headers and footers” in the dialog"
                    >
                        <Printer className="mr-1.5 h-4 w-4" />
                        Print / Save as PDF
                    </Button>
                </div>
            </div>

            {/* Row 2: Clean Scope + Period bar */}
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
                <div
                    className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5"
                    title="By completion date credits work delivered or approved in the selected dates regardless of course term. By course term audits courses assigned to specific terms."
                >
                    <ViewTab
                        compact
                        active={scope === 'activity'}
                        onClick={() => push(p => p.set('scope', 'activity'))}
                    >
                        By completion date
                    </ViewTab>
                    <ViewTab
                        compact
                        active={scope === 'term'}
                        onClick={() => push(p => p.set('scope', 'term'))}
                    >
                        By course term
                    </ViewTab>
                </div>

                <span aria-hidden className="hidden h-4 w-px bg-slate-200 sm:block" />

                {scope === 'term' ? (
                    <CheckboxFilter
                        title="Terms"
                        options={terms.map(t => ({
                            value: String(t.id),
                            label: t.name,
                            group: t.yearName ?? undefined,
                        }))}
                        selected={draftTerms}
                        onChange={setDraftTerms}
                        onOpenChange={handleTermsOpenChange}
                    />
                ) : (
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-0.5">
                            {years.map(y => {
                                const active =
                                    selectedYearCode === y.code &&
                                    !searchParams.get('from') &&
                                    !searchParams.get('to');
                                return (
                                    <button
                                        key={y.id}
                                        type="button"
                                        onClick={() => push(p => {
                                            p.set('scope', 'activity');
                                            p.set('year', y.code);
                                            p.delete('from');
                                            p.delete('to');
                                        })}
                                        className={cn(
                                            'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                            active
                                                ? 'bg-slate-900 text-white'
                                                : 'text-slate-600 hover:text-slate-900',
                                        )}
                                    >
                                        {y.name}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                onClick={() => push(p => {
                                    p.set('scope', 'activity');
                                    p.set('from', last30.from);
                                    p.set('to', last30.to);
                                })}
                                className={cn(
                                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                    isLast30
                                        ? 'bg-slate-900 text-white'
                                        : 'text-slate-600 hover:text-slate-900',
                                )}
                            >
                                Last 30d
                            </button>
                            <button
                                type="button"
                                onClick={() => push(p => {
                                    p.set('scope', 'activity');
                                    p.set('from', last90.from);
                                    p.set('to', last90.to);
                                })}
                                className={cn(
                                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                    isLast90
                                        ? 'bg-slate-900 text-white'
                                        : 'text-slate-600 hover:text-slate-900',
                                )}
                            >
                                Last 90d
                            </button>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                            <input
                                type="date"
                                aria-label="Activity period start date"
                                value={activityFrom}
                                onChange={e => push(p => {
                                    p.set('scope', 'activity');
                                    if (e.target.value) p.set('from', e.target.value);
                                    else p.delete('from');
                                    if (activityTo && !p.get('to')) p.set('to', activityTo);
                                })}
                                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[var(--brand)] focus:outline-none"
                            />
                            <span className="text-slate-400">–</span>
                            <input
                                type="date"
                                aria-label="Activity period end date"
                                value={activityTo}
                                onChange={e => push(p => {
                                    p.set('scope', 'activity');
                                    if (activityFrom && !p.get('from')) p.set('from', activityFrom);
                                    if (e.target.value) p.set('to', e.target.value);
                                    else p.delete('to');
                                })}
                                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[var(--brand)] focus:outline-none"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Subtle loading progress hairline */}
            <div className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden rounded-b-2xl">
                {isPending && <div className="h-full w-full animate-pulse bg-[var(--brand)]" />}
            </div>
        </div>
    );
}

function ViewTab({
    active,
    compact = false,
    onClick,
    children,
}: {
    active: boolean;
    compact?: boolean;
    onClick: () => void;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                'cursor-pointer rounded-md font-medium transition-colors duration-150',
                compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13.5px]',
                active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900',
            )}
        >
            {children}
        </button>
    );
}

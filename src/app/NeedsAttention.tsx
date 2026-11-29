// src/app/NeedsAttention.tsx
//
// Adaptive triage panel: only gives column width to categories that currently need action.
// Zero-count checks collapse into quiet green confirmations in the header bar so active
// columns (Overdue, Waiting on lecturer review, Ready to close) never get squeezed.
"use client";

import { useState } from "react";
import Link from "next/link";
import {
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Hourglass,
    UserX,
} from "lucide-react";
import { InfoNote } from "@/components/insight/primitives";
import {
    FlowVisual,
    InfoFrame,
    InfoTag,
    ScopeVisual,
} from "@/components/insight/InfoVisuals";
import { OutOfYearPill, type OutOfYearTerm } from "@/components/insight/OutOfYearPill";
import { STATUS } from "@/components/insight/tokens";
import { cn } from "@/lib/utils";

export type OverdueItem = {
    projectId: number;
    courseName: string;
    daysLate: number;
    remaining: number;
    overdueItemCount?: number;
    isPerItemDeadline?: boolean;
    outOfYearTerm: OutOfYearTerm | null;
};

export type ReadyToCloseItem = {
    projectId: number;
    courseName: string;
    totalItems: number;
    outOfYearTerm: OutOfYearTerm | null;
};

export type ReviewGroup = {
    projectId: number;
    courseName: string;
    videoCount: number;
    longestWait: number | null;
    undatedCount: number;
};

export type UnassignedItem = { projectId: number; courseName: string; count: number };

type Props = {
    overdue: OverdueItem[];
    inReview: ReviewGroup[];
    unassigned: UnassignedItem[];
    readyToClose?: ReadyToCloseItem[];
    reviewVideoCount: number;
    reviewUndated: number;
    inheritedEditorVideos: number;
};

type MetricBadgeTone = "critical" | "warning" | "serious" | "good";

const METRIC_BADGE_CLASS: Record<MetricBadgeTone, string> = {
    critical: "border-rose-200/95 bg-white text-[#b91c1c] shadow-2xs",
    warning: "border-amber-200/95 bg-white text-[#9a5b00] shadow-2xs",
    serious: "border-orange-200/95 bg-white text-orange-800 shadow-2xs",
    good: "border-emerald-200/95 bg-white text-emerald-700 shadow-2xs",
};

const COLUMN_TONE_STYLES: Record<
    MetricBadgeTone,
    {
        card: string;
        headerBorder: string;
        countPill: string;
        rowHover: string;
    }
> = {
    critical: {
        card: "border-rose-200/90 bg-rose-50/55",
        headerBorder: "border-rose-200/75",
        countPill: "bg-rose-100/90 text-[#b91c1c] ring-1 ring-rose-200/80",
        rowHover: "hover:bg-white/90 hover:shadow-[0_1px_2px_rgba(15,23,42,0.05)]",
    },
    warning: {
        card: "border-amber-200/90 bg-amber-50/55",
        headerBorder: "border-amber-200/75",
        countPill: "bg-amber-100/90 text-[#9a5b00] ring-1 ring-amber-200/85",
        rowHover: "hover:bg-white/90 hover:shadow-[0_1px_2px_rgba(15,23,42,0.05)]",
    },
    serious: {
        card: "border-orange-200/90 bg-orange-50/55",
        headerBorder: "border-orange-200/75",
        countPill: "bg-orange-100/90 text-orange-800 ring-1 ring-orange-200/85",
        rowHover: "hover:bg-white/90 hover:shadow-[0_1px_2px_rgba(15,23,42,0.05)]",
    },
    good: {
        card: "border-emerald-200/90 bg-emerald-50/55",
        headerBorder: "border-emerald-200/75",
        countPill: "bg-emerald-100/90 text-emerald-800 ring-1 ring-emerald-200/85",
        rowHover: "hover:bg-white/90 hover:shadow-[0_1px_2px_rgba(15,23,42,0.05)]",
    },
};

type Row = {
    key: string;
    href: string;
    metric: string;
    metricHint?: string;
    title: string;
    detail?: string;
    badge?: React.ReactNode;
};

type ColumnSpec = {
    id: string;
    icon: React.ReactNode;
    title: string;
    count: number;
    countUnit: string;
    tone: string;
    badgeTone: MetricBadgeTone;
    note?: React.ReactNode;
    noteLabel?: string;
    rows: Row[];
};

const PREVIEW_COUNT = 3;

function ActionColumn({
    spec,
    className,
}: {
    spec: ColumnSpec;
    className?: string;
}) {
    const [expanded, setExpanded] = useState(false);
    const visible = expanded ? spec.rows : spec.rows.slice(0, PREVIEW_COUNT);
    const hidden = spec.rows.length - visible.length;
    const tone = COLUMN_TONE_STYLES[spec.badgeTone];

    return (
        <div
            className={cn(
                "group/col flex min-w-0 flex-col rounded-xl border p-3.5",
                tone.card,
                className,
            )}
        >
            <div className={cn("flex items-center justify-between gap-2 border-b pb-2.5", tone.headerBorder)}>
                <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0" style={{ color: spec.tone }}>
                        {spec.icon}
                    </span>
                    <h4 className="truncate text-[13px] font-semibold text-slate-900">
                        {spec.title}
                    </h4>
                    {spec.note && (
                        <InfoNote
                            note={spec.note}
                            ariaLabel={spec.noteLabel}
                            className="opacity-60 transition-opacity duration-150 group-hover/col:opacity-100 focus:opacity-100"
                        />
                    )}
                </div>
                <span
                    className={cn(
                        "shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold tabular-nums",
                        tone.countPill,
                    )}
                >
                    {spec.count}{" "}
                    <span className="font-medium">
                        {spec.countUnit}
                        {spec.count === 1 ? "" : "s"}
                    </span>
                </span>
            </div>

            <div className="mt-2 space-y-1">
                {visible.map(row => (
                    <Link
                        key={row.key}
                        href={row.href}
                        title={`${row.title}${row.detail ? ` — ${row.detail}` : ""}`}
                        className={cn(
                            "-mx-1.5 flex items-start gap-2.5 rounded-lg px-2 py-1.5 transition-all duration-150",
                            tone.rowHover,
                        )}
                    >
                        <span
                            title={row.metricHint}
                            className={cn(
                                "mt-0.5 inline-flex min-w-[3.25rem] shrink-0 items-center justify-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums",
                                METRIC_BADGE_CLASS[spec.badgeTone],
                            )}
                        >
                            {row.metric}
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                                <span className="truncate text-[13px] font-medium leading-snug text-slate-900">
                                    {row.title}
                                </span>
                                {row.badge}
                            </span>
                            {row.detail && (
                                <span className="mt-0.5 block truncate text-[11.5px] leading-snug text-slate-600">
                                    {row.detail}
                                </span>
                            )}
                        </span>
                    </Link>
                ))}

                {(hidden > 0 || expanded) && (
                    <button
                        type="button"
                        onClick={() => setExpanded(v => !v)}
                        className="-mx-1.5 cursor-pointer rounded-lg px-2 py-1 text-[12px] font-semibold text-[color:var(--brand-ink)] transition-colors duration-150 hover:bg-white/80"
                    >
                        {expanded ? "Show fewer" : `Show all ${spec.rows.length}`}
                    </button>
                )}
            </div>
        </div>
    );
}

export default function NeedsAttention({
    overdue,
    inReview,
    unassigned,
    readyToClose = [],
    reviewVideoCount,
    reviewUndated,
    inheritedEditorVideos,
}: Props) {
    const [collapsed, setCollapsed] = useState(false);

    const unassignedTotal = unassigned.reduce((sum, u) => sum + u.count, 0);
    const nothingToDo =
        overdue.length === 0 &&
        inReview.length === 0 &&
        unassigned.length === 0 &&
        readyToClose.length === 0;

    const overdueRows: Row[] = overdue.map(item => {
        const count = item.overdueItemCount ?? 0;
        const detail =
            count > 0
                ? `${count} ${count === 1 ? "item" : "items"} past due${item.isPerItemDeadline ? " (custom date)" : ""}`
                : item.remaining > 0
                    ? `${item.remaining} still in progress`
                    : "past project deadline";
        return {
            key: String(item.projectId),
            href: `/projects/${item.projectId}`,
            metric: `${item.daysLate}d`,
            metricHint: `${item.daysLate} days past the earliest overdue deadline`,
            title: item.courseName,
            detail,
            badge: item.outOfYearTerm ? <OutOfYearPill value={item.outOfYearTerm} /> : undefined,
        };
    });

    const reviewRows: Row[] = inReview.map(group => ({
        key: String(group.projectId),
        href: `/projects/${group.projectId}`,
        metric: `${group.videoCount} vid`,
        metricHint: `${group.videoCount} ${group.videoCount === 1 ? "video" : "videos"} waiting on this lecturer`,
        title: group.courseName,
        detail:
            group.longestWait != null
                ? `longest wait ${group.longestWait}d${group.undatedCount > 0 ? ` · ${group.undatedCount} undated` : ""}`
                : "sent date unknown",
    }));

    const unassignedRows: Row[] = unassigned.map(item => ({
        key: String(item.projectId),
        href: `/projects/${item.projectId}`,
        metric: `${item.count} vid`,
        metricHint: `${item.count} ${item.count === 1 ? "video" : "videos"} with no editor`,
        title: item.courseName,
        detail: "Assign a main editor on each video",
    }));

    const readyRows: Row[] = readyToClose.map(item => ({
        key: String(item.projectId),
        href: `/projects/${item.projectId}`,
        metric: `${item.totalItems}/${item.totalItems}`,
        metricHint: `All ${item.totalItems} videos approved`,
        title: item.courseName,
        detail: "Send feedback link or mark Done",
        badge: item.outOfYearTerm ? <OutOfYearPill value={item.outOfYearTerm} /> : undefined,
    }));

    const activeColumns: ColumnSpec[] = [];

    if (overdue.length > 0) {
        activeColumns.push({
            id: "overdue",
            icon: <AlertTriangle className="h-4 w-4" />,
            title: "Overdue",
            count: overdue.length,
            countUnit: "project",
            tone: STATUS.critical,
            badgeTone: "critical",
            rows: overdueRows,
            noteLabel: "What counts as Overdue",
            note: (
                <InfoFrame title="Past deadline & team-owed">
                    <ScopeVisual
                        include={[
                            { label: "Requested", tone: "rose" },
                            { label: "Taping", tone: "rose" },
                            { label: "Editing", tone: "rose" },
                        ]}
                        exclude={[
                            { label: "In Review", tone: "muted" },
                            { label: "100% Approved", tone: "muted" },
                        ]}
                    />
                </InfoFrame>
            ),
        });
    }

    if (inReview.length > 0) {
        activeColumns.push({
            id: "review",
            icon: <Hourglass className="h-4 w-4" />,
            title: "Waiting on lecturer review",
            count: reviewVideoCount,
            countUnit: "video",
            tone: STATUS.warning,
            badgeTone: "warning",
            rows: reviewRows,
            noteLabel: "What is Waiting on lecturer review",
            note: (
                <InfoFrame title="Review hand-off">
                    <FlowVisual
                        steps={[
                            { label: "DCS Done", tone: "slate" },
                            { label: "With Lecturer", tone: "amber" },
                            { label: "By Course", tone: "blue" },
                        ]}
                    />
                    {reviewUndated > 0 && (
                        <InfoTag tone="amber">
                            {reviewUndated} {reviewUndated === 1 ? "video" : "videos"} sent before delivery dates were tracked
                        </InfoTag>
                    )}
                </InfoFrame>
            ),
        });
    }

    if (unassignedTotal > 0) {
        activeColumns.push({
            id: "unassigned",
            icon: <UserX className="h-4 w-4" />,
            title: "No video editor",
            count: unassignedTotal,
            countUnit: "video",
            tone: STATUS.serious,
            badgeTone: "serious",
            rows: unassignedRows,
            noteLabel: "Unassigned videos",
            note: (
                <InfoFrame title="Missing editor">
                    <FlowVisual
                        steps={[
                            { label: "Video", tone: "slate" },
                            { label: "No editor set", tone: "orange" },
                        ]}
                    />
                    {inheritedEditorVideos > 0 && (
                        <InfoTag tone="slate">
                            {inheritedEditorVideos} other {inheritedEditorVideos === 1 ? "video inherits" : "videos inherit"} the project’s lead editor
                        </InfoTag>
                    )}
                </InfoFrame>
            ),
        });
    }

    // Promote Ready to close into a full column whenever there are fewer than 3 other active
    // columns — otherwise keep it as a compact footer strip so we never squeeze 4 narrow columns.
    const promoteReadyToColumn = readyToClose.length > 0 && activeColumns.length < 3;
    if (promoteReadyToColumn) {
        activeColumns.push({
            id: "ready",
            icon: <CheckCircle2 className="h-4 w-4" />,
            title: "Ready to close",
            count: readyToClose.length,
            countUnit: "project",
            tone: STATUS.good,
            badgeTone: "good",
            rows: readyRows,
            noteLabel: "What is Ready to close",
            note: (
                <InfoFrame title="Final step">
                    <FlowVisual
                        steps={[
                            { label: "All videos ✓", tone: "emerald" },
                            { label: "Send feedback", tone: "blue" },
                            { label: "Mark Done", tone: "emerald" },
                        ]}
                    />
                </InfoFrame>
            ),
        });
    }

    // Quiet green status confirmations for zero-count checks (shown in header instead of empty columns)
    const clearChecks: string[] = [];
    if (!nothingToDo) {
        if (overdue.length === 0) clearChecks.push("No overdue");
        if (unassignedTotal === 0) clearChecks.push("All videos assigned");
    }

    const gridClass =
        activeColumns.length === 1
            ? "grid-cols-1"
            : activeColumns.length === 2
                ? "grid-cols-1 md:grid-cols-2"
                : "grid-cols-1 md:grid-cols-3";

    return (
        <section
            aria-label="Needs attention"
            className="group/panel overflow-hidden rounded-2xl border border-slate-200/95 bg-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.05)]"
        >
            {/* Slim triage header bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/85 bg-slate-100/75 px-5 py-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900">
                        Needs attention
                    </h2>
                    <InfoNote
                        ariaLabel="Projects included in Needs attention"
                        note={
                            <InfoFrame title="Projects checked">
                                <ScopeVisual
                                    include={[{ label: "Ongoing", tone: "blue" }]}
                                    exclude={[
                                        { label: "Completed", tone: "muted" },
                                        { label: "Pending", tone: "muted" },
                                        { label: "Cancelled", tone: "muted" },
                                    ]}
                                />
                            </InfoFrame>
                        }
                        className="opacity-60 transition-opacity duration-150 group-hover/panel:opacity-100 focus:opacity-100"
                    />

                    {nothingToDo ? (
                        <span
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[12px] font-medium"
                            style={{ color: STATUS.good }}
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            All clear — nothing overdue, in review, or unassigned
                        </span>
                    ) : collapsed ? (
                        <span className="text-[12.5px] tabular-nums text-slate-600">
                            {overdue.length} overdue · {reviewVideoCount} in review
                            {unassignedTotal > 0 && ` · ${unassignedTotal} unassigned`}
                            {readyToClose.length > 0 && ` · ${readyToClose.length} ready to close`}
                        </span>
                    ) : (
                        clearChecks.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                                {clearChecks.map(label => (
                                    <span
                                        key={label}
                                        className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-emerald-50 px-2.5 py-0.5 text-[11.5px] font-medium text-emerald-700"
                                    >
                                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                        {label}
                                    </span>
                                ))}
                            </div>
                        )
                    )}
                </div>

                {!nothingToDo && (
                    <button
                        type="button"
                        onClick={() => setCollapsed(v => !v)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-200/70 hover:text-slate-900"
                    >
                        {collapsed ? (
                            <>
                                Expand
                                <ChevronDown className="h-3.5 w-3.5" />
                            </>
                        ) : (
                            <>
                                Minimize
                                <ChevronUp className="h-3.5 w-3.5" />
                            </>
                        )}
                    </button>
                )}
            </div>

            {!collapsed && !nothingToDo && (
                <div className="p-4">
                    <div className={cn("grid gap-3.5", gridClass)}>
                        {activeColumns.map(spec => (
                            <ActionColumn
                                key={spec.id}
                                spec={spec}
                            />
                        ))}
                    </div>

                    {/* Fallback footer strip only when all 3 other categories are active simultaneously */}
                    {readyToClose.length > 0 && !promoteReadyToColumn && (
                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5 text-[12.5px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                Ready to close ({readyToClose.length})
                            </span>
                            <span className="text-slate-500">
                                All videos approved; send feedback link or mark Done:
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {readyToClose.map(item => (
                                    <Link
                                        key={item.projectId}
                                        href={`/projects/${item.projectId}`}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-0.5 text-[12px] font-medium text-emerald-800 transition-colors duration-150 hover:border-emerald-300 hover:bg-emerald-100"
                                    >
                                        <span className="max-w-[14rem] truncate">{item.courseName}</span>
                                        <span className="text-[11px] tabular-nums text-emerald-700/80">
                                            {item.totalItems}/{item.totalItems}
                                        </span>
                                        {item.outOfYearTerm && <OutOfYearPill value={item.outOfYearTerm} />}
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

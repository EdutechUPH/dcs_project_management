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
    critical: "border-rose-200/90 bg-rose-50 text-[#b32f2f]",
    warning: "border-amber-200/90 bg-amber-50 text-[#9a6300]",
    serious: "border-orange-200/90 bg-orange-50 text-orange-800",
    good: "border-emerald-200/90 bg-emerald-50 text-emerald-700",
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
    note?: string;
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

    return (
        <div className={cn("group/col min-w-0", className)}>
            <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0" style={{ color: spec.tone }}>
                        {spec.icon}
                    </span>
                    <h4 className="truncate text-[13px] font-semibold text-slate-800">
                        {spec.title}
                    </h4>
                    {spec.note && (
                        <InfoNote
                            note={spec.note}
                            className="opacity-45 transition-opacity duration-150 group-hover/col:opacity-100 focus:opacity-100"
                        />
                    )}
                </div>
                <span
                    className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums"
                    style={{ color: spec.tone }}
                >
                    {spec.count}{" "}
                    <span className="text-[12px] font-medium">
                        {spec.countUnit}
                        {spec.count === 1 ? "" : "s"}
                    </span>
                </span>
            </div>

            <div className="mt-2.5 space-y-1">
                {visible.map(row => (
                    <Link
                        key={row.key}
                        href={row.href}
                        title={`${row.title}${row.detail ? ` — ${row.detail}` : ""}`}
                        className="-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-slate-100/80"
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
                                <span className="truncate text-[13px] font-medium leading-snug text-slate-800">
                                    {row.title}
                                </span>
                                {row.badge}
                            </span>
                            {row.detail && (
                                <span className="mt-0.5 block truncate text-[11.5px] leading-snug text-slate-500">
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
                        className="-mx-2 cursor-pointer rounded-lg px-2 py-1 text-[12px] font-medium text-[color:var(--brand-ink)] transition-colors duration-150 hover:bg-[var(--brand-soft)]"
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
            note: "Ongoing projects with unfinished team-owed work past its deadline. Videos already sent to a lecturer for review or 100% approved are not counted as overdue.",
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
            note:
                reviewUndated > 0
                    ? `Videos handed to a lecturer and not yet approved or sent back, grouped by course. ${reviewUndated} ${reviewUndated === 1 ? "video was" : "videos were"} handed off before delivery dates were tracked.`
                    : "Videos handed to a lecturer and not yet approved or sent back, grouped by course.",
        });
    }

    if (unassignedTotal > 0) {
        activeColumns.push({
            id: "unassigned",
            icon: <UserX className="h-4 w-4" />,
            title: "No main editor",
            count: unassignedTotal,
            countUnit: "video",
            tone: STATUS.serious,
            badgeTone: "serious",
            rows: unassignedRows,
            note:
                inheritedEditorVideos > 0
                    ? `Separately, ${inheritedEditorVideos} ${inheritedEditorVideos === 1 ? "video uses" : "videos use"} the project's main editor rather than naming one per video.`
                    : undefined,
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
            note: "Every video in these courses is approved. Send the lecturer feedback form or mark the project Done.",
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
                ? "grid-cols-1 md:grid-cols-2 md:divide-x md:divide-slate-200/80"
                : "grid-cols-1 md:grid-cols-3 md:divide-x md:divide-slate-200/80";

    return (
        <section
            aria-label="Needs attention"
            className="group/panel overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
            {/* Slim triage header bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900">
                        Needs attention
                    </h2>
                    <InfoNote
                        note="Ongoing projects only. Completed, pending, and cancelled work is excluded."
                        className="opacity-45 transition-opacity duration-150 group-hover/panel:opacity-100 focus:opacity-100"
                    />

                    {nothingToDo ? (
                        <span
                            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium"
                            style={{ color: STATUS.good }}
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            All clear — nothing overdue, in review, or unassigned
                        </span>
                    ) : collapsed ? (
                        <span className="text-[12.5px] tabular-nums text-slate-500">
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
                                        className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-700"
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
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-800"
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
                <div className="px-5 py-4">
                    <div className={cn("grid gap-6 md:gap-0", gridClass)}>
                        {activeColumns.map((spec, idx) => (
                            <ActionColumn
                                key={spec.id}
                                spec={spec}
                                className={cn(
                                    idx === 0 && activeColumns.length > 1 && "md:pr-6",
                                    idx > 0 && idx < activeColumns.length - 1 && "md:px-6",
                                    idx === activeColumns.length - 1 && activeColumns.length > 1 && "md:pl-6",
                                )}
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

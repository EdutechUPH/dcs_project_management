// src/app/projects/data-table/ExpandedRow.tsx
"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { ArrowRight, Clapperboard, ExternalLink, Languages, Layers, Subtitles } from "lucide-react"
import { Video, Project, ProjectDeliverable } from "@/lib/types"
import { StatusBadge } from "@/components/insight/StatusBadge"
import { OutOfYearPill } from "@/components/insight/OutOfYearPill"
import { deadlineFor, daysUntil, deadlineLabel, formatDateShort, hasOwnDeadline } from "@/lib/dates"
import { cn } from "@/lib/utils"

type VideoFilter = "all" | "remaining" | "done"

export function ExpandedRow({ project }: { project: Project }) {
    const [filter, setFilter] = useState<VideoFilter>("all")

    // Same ordering as the project detail page, so items sit in the same position on both.
    const sortedVideos = useMemo(
        () => [...(project.videos ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
        [project.videos],
    )
    const sortedDeliverables = useMemo(
        () =>
            [...(project.project_deliverables ?? [])].sort(
                (a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id,
            ),
        [project.project_deliverables],
    )

    const assigneeNameById = useMemo(() => {
        const map = new Map<string, string>()
        for (const a of project.project_assignments ?? []) {
            if (a.profiles?.id && a.profiles?.full_name) {
                map.set(a.profiles.id, a.profiles.full_name)
            }
        }
        return map
    }, [project.project_assignments])

    const totalItems = sortedVideos.length + sortedDeliverables.length

    if (totalItems === 0) {
        return (
            <div className="border-t border-slate-200/80 border-l-[3px] border-l-[var(--brand)]/60 bg-[#f6f8fb] px-6 py-5 text-center text-sm text-slate-500">
                No videos or deliverables logged in this project yet.
            </div>
        )
    }

    const doneCount =
        sortedVideos.filter(v => v.status === "Done").length +
        sortedDeliverables.filter(d => d.status === "Done").length
    const remainingCount = totalItems - doneCount
    const showFilterPills = doneCount > 0 && remainingCount > 0

    const visibleVideos = sortedVideos.filter(v => {
        if (filter === "remaining") return v.status !== "Done"
        if (filter === "done") return v.status === "Done"
        return true
    })
    const visibleDeliverables = sortedDeliverables.filter(d => {
        if (filter === "remaining") return d.status !== "Done"
        if (filter === "done") return d.status === "Done"
        return true
    })
    const deliverablesOnly = sortedVideos.length === 0 && sortedDeliverables.length > 0

    return (
        <div
            className={cn(
                "border-t border-slate-200/80 border-l-[3px] bg-[#f6f8fb] px-4 py-4 sm:px-6",
                deliverablesOnly ? "border-l-violet-500/70" : "border-l-[var(--brand)]/70",
            )}
        >
            {/* Header bar */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    <h4 className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900">
                        {deliverablesOnly ? (
                            <Layers className="h-4 w-4 text-violet-500" />
                        ) : (
                            <Clapperboard className="h-4 w-4 text-slate-400" />
                        )}
                        {deliverablesOnly
                            ? "Deliverables"
                            : sortedDeliverables.length > 0
                                ? "Videos & Deliverables"
                                : "Videos"}
                    </h4>
                    <span className="text-[12.5px] tabular-nums text-slate-500">
                        {doneCount} of {totalItems} completed
                    </span>
                    {project.outOfYearTerm && <OutOfYearPill value={project.outOfYearTerm} />}

                    {showFilterPills && (
                        <div
                            role="group"
                            aria-label="Filter expanded items"
                            className="ml-1 inline-flex items-center rounded-lg border border-slate-200/90 bg-white p-0.5 text-[12px]"
                        >
                            {(
                                [
                                    { id: "all", label: "All", count: totalItems },
                                    { id: "remaining", label: "Remaining", count: remainingCount },
                                    { id: "done", label: "Done", count: doneCount },
                                ] as const
                            ).map(tab => {
                                const active = filter === tab.id
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setFilter(tab.id)}
                                        className={cn(
                                            "cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors duration-150",
                                            active
                                                ? "bg-[var(--brand-soft)] text-[color:var(--brand-ink)]"
                                                : "text-slate-500 hover:text-slate-900",
                                        )}
                                    >
                                        {tab.label}{" "}
                                        <span className="tabular-nums opacity-75">{tab.count}</span>
                                    </button>
                                )
                            })}
                        </div>
                    )}
                </div>

                <Link
                    href={`/projects/${project.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] font-medium text-slate-700 shadow-2xs transition-colors duration-150 hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                >
                    Open project
                    <ArrowRight className="h-3.5 w-3.5" />
                </Link>
            </div>

            <div className="space-y-3">
                {/* Deliverables table (when present) */}
                {visibleDeliverables.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <table className="w-full min-w-[46rem] text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 bg-violet-50/50 text-left">
                                    <th className="w-11 py-2.5 pl-4 pr-2 text-[12px] font-medium text-slate-400">
                                        #
                                    </th>
                                    <th className="px-3 py-2.5 text-[12px] font-medium text-slate-500">
                                        Deliverable
                                    </th>
                                    <th className="px-3 py-2.5 text-[12px] font-medium text-slate-500">
                                        Status
                                    </th>
                                    <th className="px-3 py-2.5 text-[12px] font-medium text-slate-500">
                                        Owner
                                    </th>
                                    <th className="px-3 py-2.5 text-[12px] font-medium text-slate-500">
                                        Deadline
                                    </th>
                                    <th className="py-2.5 pl-3 pr-4 text-[12px] font-medium text-slate-500">
                                        Delivered
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/80">
                                {visibleDeliverables.map(item => {
                                    const index =
                                        sortedDeliverables.findIndex(d => d.id === item.id) + 1
                                    return (
                                        <DeliverableRow
                                            key={item.id}
                                            index={index}
                                            item={item}
                                            project={project}
                                            ownerName={
                                                item.assignee_id
                                                    ? assigneeNameById.get(item.assignee_id) ?? null
                                                    : null
                                            }
                                        />
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Videos table (when present) */}
                {visibleVideos.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        <table className="w-full min-w-[46rem] text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50/90 text-left">
                                    <th className="w-11 py-2.5 pl-4 pr-2 text-[12px] font-medium text-slate-400">
                                        #
                                    </th>
                                    <th className="px-3 py-2.5 text-[12px] font-medium text-slate-500">
                                        Video
                                    </th>
                                    <th className="px-3 py-2.5 text-[12px] font-medium text-slate-500">
                                        Status
                                    </th>
                                    <th className="px-3 py-2.5 text-[12px] font-medium text-slate-500">
                                        Editor
                                    </th>
                                    <th className="px-3 py-2.5 text-[12px] font-medium text-slate-500">
                                        Deadline
                                    </th>
                                    <th className="py-2.5 pl-3 pr-4 text-[12px] font-medium text-slate-500">
                                        Delivered
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/80">
                                {visibleVideos.map(video => {
                                    const index = sortedVideos.findIndex(v => v.id === video.id) + 1
                                    return (
                                        <VideoRow
                                            key={video.id}
                                            index={index}
                                            video={video}
                                            project={project}
                                        />
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    )
}

function DeliverableRow({
    index,
    item,
    project,
    ownerName,
}: {
    index: number
    item: ProjectDeliverable
    project: Project
    ownerName: string | null
}) {
    const isDone = item.status === "Done"
    const isReview = item.status === "Review"
    const deadline = deadlineFor(item, project)
    const ownDeadline = hasOwnDeadline(item)
    const remaining = isDone || isReview ? null : daysUntil(deadline)
    const isLate = remaining != null && remaining < 0

    return (
        <tr
            className={cn(
                "transition-colors duration-150",
                isLate
                    ? "bg-rose-50/75 hover:bg-rose-50"
                    : "even:bg-slate-50/45 hover:bg-violet-50/30",
                isDone && "text-slate-600",
            )}
        >
            <td
                className={cn(
                    "py-3 pl-4 pr-2 align-top text-[12px] font-medium tabular-nums",
                    isLate ? "text-[#b32f2f] shadow-[inset_3px_0_0_#d94848]" : "text-slate-400",
                )}
            >
                {String(index).padStart(2, "0")}
            </td>
            <td className="max-w-[23rem] px-3 py-3 align-top">
                <div className="flex items-center gap-2">
                    <span
                        className={cn(
                            "truncate text-[13.5px] leading-snug",
                            isDone ? "font-medium text-slate-700" : "font-semibold text-slate-900",
                        )}
                        title={item.title}
                    >
                        {item.title}
                    </span>
                    {item.asset_url && (
                        <a
                            href={item.asset_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            title="Open asset link"
                            className="shrink-0 text-[color:var(--brand)] hover:opacity-80"
                        >
                            <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                    )}
                </div>
                {item.deliverable_type && (
                    <div className="mt-1">
                        <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.25 text-[11px] font-medium text-violet-700">
                            {item.deliverable_type}
                        </span>
                    </div>
                )}
            </td>
            <td className="whitespace-nowrap px-3 py-3 align-top">
                <StatusBadge status={item.status} />
            </td>
            <td className="px-3 py-3 align-top text-[13px] text-slate-700">
                {ownerName ?? <span className="text-[12px] italic text-slate-400">From project</span>}
            </td>
            <td className="whitespace-nowrap px-3 py-3 align-top">
                {deadline ? (
                    <>
                        <div className="text-[13px] text-slate-700">
                            {formatDateShort(deadline)}
                            {!ownDeadline && (
                                <span className="ml-1 text-[11.5px] text-slate-400">(project)</span>
                            )}
                        </div>
                        {isReview ? (
                            <div className="mt-0.5 text-[11.5px] font-medium text-blue-700">
                                In review
                            </div>
                        ) : remaining != null ? (
                            <div
                                className={cn(
                                    "mt-0.5 text-[11.5px] font-medium",
                                    remaining < 0
                                        ? "text-[#b32f2f]"
                                        : remaining <= 7
                                            ? "text-[#8a5a00]"
                                            : "text-slate-400",
                                )}
                            >
                                {deadlineLabel(remaining)}
                            </div>
                        ) : null}
                    </>
                ) : (
                    <span className="text-[12px] text-slate-400">No deadline</span>
                )}
            </td>
            <td className="whitespace-nowrap py-3 pl-3 pr-4 align-top text-[13px]">
                {item.delivered_at ? (
                    <span className="text-slate-700">{formatDateShort(item.delivered_at)}</span>
                ) : (
                    <span className="text-[12px] text-slate-300">—</span>
                )}
            </td>
        </tr>
    )
}

function VideoRow({
    index,
    video,
    project,
}: {
    index: number
    video: Video
    project: Project
}) {
    const isDone = video.status === "Done"
    const isReview = video.status === "Review"
    const deadline = deadlineFor(video, project)
    const ownDeadline = hasOwnDeadline(video)
    // Only team-owed videos (not Done and not waiting in lecturer Review) show overdue urgency.
    const remaining = isDone || isReview ? null : daysUntil(deadline)
    const isLate = remaining != null && remaining < 0

    const runtime =
        video.duration_minutes || video.duration_seconds
            ? `${video.duration_minutes ?? 0}m${video.duration_seconds ? ` ${video.duration_seconds}s` : ""}`
            : null

    const subtitleText = [
        video.has_english_subtitle && "EN",
        video.has_indonesian_subtitle && "ID",
    ]
        .filter(Boolean)
        .join("/")

    return (
        <tr
            className={cn(
                "transition-colors duration-150",
                isLate
                    ? "bg-rose-50/75 hover:bg-rose-50"
                    : "even:bg-slate-50/45 hover:bg-blue-50/30",
                isDone && "text-slate-600",
            )}
        >
            <td
                className={cn(
                    "py-3 pl-4 pr-2 align-top text-[12px] font-medium tabular-nums",
                    isLate
                        ? "text-[#b32f2f] shadow-[inset_3px_0_0_#d94848]"
                        : "text-slate-400",
                )}
            >
                {String(index).padStart(2, "0")}
            </td>

            <td className="max-w-[23rem] px-3 py-3 align-top">
                <div
                    className={cn(
                        "truncate text-[13.5px] leading-snug",
                        isDone ? "font-medium text-slate-700" : "font-semibold text-slate-900",
                    )}
                    title={video.title}
                >
                    {video.title}
                </div>
                {(runtime || video.language || subtitleText) && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-slate-500">
                        {runtime && <span className="tabular-nums">{runtime}</span>}
                        {video.language && (
                            <span
                                className="inline-flex items-center gap-1"
                                title={`Language: ${video.language}`}
                            >
                                <Languages className="h-3 w-3 text-slate-400" />
                                {video.language}
                            </span>
                        )}
                        {subtitleText && (
                            <span
                                className="inline-flex items-center gap-1"
                                title={[
                                    video.has_english_subtitle ? "English subtitles" : null,
                                    video.has_indonesian_subtitle ? "Indonesian subtitles" : null,
                                ]
                                    .filter(Boolean)
                                    .join(" · ")}
                            >
                                <Subtitles className="h-3 w-3 text-slate-400" />
                                {subtitleText}
                            </span>
                        )}
                    </div>
                )}
            </td>

            <td className="whitespace-nowrap px-3 py-3 align-top">
                <StatusBadge status={video.status} />
            </td>

            <td className="px-3 py-3 align-top text-[13px] text-slate-700">
                {video.profiles?.full_name ?? (
                    <span
                        className="text-[12px] italic text-slate-400"
                        title="No editor named on this video; the project's main editor stands in"
                    >
                        From project
                    </span>
                )}
            </td>

            <td className="whitespace-nowrap px-3 py-3 align-top">
                {deadline ? (
                    <>
                        <div className="text-[13px] text-slate-700">
                            {formatDateShort(deadline)}
                            {!ownDeadline && (
                                <span
                                    className="ml-1 text-[11.5px] text-slate-400"
                                    title="Inherited from the project — this video has no custom deadline"
                                >
                                    (project)
                                </span>
                            )}
                        </div>
                        {isReview ? (
                            <div className="mt-0.5 text-[11.5px] font-medium text-blue-700">
                                In lecturer review
                            </div>
                        ) : remaining != null ? (
                            <div
                                className={cn(
                                    "mt-0.5 text-[11.5px] font-medium",
                                    remaining < 0
                                        ? "text-[#b32f2f]"
                                        : remaining <= 7
                                            ? "text-[#8a5a00]"
                                            : "text-slate-400",
                                )}
                            >
                                {deadlineLabel(remaining)}
                            </div>
                        ) : null}
                    </>
                ) : (
                    <span className="text-[12px] text-slate-400">No deadline</span>
                )}
            </td>

            <td className="whitespace-nowrap py-3 pl-3 pr-4 align-top text-[13px]">
                {video.delivered_at ? (
                    <span className="text-slate-700">{formatDateShort(video.delivered_at)}</span>
                ) : isDone || isReview ? (
                    <span
                        className="cursor-help text-[12px] text-slate-400"
                        title="Handed over before the app started recording delivery dates"
                    >
                        —
                    </span>
                ) : (
                    <span className="text-[12px] text-slate-300">—</span>
                )}
            </td>
        </tr>
    )
}

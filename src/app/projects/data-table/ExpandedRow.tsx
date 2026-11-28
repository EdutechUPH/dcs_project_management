// src/app/projects/data-table/ExpandedRow.tsx
"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { ArrowRight, Clapperboard, Languages, Subtitles } from "lucide-react"
import { Video, Project } from "@/lib/types"
import { StatusBadge } from "@/components/insight/StatusBadge"
import { OutOfYearPill } from "@/components/insight/OutOfYearPill"
import { deadlineFor, daysUntil, deadlineLabel, formatDateShort, hasOwnDeadline } from "@/lib/dates"
import { cn } from "@/lib/utils"

type VideoFilter = "all" | "remaining" | "done"

export function ExpandedRow({ project }: { project: Project }) {
    const [filter, setFilter] = useState<VideoFilter>("all")

    // Same ordering as the project detail page, so a video sits in the same position on both.
    const sortedVideos = useMemo(
        () => [...(project.videos ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
        [project.videos],
    )

    if (sortedVideos.length === 0) {
        return (
            <div className="border-t border-slate-200/80 border-l-[3px] border-l-[var(--brand)]/60 bg-[#f6f8fb] px-6 py-5 text-center text-sm text-slate-500">
                No videos in this project yet.
            </div>
        )
    }

    const doneCount = sortedVideos.filter(v => v.status === "Done").length
    const remainingCount = sortedVideos.length - doneCount
    const showFilterPills = doneCount > 0 && remainingCount > 0

    const visibleVideos = sortedVideos.filter(v => {
        if (filter === "remaining") return v.status !== "Done"
        if (filter === "done") return v.status === "Done"
        return true
    })

    return (
        <div className="border-t border-slate-200/80 border-l-[3px] border-l-[var(--brand)]/70 bg-[#f6f8fb] px-4 py-4 sm:px-6">
            {/* Header bar */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    <h4 className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900">
                        <Clapperboard className="h-4 w-4 text-slate-400" />
                        Videos
                    </h4>
                    <span className="text-[12.5px] tabular-nums text-slate-500">
                        {doneCount} of {sortedVideos.length} completed
                    </span>
                    {project.outOfYearTerm && <OutOfYearPill value={project.outOfYearTerm} />}

                    {showFilterPills && (
                        <div
                            role="group"
                            aria-label="Filter expanded videos"
                            className="ml-1 inline-flex items-center rounded-lg border border-slate-200/90 bg-white p-0.5 text-[12px]"
                        >
                            {(
                                [
                                    { id: "all", label: "All", count: sortedVideos.length },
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

            {/* Roomy, clearly separated video table */}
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
        </div>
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

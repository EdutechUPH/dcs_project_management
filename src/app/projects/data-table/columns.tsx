"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Project } from "@/lib/types"
import { ChevronDown } from "lucide-react"
import { OutOfYearPill } from "@/components/insight/OutOfYearPill"
import { StatusBadge } from "@/components/insight/StatusBadge"
import Link from "next/link"
import { INK, SERIES, STATUS } from "@/components/insight/tokens"
import { cn } from "@/lib/utils"
import {
    deadlineLabel,
    formatDate as formatDbDate,
    projectDeadlineState,
} from "@/lib/dates"
import { isProjectCompleted, type MetricProject } from "@/lib/reports/metrics"
import {
    getCategoryConfig,
    normalizeCategory,
    normalizeWorkScope,
} from "@/lib/project-categories"

const formatDate = (dateString: string) => formatDbDate(dateString)


export const columns: ColumnDef<Project>[] = [
    {
        accessorKey: "course_name",
        header: "Project / Course",
        cell: ({ row }) => {
            const project = row.original
            const category = normalizeCategory(project.project_category)
            const categoryCfg = getCategoryConfig(category)
            const subLabel = project.lecturers?.name || project.requester_name
            return (
                <div className="min-w-0">
                    {/* Clicking the row OR this link opens the project; keeping <Link> preserves
                        right-click / middle-click / Cmd+click to open in a new tab natively. */}
                    <Link
                        href={`/projects/${project.id}`}
                        onClick={e => e.stopPropagation()}
                        className="font-medium text-slate-900 transition-colors duration-150 group-hover:text-[color:var(--brand)] hover:underline underline-offset-2"
                    >
                        {project.course_name}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 truncate text-[13px] text-slate-500">
                        {category !== 'Course Video' && (
                            <span
                                className={`inline-flex items-center rounded border px-1.5 py-0.25 text-[11px] font-semibold ${categoryCfg.badgeClass}`}
                            >
                                {categoryCfg.shortLabel}
                            </span>
                        )}
                        {subLabel && <span className="truncate">{subLabel}</span>}
                        {/* Only present when the term sits outside the active year, so the
                            pill marks the exception rather than decorating every row. */}
                        {project.outOfYearTerm && <OutOfYearPill value={project.outOfYearTerm} />}
                    </div>
                </div>
            )
        },
    },
    {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
            return <StatusBadge status={row.original.status || 'Active'} />
        }
    },
    {
        accessorKey: "created_at",
        header: "Requested",
        cell: ({ row }) => {
            return <div className="whitespace-nowrap text-sm text-gray-500">{formatDate(row.getValue("created_at"))}</div>
        },
    },
    {
        id: "study_program",
        accessorFn: (row) => row.prodi?.name || row.faculties?.name || row.requester_name,
        header: "Program / Unit",
        cell: ({ row }) => {
            const project = row.original
            const label =
                project.prodi?.name ||
                project.faculties?.name ||
                project.requester_name?.trim() ||
                null
            if (!label) {
                return (
                    <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Missing unit
                    </span>
                )
            }
            return (
                <div className="max-w-[200px] truncate text-sm text-gray-600" title={label}>
                    {label}
                </div>
            )
        },
    },
    {
        id: "main_editor",
        header: "Lead / Editor",
        cell: ({ row }) => {
            const project = row.original
            const mainTeam = project.project_assignments.filter((a) => a.role === 'Main Editor / Videographer')
            const mainTeamNames = mainTeam
                .map((a) => a.profiles?.full_name)
                .filter(Boolean)
                .join(', ')

            if (mainTeamNames) {
                return <div className="max-w-[180px] truncate text-sm text-gray-600">{mainTeamNames}</div>
            }

            // For non-course projects (e.g. Graphic Design, Live Stream, Event), fall back to
            // showing whoever is assigned rather than claiming the project is unassigned.
            const category = normalizeCategory(project.project_category)
            if (category !== 'Course Video' && project.project_assignments.length > 0) {
                const assignedNames = Array.from(
                    new Set(project.project_assignments.map(a => a.profiles?.full_name).filter(Boolean))
                ).join(', ')
                if (assignedNames) {
                    return <div className="max-w-[180px] truncate text-sm text-gray-600">{assignedNames}</div>
                }
            }

            return <span className="text-sm italic text-gray-400">Unassigned</span>
        },
    },
    {
        id: "progress",
        header: "Progress",
        cell: ({ row }) => {
            const project = row.original
            const videos = project.videos ?? []
            const deliverables = project.project_deliverables ?? []
            const totalVideos = videos.length
            const doneVideos = videos.filter((v) => v.status === 'Done').length
            const totalDeliverables = deliverables.length
            const doneDeliverables = deliverables.filter((d) => d.status === 'Done').length
            const totalCount = totalVideos + totalDeliverables
            const doneCount = doneVideos + doneDeliverables
            const progress = totalCount > 0 ? (doneCount / totalCount) * 100 : 0
            const complete = totalCount > 0 && doneCount === totalCount
            const deliverablesOnly = totalVideos === 0 && totalDeliverables > 0

            // Projects with 0 videos AND 0 deliverables show their service tags instead of an empty 0/0 bar.
            if (totalCount === 0) {
                const scope = normalizeWorkScope(project.work_scope, project.project_type)
                return (
                    <div className="flex flex-wrap items-center gap-1">
                        {scope.slice(0, 2).map(service => (
                            <span
                                key={service}
                                className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-600"
                            >
                                {service}
                            </span>
                        ))}
                        {scope.length > 2 && (
                            <span className="text-[11px] text-gray-400">+{scope.length - 2}</span>
                        )}
                    </div>
                )
            }

            return (
                <button
                    type="button"
                    onClick={e => {
                        e.stopPropagation()
                        row.toggleExpanded()
                    }}
                    title={
                        row.getIsExpanded()
                            ? "Hide items"
                            : deliverablesOnly
                                ? "Click to preview deliverables"
                                : "Click to preview items"
                    }
                    className="-mx-1.5 flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 transition-colors duration-150 hover:bg-slate-200/60"
                >
                    <div
                        className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full"
                        style={{ background: INK.track }}
                        role="presentation"
                    >
                        <div
                            className="h-full rounded-full transition-[width]"
                            style={{
                                width: `${progress}%`,
                                background: complete
                                    ? STATUS.good
                                    : deliverablesOnly
                                        ? '#7c3aed'
                                        : SERIES[0],
                            }}
                        />
                    </div>
                    <span className="whitespace-nowrap text-xs font-medium tabular-nums text-slate-600">
                        {doneCount}/{totalCount}
                        {deliverablesOnly && (
                            <span className="ml-1 text-[11px] font-normal text-slate-400">items</span>
                        )}
                    </span>
                </button>
            )
        },
    },
    {
        accessorKey: "due_date",
        header: "Due Date",
        cell: ({ row }) => {
            const project = row.original
            const completed = isProjectCompleted(project as unknown as MetricProject)
            const dl = projectDeadlineState(project, { isCompleted: completed })

            if (dl.kind === 'completed') {
                return (
                    <div className="whitespace-nowrap text-sm font-medium text-gray-600">
                        {formatDate(project.due_date)}
                    </div>
                )
            }

            const hasVideos = (project.videos?.length ?? 0) > 0
            const hasDeliverables = (project.project_deliverables?.length ?? 0) > 0
            const itemSingular = hasVideos && !hasDeliverables ? 'video' : !hasVideos && hasDeliverables ? 'deliverable' : 'item'
            const itemPlural = hasVideos && !hasDeliverables ? 'videos' : !hasVideos && hasDeliverables ? 'deliverables' : 'items'

            if (dl.kind === 'all_items_done') {
                return (
                    <div className="whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-600">
                            {formatDate(project.due_date)}
                        </div>
                        <div className="text-xs font-medium text-emerald-700">
                            All {itemPlural} done
                        </div>
                    </div>
                )
            }

            if (dl.kind === 'waiting_lecturer') {
                return (
                    <div className="whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-600">
                            {formatDate(project.due_date)}
                        </div>
                        <div className="text-xs font-medium text-blue-700">
                            {dl.reviewCount} in client review
                        </div>
                    </div>
                )
            }

            if (dl.kind === 'team_overdue') {
                const sub =
                    dl.totalItemCount > 0 && dl.overdueItemCount > 0
                        ? `${dl.daysLate}d late · ${dl.overdueItemCount} ${dl.overdueItemCount === 1 ? itemSingular : itemPlural}`
                        : `${dl.daysLate} ${dl.daysLate === 1 ? 'day' : 'days'} late`
                return (
                    <div
                        className="whitespace-nowrap"
                        title={dl.mostUrgentTitle ? `Most urgent: ${dl.mostUrgentTitle}` : undefined}
                    >
                        <div className="text-sm font-medium text-[#b32f2f]">
                            {formatDate(dl.effectiveDueDate || project.due_date)}
                        </div>
                        <div className="text-xs text-[#b32f2f]">{sub}</div>
                    </div>
                )
            }

            if (dl.kind === 'team_upcoming') {
                const isSoon = dl.daysLeft != null && dl.daysLeft <= 7
                return (
                    <div
                        className="whitespace-nowrap"
                        title={dl.mostUrgentTitle ? `Next due: ${dl.mostUrgentTitle}` : undefined}
                    >
                        <div className={`text-sm font-medium ${isSoon ? 'text-amber-700' : 'text-gray-600'}`}>
                            {formatDate(dl.effectiveDueDate || project.due_date)}
                        </div>
                        {isSoon ? (
                            <div className="text-xs font-medium text-amber-700">
                                {deadlineLabel(dl.daysLeft)}
                            </div>
                        ) : dl.isPerItemDeadline ? (
                            <div className="text-xs text-gray-400">Next {itemSingular} due</div>
                        ) : null}
                    </div>
                )
            }

            return <div className="whitespace-nowrap text-sm text-gray-400">—</div>
        },
    },
    {
        id: "expander",
        header: () => <span className="sr-only">Expand items</span>,
        cell: ({ row }) => {
            const videoCount = row.original.videos?.length ?? 0
            const deliverableCount = row.original.project_deliverables?.length ?? 0
            const itemCount = videoCount + deliverableCount
            if (itemCount === 0) {
                return <span className="inline-block h-8 w-8" aria-hidden />
            }
            const expanded = row.getIsExpanded()
            const itemWord =
                videoCount > 0 && deliverableCount === 0
                    ? itemCount === 1 ? "video" : "videos"
                    : videoCount === 0 && deliverableCount > 0
                        ? itemCount === 1 ? "deliverable" : "deliverables"
                        : itemCount === 1 ? "item" : "items"
            return (
                <button
                    type="button"
                    onClick={e => {
                        e.stopPropagation()
                        row.toggleExpanded()
                    }}
                    aria-expanded={expanded}
                    aria-label={expanded ? `Collapse ${itemWord}` : `Preview ${itemCount} ${itemWord}`}
                    title={expanded ? `Hide ${itemWord}` : `Show ${itemCount} ${itemWord}`}
                    className={cn(
                        "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border shadow-2xs transition-colors duration-150",
                        expanded
                            ? "border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] hover:bg-[var(--brand-muted)]"
                            : "border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900",
                    )}
                >
                    <ChevronDown
                        className={cn(
                            "h-4 w-4 transition-transform duration-150",
                            expanded && "rotate-180",
                        )}
                        strokeWidth={2.2}
                    />
                </button>
            )
        },
    },
]

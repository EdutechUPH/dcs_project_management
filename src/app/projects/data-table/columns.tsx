"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Project } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { MoreHorizontal } from "lucide-react"
import { OutOfYearPill } from "@/components/insight/OutOfYearPill"
import { StatusBadge } from "@/components/insight/StatusBadge"
import Link from "next/link"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { INK, SERIES, STATUS } from "@/components/insight/tokens"
import {
    getCategoryConfig,
    normalizeCategory,
    normalizeWorkScope,
} from "@/lib/project-categories"

const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A';
    // If it's a full ISO string (has T or :), parse directly. Otherwise assume YYYY-MM-DD and append time for local midnight.
    const date = (dateString.includes('T') || dateString.includes(':'))
        ? new Date(dateString)
        : new Date(`${dateString}T00:00:00`);

    return date.toLocaleDateString('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric'
    });
};

const daysBetween = (from: Date, to: Date) =>
    Math.round((to.getTime() - from.getTime()) / 86_400_000);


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
                    {/* The row click expands; this link opens the project. Without stopPropagation
                        a click would do both, expanding a row you are navigating away from. */}
                    <Link
                        href={`/projects/${project.id}`}
                        onClick={e => e.stopPropagation()}
                        className="font-medium text-gray-900 underline-offset-2 hover:text-blue-700 hover:underline"
                    >
                        {project.course_name}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 truncate text-sm text-gray-500">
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
        accessorFn: (row) => row.prodi?.name,
        header: "Study Program",
        cell: ({ row }) => (
            <div className="max-w-[200px] truncate text-sm text-gray-600">{row.original.prodi?.name ?? '—'}</div>
        ),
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
            const totalCount = project.videos.length
            const doneCount = project.videos.filter((v) => v.status === 'Done').length
            const progress = totalCount > 0 ? (doneCount / totalCount) * 100 : 0
            const complete = totalCount > 0 && doneCount === totalCount

            // Projects with 0 videos (e.g. Graphic Design, Live Stream, Event photo coverage)
            // show their service tags instead of an empty 0/0 bar.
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
                <div className="flex items-center gap-2">
                    <div
                        className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full"
                        style={{ background: INK.track }}
                        role="presentation"
                    >
                        <div
                            className="h-full rounded-full transition-[width]"
                            style={{
                                width: `${progress}%`,
                                background: complete ? STATUS.good : SERIES[0],
                            }}
                        />
                    </div>
                    <span className="whitespace-nowrap text-xs font-medium tabular-nums text-gray-600">
                        {doneCount}/{totalCount}
                    </span>
                </div>
            )
        },
    },
    {
        accessorKey: "due_date",
        header: "Due Date",
        cell: ({ row }) => {
            const date = row.getValue("due_date") as string
            const project = row.original

            const totalCount = project.videos.length
            const doneCount = project.videos.filter((v) => v.status === 'Done').length
            const isFinished =
                project.status === 'Done' ||
                (totalCount > 0 && doneCount === totalCount)

            const due = date
                ? (date.includes('T') || date.includes(':') ? new Date(date) : new Date(`${date}T00:00:00`))
                : null
            const isOverdue = due != null && due < new Date() && !isFinished
            const daysLate = isOverdue && due ? daysBetween(due, new Date()) : 0

            return (
                <div className="whitespace-nowrap">
                    <div className={`text-sm font-medium ${isOverdue ? 'text-[#b32f2f]' : 'text-gray-600'}`}>
                        {formatDate(date)}
                    </div>
                    {/* "OVERDUE" in caps shouted the same volume however late it was. The number of
                        days is both quieter and more useful for deciding what to chase first. */}
                    {isOverdue && (
                        <div className="text-xs text-[#b32f2f]">
                            {daysLate} {daysLate === 1 ? 'day' : 'days'} late
                        </div>
                    )}
                </div>
            )
        },
    },
    {
        id: "actions",
        cell: ({ row }) => {
            const project = row.original

            if (!project.id) {
                console.error("Project ID missing in actions column:", project);
                return <span className="text-xs text-red-500">Error</span>;
            }

            return (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0 text-gray-400 hover:text-gray-900">
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                            <Link href={`/projects/${project.id}`}>
                                Open project
                            </Link>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )
        },
    },
]

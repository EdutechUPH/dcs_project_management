// src/app/projects/data-table/data-table.tsx
"use client"

import { FolderOpen } from "lucide-react"
import * as React from "react"
import { useRouter } from "next/navigation"
import {
    ColumnDef,
    flexRender,
    getCoreRowModel,
    useReactTable,
    getExpandedRowModel,
    ExpandedState,
} from "@tanstack/react-table"

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { ExpandedRow } from "./ExpandedRow"
import { EmptyState } from "@/components/insight/primitives"
import { Project } from "@/lib/types"
import { cn } from "@/lib/utils"

interface DataTableProps<TData, TValue> {
    columns: ColumnDef<TData, TValue>[]
    data: TData[]
    /** Render flush inside a parent workspace card without an extra outer card frame. */
    embedded?: boolean
}

export function DataTable<TData, TValue>({
    columns,
    data,
    embedded = false,
}: DataTableProps<TData, TValue>) {
    const router = useRouter()
    const [expanded, setExpanded] = React.useState<ExpandedState>({})

    const table = useReactTable({
        data,
        columns,
        state: {
            expanded,
        },
        onExpandedChange: setExpanded,
        getCoreRowModel: getCoreRowModel(),
        getExpandedRowModel: getExpandedRowModel(),
        getRowCanExpand: (row) => {
            const proj = row.original as unknown as Project
            const hasVideos = Array.isArray(proj?.videos) && proj.videos.length > 0
            const hasDeliverables =
                Array.isArray(proj?.project_deliverables) && proj.project_deliverables.length > 0
            return hasVideos || hasDeliverables
        },
    })

    return (
        // overflow-x-auto so a wide table scrolls inside its own frame instead of forcing the
        // whole page sideways on a laptop screen.
        <div
            className={
                embedded
                    ? "overflow-x-auto bg-white"
                    : "overflow-x-auto rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            }
        >
            <Table>
                <TableHeader className="bg-slate-100/75">
                    {table.getHeaderGroups().map((headerGroup) => (
                        <TableRow key={headerGroup.id} className="border-slate-200/90 hover:bg-transparent">
                            {headerGroup.headers.map((header) => (
                                <TableHead
                                    key={header.id}
                                    className="h-10 whitespace-nowrap text-[12px] font-semibold text-slate-600"
                                >
                                    {header.isPlaceholder
                                        ? null
                                        : flexRender(
                                            header.column.columnDef.header,
                                            header.getContext()
                                        )}
                                </TableHead>
                            ))}
                        </TableRow>
                    ))}
                </TableHeader>
                <TableBody>
                    {table.getRowModel().rows?.length ? (
                        table.getRowModel().rows.map((row) => {
                            const project = row.original as unknown as Project
                            const isExpanded = row.getIsExpanded()
                            return (
                                <React.Fragment key={row.id}>
                                    <TableRow
                                        data-state={row.getIsSelected() && "selected"}
                                        className={cn(
                                            "group cursor-pointer border-slate-200/70 transition-colors duration-150",
                                            isExpanded
                                                ? "bg-blue-50/35 hover:bg-blue-50/50"
                                                : "hover:bg-slate-50/90",
                                        )}
                                        onClick={(e) => {
                                            if (!project?.id) return
                                            const href = `/projects/${project.id}`
                                            if (e.metaKey || e.ctrlKey) {
                                                window.open(href, "_blank", "noopener,noreferrer")
                                            } else {
                                                router.push(href)
                                            }
                                        }}
                                    >
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell
                                                key={cell.id}
                                                className={cn(
                                                    cell.column.id === "expander" && "w-12 pl-2 pr-4 text-right",
                                                )}
                                                onClick={(e) => {
                                                    if (cell.column.id === "expander") {
                                                        e.stopPropagation()
                                                    }
                                                }}
                                            >
                                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                            </TableCell>
                                        ))}
                                    </TableRow>

                                    {isExpanded && (
                                        <TableRow className="border-slate-200/80 hover:bg-transparent">
                                            <TableCell colSpan={columns.length} className="border-t-0 p-0">
                                                <ExpandedRow project={project} />
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </React.Fragment>
                            )
                        })
                    ) : (
                        <TableRow className="hover:bg-transparent">
                            <TableCell colSpan={columns.length} className="p-4">
                                <EmptyState
                                    icon={<FolderOpen className="h-8 w-8" />}
                                    title="No projects found"
                                    className="border-0 bg-transparent"
                                >
                                    Nothing matches the current filters and status tab. Clear a filter above, or
                                    start a new project request.
                                </EmptyState>
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
        </div>
    )
}

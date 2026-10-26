"use client"

import { useState, useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { useReportNavigationPending } from "@/components/insight/FilterStatus"

interface PaginationProps {
    currentPage: number
    totalPages: number
    hasNextPage: boolean
    hasPrevPage: boolean
}

export function Pagination({ currentPage, totalPages, hasNextPage, hasPrevPage }: PaginationProps) {
    const router = useRouter()
    const searchParams = useSearchParams()

    // A page change is a full server re-render of the dashboard. In production that is a
    // round trip to Supabase that can take a few seconds, and a plain router.push gave no
    // sign it had been heard — a slow click read as a dead button. The transition tracks
    // it, and reporting it lets the page's StaleContent veil the stale rows and StaleBanner
    // say "Updating results…", the same as a filter change.
    const [isPending, startTransition] = useTransition()
    const [target, setTarget] = useState<number | null>(null)
    useReportNavigationPending(isPending)

    const createPageURL = (pageNumber: number) => {
        const params = new URLSearchParams(searchParams)
        params.set("page", pageNumber.toString())
        return `?${params.toString()}`
    }

    const handlePageChange = (page: number) => {
        if (isPending) return
        setTarget(page)
        startTransition(() => {
            router.push(createPageURL(page))
        })
    }

    if (totalPages <= 1) return null

    const goingBack = isPending && target === currentPage - 1
    const goingForward = isPending && target === currentPage + 1

    return (
        <div className="flex items-center justify-center space-x-4 mt-8" aria-busy={isPending}>
            <Button
                variant="outline"
                size="sm"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={!hasPrevPage || isPending}
            >
                {goingBack
                    ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    : <ChevronLeft className="h-4 w-4 mr-2" />}
                Previous
            </Button>
            <span className="text-sm font-medium text-gray-600 tabular-nums" aria-live="polite">
                {isPending && target != null
                    ? `Loading page ${target}…`
                    : `Page ${currentPage} of ${totalPages}`}
            </span>
            <Button
                variant="outline"
                size="sm"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={!hasNextPage || isPending}
            >
                Next
                {goingForward
                    ? <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    : <ChevronRight className="h-4 w-4 ml-2" />}
            </Button>
        </div>
    )
}

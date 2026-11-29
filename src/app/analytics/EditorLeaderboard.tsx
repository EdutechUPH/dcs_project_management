// src/app/analytics/EditorLeaderboard.tsx
"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChartCard, EmptyState, ShareBar } from "./ui";
import {
    FallbackVisual,
    InfoFrame,
    ScopeVisual,
} from "@/components/insight/InfoVisuals";
import { INK, SERIES, formatMinutes } from "./chart-theme";
import { UserRound } from "lucide-react";

type LeaderboardEntry = {
    editorId: string;
    editorName: string;
    completedVideos: number;
    inReviewVideos: number;
    inReviewMinutes: number;
    activeVideos: number;
    minutesProduced: number;
};

type LeaderboardProps = {
    data: LeaderboardEntry[];
};

export default function EditorLeaderboard({ data }: LeaderboardProps) {
    const sorted = [...data].sort(
        (a, b) => b.completedVideos - a.completedVideos || b.minutesProduced - a.minutesProduced
    );

    const totalMinutes = sorted.reduce((sum, e) => sum + e.minutesProduced, 0);

    if (sorted.length === 0) {
        return (
            <ChartCard title="Editor scorecard">
                <EmptyState icon={<UserRound className="h-8 w-8" />} title="No editor has been credited yet">
                    Videos are credited once a main editor is set on them.
                </EmptyState>
            </ChartCard>
        );
    }

    return (
        <ChartCard
            title="Editor scorecard"
            // Column definitions moved into titleNote rather than repeated under a table
            // whose headers already name them.
            titleNote={
                <InfoFrame title="Editor credit">
                    <FallbackVisual primary="Video's editor" fallback="Project assignment" primaryTone="blue" />
                    <ScopeVisual
                        include={[{ label: "In production = open active", tone: "blue" }]}
                        exclude={[
                            { label: "Pending", tone: "muted" },
                            { label: "Cancelled", tone: "muted" },
                        ]}
                    />
                </InfoFrame>
            }
        >
            <Table>
                <TableHeader>
                    <TableRow className="hover:bg-transparent">
                        <TableHead className="w-[44px] text-xs uppercase tracking-wide text-gray-500">#</TableHead>
                        <TableHead className="text-xs uppercase tracking-wide text-gray-500">Editor</TableHead>
                        <TableHead className="text-right text-xs uppercase tracking-wide text-gray-500">Approved</TableHead>
                        <TableHead className="text-right text-xs uppercase tracking-wide text-gray-500">In review</TableHead>
                        <TableHead className="text-right text-xs uppercase tracking-wide text-gray-500">
                            In editing
                        </TableHead>
                        <TableHead className="text-right text-xs uppercase tracking-wide text-gray-500">
                            Approved runtime
                        </TableHead>
                        <TableHead className="w-[132px] text-xs uppercase tracking-wide text-gray-500">Share</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {sorted.map((entry, index) => {
                        const share = totalMinutes > 0 ? (entry.minutesProduced / totalMinutes) * 100 : 0;
                        const avgLength =
                            entry.completedVideos > 0 ? entry.minutesProduced / entry.completedVideos : 0;
                        const teamEditingCount = Math.max(0, entry.activeVideos - entry.inReviewVideos);
                        return (
                            <TableRow key={entry.editorId} className="border-gray-100">
                                <TableCell className="text-sm font-medium tabular-nums text-gray-400">
                                    {index + 1}
                                </TableCell>
                                <TableCell>
                                    <span className="block font-medium text-gray-900">{entry.editorName}</span>
                                    {entry.completedVideos > 0 && (
                                        <span className="text-xs text-gray-500">
                                            {avgLength.toFixed(1)} min avg per video
                                        </span>
                                    )}
                                </TableCell>
                                <TableCell className="text-right text-sm font-semibold tabular-nums text-gray-900">
                                    {entry.completedVideos}
                                </TableCell>
                                <TableCell className="text-right text-sm tabular-nums">
                                    {entry.inReviewVideos > 0 ? (
                                        <div>
                                            <span className="font-medium text-blue-700">{entry.inReviewVideos}</span>
                                            {entry.inReviewMinutes > 0 && (
                                                <span className="block text-[11px] text-blue-600/80">
                                                    {formatMinutes(entry.inReviewMinutes)}
                                                </span>
                                            )}
                                        </div>
                                    ) : (
                                        <span className="text-gray-300">—</span>
                                    )}
                                </TableCell>
                                <TableCell className="text-right text-sm tabular-nums text-gray-600">
                                    {teamEditingCount || <span className="text-gray-300">—</span>}
                                </TableCell>
                                <TableCell className="text-right text-sm tabular-nums text-gray-900">
                                    {formatMinutes(entry.minutesProduced)}
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-2">
                                        <ShareBar value={share} color={SERIES[0]} />
                                        <span
                                            className="w-9 shrink-0 text-right text-xs tabular-nums"
                                            style={{ color: INK.secondary }}
                                        >
                                            {share.toFixed(0)}%
                                        </span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </ChartCard>
    );
}

// src/app/analytics/StackedWorkloadChart.tsx
"use client";

import { useState } from "react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    LabelList,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { ChartCard, EmptyState, Legend } from "./ui";
import { InfoFrame, ScopeVisual, SwatchVisual } from "@/components/insight/InfoVisuals";
import { AXIS, INK, SERIES, TOOLTIP_LABEL_STYLE, TOOLTIP_STYLE, formatMinutes, truncate } from "./chart-theme";
import { Users } from "lucide-react";

export type EditorRuntimeRow = {
    name: string;
    approvedStandardMinutes: number;
    approvedAiMinutes: number;
    inReviewMinutes: number;
    inReviewVideos: number;
    inReviewMissingDuration: number;
};

type ChartProps = {
    data: EditorRuntimeRow[];
    title: string;
};

const MAX_LABEL_LEN = 20;
const BAR_SLOT = 46;
const STANDARD_COLOR = SERIES[0]; // Solid blue
const AI_VIDEO_COLOR = SERIES[6]; // Violet (from validated SERIES palette)
const IN_REVIEW_COLOR = "#93c5fd"; // Soft blue for delivered, waiting on lecturer

export default function StackedWorkloadChart({ data, title }: ChartProps) {
    const [includeInReview, setIncludeInReview] = useState(true);

    const totalStandardAll = data.reduce((sum, r) => sum + r.approvedStandardMinutes, 0);
    const totalAiAll = data.reduce((sum, r) => sum + r.approvedAiMinutes, 0);
    const totalApprovedAll = totalStandardAll + totalAiAll;
    const totalInReviewAll = data.reduce((sum, r) => sum + r.inReviewMinutes, 0);
    const totalInReviewVideos = data.reduce((sum, r) => sum + r.inReviewVideos, 0);
    const totalMissingDuration = data.reduce((sum, r) => sum + r.inReviewMissingDuration, 0);

    const hasAi = totalAiAll > 0;
    const hasInReview = totalInReviewAll > 0 || totalInReviewVideos > 0;
    const showInReviewSegment = includeInReview && totalInReviewAll > 0;

    const rows = data
        .map(row => {
            const standard = Math.round(row.approvedStandardMinutes * 10) / 10;
            const ai = Math.round(row.approvedAiMinutes * 10) / 10;
            const inReview = showInReviewSegment ? Math.round(row.inReviewMinutes * 10) / 10 : 0;
            return {
                name: row.name,
                ...(hasAi
                    ? { "Standard video (approved)": standard, "AI video (approved)": ai }
                    : { Approved: standard }),
                "In lecturer review": inReview,
                __total: Math.round((standard + ai + inReview) * 10) / 10,
            };
        })
        .filter(row => row.__total > 0)
        .sort((a, b) => b.__total - a.__total);

    const chartHeight = Math.max(200, rows.length * BAR_SLOT + 40);

    if (rows.length === 0) {
        return (
            <ChartCard title={title}>
                <EmptyState icon={<Users className="h-8 w-8" />} title="No completed videos yet">
                    Minutes appear here once editors finish their first videos.
                </EmptyState>
            </ChartCard>
        );
    }

    const grandTotal = rows.reduce((sum, r) => sum + r.__total, 0);
    const mean = grandTotal / rows.length;

    const bars: { key: string; color: string }[] = hasAi
        ? [
              { key: "Standard video (approved)", color: STANDARD_COLOR },
              { key: "AI video (approved)", color: AI_VIDEO_COLOR },
              ...(showInReviewSegment ? [{ key: "In lecturer review", color: IN_REVIEW_COLOR }] : []),
          ]
        : [
              { key: "Approved", color: STANDARD_COLOR },
              ...(showInReviewSegment ? [{ key: "In lecturer review", color: IN_REVIEW_COLOR }] : []),
          ];

    const isStacked = bars.length > 1;

    const footnote =
        showInReviewSegment && totalMissingDuration > 0
            ? `${totalMissingDuration} ${totalMissingDuration === 1 ? "video" : "videos"} in lecturer review ${totalMissingDuration === 1 ? "has" : "have"} no duration recorded yet and ${totalMissingDuration === 1 ? "is" : "are"} not included in the minutes above.`
            : undefined;

    const summaryParts: string[] = [];
    if (hasAi) {
        summaryParts.push(`${formatMinutes(totalStandardAll)} standard`);
        summaryParts.push(`${formatMinutes(totalAiAll)} AI`);
    } else if (showInReviewSegment) {
        summaryParts.push(`${formatMinutes(totalApprovedAll)} approved`);
    }
    if (showInReviewSegment) {
        summaryParts.push(`${formatMinutes(totalInReviewAll)} in review`);
    }

    return (
        <ChartCard
            title={title}
            titleNote={
                <InfoFrame title="Bar segments">
                    <SwatchVisual
                        items={[
                            { color: SERIES[0], label: "Standard" },
                            { color: SERIES[6], label: "AI video" },
                            { color: "#93c5fd", label: "In review" },
                        ]}
                    />
                    <ScopeVisual exclude={[{ label: "Translation-only", tone: "muted" }]} />
                </InfoFrame>
            }
            footnote={footnote}
            aside={
                <div className="flex flex-col items-end gap-2">
                    <div className="text-right">
                        <p className="text-2xl font-semibold leading-none tracking-tight text-gray-900">
                            {formatMinutes(grandTotal)}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                            {summaryParts.length > 0
                                ? summaryParts.join(" · ")
                                : `approved across ${rows.length} ${rows.length === 1 ? "editor" : "editors"}`}
                        </p>
                    </div>

                    {hasInReview && (
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100">
                            <input
                                type="checkbox"
                                checked={includeInReview}
                                onChange={e => setIncludeInReview(e.target.checked)}
                                className="h-3.5 w-3.5 rounded border-gray-300 accent-[var(--brand)]"
                            />
                            Include videos in lecturer review
                        </label>
                    )}
                </div>
            }
        >
            {isStacked && (
                <div className="mb-2 flex justify-end">
                    <Legend items={bars.map(b => ({ label: b.key, color: b.color }))} />
                </div>
            )}

            <div style={{ height: chartHeight }} className="w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={rows} margin={{ top: 22, right: 68, left: 4, bottom: 4 }}>
                        <CartesianGrid horizontal={false} stroke={INK.grid} strokeWidth={1} />
                        <YAxis
                            type="category"
                            dataKey="name"
                            width={160}
                            {...AXIS}
                            fontSize={13}
                            tickFormatter={(v: string) => truncate(v, MAX_LABEL_LEN)}
                        />
                        <XAxis
                            type="number"
                            {...AXIS}
                            fontSize={11}
                            allowDecimals={false}
                            tickFormatter={(v: number) => `${Math.round(v)}m`}
                        />
                        <Tooltip
                            cursor={{ fill: INK.grid, opacity: 0.35 }}
                            contentStyle={TOOLTIP_STYLE}
                            labelStyle={TOOLTIP_LABEL_STYLE}
                            formatter={(value: number, name: string) => [`${value.toFixed(1)} min`, name]}
                        />
                        <ReferenceLine
                            x={mean}
                            stroke={INK.axis}
                            strokeDasharray="4 4"
                            label={{
                                value: "team avg",
                                position: "top",
                                fontSize: 10,
                                fill: INK.muted,
                            }}
                        />
                        {bars.map((bar, index) => {
                            const isLast = index === bars.length - 1;
                            return (
                                <Bar
                                    key={bar.key}
                                    dataKey={bar.key}
                                    stackId="workload"
                                    fill={bar.color}
                                    maxBarSize={24}
                                    stroke={isStacked ? INK.surface : undefined}
                                    strokeWidth={isStacked ? 1.5 : 0}
                                    radius={isLast ? [0, 4, 4, 0] : [0, 0, 0, 0]}
                                >
                                    {isLast && (
                                        <LabelList
                                            dataKey="__total"
                                            position="right"
                                            offset={10}
                                            formatter={(v: unknown) =>
                                                typeof v === "number" ? `${v.toFixed(0)}m` : ""
                                            }
                                            style={{ fontSize: 12, fill: INK.secondary, fontWeight: 600 }}
                                        />
                                    )}
                                </Bar>
                            );
                        })}
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </ChartCard>
    );
}

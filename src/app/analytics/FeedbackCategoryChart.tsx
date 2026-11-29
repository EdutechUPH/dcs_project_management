// src/app/analytics/FeedbackCategoryChart.tsx
"use client";

import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    LabelList,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { ChartCard, EmptyState } from "./ui";
import { FlowVisual, InfoFrame } from "@/components/insight/InfoVisuals";
import { AXIS, INK, SERIES, TOOLTIP_LABEL_STYLE, TOOLTIP_STYLE } from "./chart-theme";
import { MessageSquareQuote } from "lucide-react";

type CategoryData = {
    category: string;
    score: number;
    fullLabel: string;
};

type ChartProps = {
    data: CategoryData[];
    title: string;
    /** Projects whose feedback form is behind these averages. */
    responses: number;
};

export default function FeedbackCategoryChart({ data, title, responses }: ChartProps) {
    const scored = data.filter(d => d.score > 0);

    if (scored.length === 0) {
        return (
            <ChartCard title={title}>
                <EmptyState icon={<MessageSquareQuote className="h-8 w-8" />} title="No feedback submitted yet">
                    Category averages appear once lecturers start returning the completed-project form.
                </EmptyState>
            </ChartCard>
        );
    }

    const overall = scored.reduce((sum, d) => sum + d.score, 0) / scored.length;

    return (
        <ChartCard
            title={title}
            // Strongest and weakest are the longest and shortest bars; the reader can see
            // them. What is kept is the dashed line's meaning, which the chart cannot say.
            titleNote={
                <InfoFrame title="Reading the bars">
                    <FlowVisual
                        steps={[
                            { label: "1 form / finished project", tone: "blue" },
                            { label: "Category avg", tone: "emerald" },
                        ]}
                    />
                    <div className="flex items-center gap-2 pt-0.5 text-[11px] text-slate-600">
                        <span className="inline-block w-6 border-t-2 border-dashed border-slate-400" />
                        <span>Overall mean — bars below need focus</span>
                    </div>
                </InfoFrame>
            }
            coverage={{
                label: `${responses} ${responses === 1 ? "response" : "responses"}`,
                note: `Averaged across the ${responses} completed ${responses === 1 ? "project" : "projects"} that returned the feedback form. Projects that never returned one contribute nothing rather than counting as neutral.`,
            }}
        >
            <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    {/* top: 22 leaves room for the "mean" reference-line label, which recharts
                        draws above the plot area and will otherwise clip at the container edge. */}
                    <BarChart data={data} layout="vertical" margin={{ top: 22, right: 52, left: 4, bottom: 4 }}>
                        <CartesianGrid horizontal={false} stroke={INK.grid} strokeWidth={1} />
                        <XAxis type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} {...AXIS} fontSize={11} />
                        <YAxis dataKey="category" type="category" width={92} {...AXIS} fontSize={12} />
                        <Tooltip
                            cursor={{ fill: INK.grid, opacity: 0.35 }}
                            contentStyle={TOOLTIP_STYLE}
                            labelStyle={TOOLTIP_LABEL_STYLE}
                            labelFormatter={(label, payload) => payload?.[0]?.payload?.fullLabel ?? label}
                            formatter={(value: number) => [`${value.toFixed(2)} / 5.00`, "Average rating"]}
                        />
                        <ReferenceLine
                            x={overall}
                            stroke={INK.axis}
                            strokeDasharray="4 4"
                            label={{ value: "mean", position: "top", fontSize: 10, fill: INK.muted }}
                        />
                        <Bar dataKey="score" fill={SERIES[0]} maxBarSize={22} radius={[0, 4, 4, 0]}>
                            {data.map(d => (
                                // Below-average categories take the warm slot so the weak spot is
                                // findable at a glance; the value label carries the meaning either way.
                                <Cell key={d.category} fill={d.score < overall ? SERIES[1] : SERIES[0]} />
                            ))}
                            <LabelList
                                dataKey="score"
                                position="right"
                                offset={10}
                                formatter={(v: unknown) => (typeof v === "number" && v > 0 ? v.toFixed(2) : "—")}
                                style={{ fontSize: 12, fill: INK.secondary, fontWeight: 600 }}
                            />
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </ChartCard>
    );
}

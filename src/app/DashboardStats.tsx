// src/app/DashboardStats.tsx
import { Activity, AlertCircle, CheckCircle2, RotateCcw } from "lucide-react";
import { InfoNote } from "@/components/insight/primitives";
import {
    FormulaVisual,
    InfoFrame,
    InfoTag,
    ScopeVisual,
    TimelineVisual,
} from "@/components/insight/InfoVisuals";
import { STATUS } from "@/components/insight/tokens";
import { cn } from "@/lib/utils";

interface DashboardStatsProps {
    totalActive: number;
    totalCompleted: number;
    videosInProduction: number;
    overdueProjects: number;
    overdueVideos: number;
    videosCompleted: number;
    /** Live work whose term has already passed — behind the term it was meant for. */
    behindProjects: number;
    behindVideos: number;
    /** Which year that work is for, e.g. '2025/2026'. Null when there is none. */
    behindFromYear: string | null;
    /** Set when an academic year is scoping these figures; null when showing all time. */
    activeYearName: string | null;
}

const plural = (n: number, word: string) => `${word}${n === 1 ? "" : "s"}`;

type MetricTone = "brand" | "warning" | "critical" | "good" | "neutral";

const METRIC_TONE_STYLES: Record<
    MetricTone,
    {
        card: string;
        icon: string;
        label: string;
        divider: string;
    }
> = {
    brand: {
        card: "border-blue-200/90 bg-gradient-to-br from-blue-50 via-blue-50/45 to-white shadow-[0_4px_14px_-4px_rgba(37,99,235,0.14),0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_22px_-6px_rgba(37,99,235,0.22)]",
        icon: "bg-[#2a78d6] text-white shadow-sm shadow-blue-600/25",
        label: "text-blue-950/80",
        divider: "bg-blue-200/80",
    },
    warning: {
        card: "border-amber-200/95 bg-gradient-to-br from-amber-50 via-amber-50/50 to-white shadow-[0_4px_14px_-4px_rgba(217,119,6,0.14),0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_22px_-6px_rgba(217,119,6,0.22)]",
        icon: "bg-amber-500 text-white shadow-sm shadow-amber-500/25",
        label: "text-amber-950/80",
        divider: "bg-amber-200/85",
    },
    critical: {
        card: "border-rose-200/95 bg-gradient-to-br from-rose-50 via-rose-50/50 to-white shadow-[0_4px_14px_-4px_rgba(225,29,72,0.14),0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_22px_-6px_rgba(225,29,72,0.22)]",
        icon: "bg-rose-600 text-white shadow-sm shadow-rose-600/25",
        label: "text-rose-950/80",
        divider: "bg-rose-200/85",
    },
    good: {
        card: "border-emerald-200/95 bg-gradient-to-br from-emerald-50 via-emerald-50/45 to-white shadow-[0_4px_14px_-4px_rgba(22,163,74,0.14),0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_22px_-6px_rgba(22,163,74,0.22)]",
        icon: "bg-emerald-600 text-white shadow-sm shadow-emerald-600/25",
        label: "text-emerald-950/80",
        divider: "bg-emerald-200/80",
    },
    neutral: {
        card: "border-slate-200/95 bg-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_20px_-6px_rgba(15,23,42,0.12)]",
        icon: "bg-slate-600 text-white shadow-sm shadow-slate-600/20",
        label: "text-slate-600",
        divider: "bg-slate-200/90",
    },
};

type MetricCellProps = {
    label: string;
    value: number;
    unit: string;
    secondaryValue: number;
    secondaryLabel: string;
    icon: React.ReactNode;
    tone: MetricTone;
    valueClass?: string;
    hint?: string;
    note?: React.ReactNode;
    noteLabel?: string;
    meter?: number | null;
    meterLabel?: string;
};

function MetricCell({
    label,
    value,
    unit,
    secondaryValue,
    secondaryLabel,
    icon,
    tone,
    valueClass = "text-slate-900",
    hint,
    note,
    noteLabel,
    meter = null,
    meterLabel,
}: MetricCellProps) {
    const styles = METRIC_TONE_STYLES[tone];
    return (
        <div
            className={cn(
                "group flex flex-col justify-between rounded-2xl border px-5 py-4 transition-shadow duration-200",
                styles.card,
            )}
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                    <span
                        className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                            styles.icon,
                        )}
                    >
                        {icon}
                    </span>
                    <span className={cn("truncate text-[13px] font-semibold", styles.label)}>
                        {label}
                    </span>
                </div>
                {note && (
                    <InfoNote
                        note={note}
                        ariaLabel={noteLabel}
                        className="opacity-60 transition-opacity duration-150 group-hover:opacity-100 focus:opacity-100"
                    />
                )}
            </div>

            {/* Paired left-anchored figures — no wide empty gap on large monitors */}
            <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <div className="flex items-baseline gap-1.5">
                    <span
                        className={cn(
                            "font-display text-[28px] font-bold leading-none tracking-[-0.025em] tabular-nums",
                            valueClass,
                        )}
                    >
                        {value.toLocaleString()}
                    </span>
                    <span className="text-[13px] font-medium text-slate-600">{unit}</span>
                </div>

                <span
                    aria-hidden
                    className={cn("h-3.5 w-px self-center", styles.divider)}
                />

                <span className="text-[12.5px] tabular-nums text-slate-600">
                    <span className="font-semibold text-slate-800">
                        {secondaryValue.toLocaleString()}
                    </span>{" "}
                    {secondaryLabel}
                </span>
            </div>

            {meter != null ? (
                <div className="mt-2.5 flex items-center gap-2.5">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-emerald-200/70">
                        <div
                            className="h-full rounded-full transition-[width] duration-300"
                            style={{
                                width: `${Math.min(100, Math.max(0, meter))}%`,
                                background: STATUS.good,
                            }}
                        />
                    </div>
                    {meterLabel && (
                        <span className="shrink-0 text-[11.5px] font-semibold tabular-nums text-emerald-800">
                            {meterLabel}
                        </span>
                    )}
                </div>
            ) : (
                hint && (
                    <p className="mt-2 text-[12px] text-slate-600">{hint}</p>
                )
            )}
        </div>
    );
}

export function DashboardStats({
    totalActive,
    totalCompleted,
    videosInProduction,
    overdueProjects,
    overdueVideos,
    videosCompleted,
    behindProjects,
    behindVideos,
    behindFromYear,
    activeYearName,
}: DashboardStatsProps) {
    const tracked = totalActive + totalCompleted;
    const completionRate = tracked > 0 ? Math.round((totalCompleted / tracked) * 100) : null;
    const scoped = activeYearName != null;

    return (
        <section
            aria-label="Project summary"
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
            <MetricCell
                label="Ongoing"
                value={totalActive}
                unit={plural(totalActive, "project")}
                secondaryValue={videosInProduction}
                secondaryLabel={`${plural(videosInProduction, "video")} active`}
                icon={<Activity className="h-3.5 w-3.5" />}
                tone="brand"
                valueClass="text-[#184f95]"
                hint={scoped ? `Current ${activeYearName} projects` : "All active production"}
                noteLabel="What counts as Ongoing"
                note={
                    <InfoFrame title="Scope">
                        <ScopeVisual
                            include={
                                scoped
                                    ? [
                                          { label: activeYearName, tone: "blue" },
                                          { label: "Upcoming terms", tone: "blue" },
                                      ]
                                    : [{ label: "Active production", tone: "blue" }]
                            }
                            exclude={
                                scoped
                                    ? [
                                          { label: "Carry-over", tone: "amber" },
                                          { label: "Pending", tone: "muted" },
                                          { label: "Cancelled", tone: "muted" },
                                      ]
                                    : [
                                          { label: "Pending", tone: "muted" },
                                          { label: "Cancelled", tone: "muted" },
                                      ]
                            }
                        />
                    </InfoFrame>
                }
            />

            <MetricCell
                label="Behind their term"
                value={behindProjects}
                unit={plural(behindProjects, "project")}
                secondaryValue={behindVideos}
                secondaryLabel={`${plural(behindVideos, "video")} left`}
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                tone={behindProjects > 0 ? "warning" : "neutral"}
                valueClass={behindProjects > 0 ? "text-[#9a5b00]" : "text-slate-900"}
                hint={
                    behindProjects > 0
                        ? `Carry-over from ${behindFromYear ?? "earlier terms"}`
                        : "Nothing past its term"
                }
                noteLabel="What counts as Behind their term"
                note={
                    behindProjects > 0 ? (
                        <InfoFrame title="Carry-over work">
                            <TimelineVisual
                                start={`${behindFromYear ?? "Earlier"} ended`}
                                end="Still active"
                                spanLabel="carried over"
                                tone="amber"
                                startTone="slate"
                                endTone="amber"
                            />
                            <InfoTag tone="amber">Tracked separately from this year’s queue</InfoTag>
                        </InfoFrame>
                    ) : undefined
                }
            />

            <MetricCell
                label="Overdue"
                value={overdueProjects}
                unit={plural(overdueProjects, "project")}
                secondaryValue={overdueVideos}
                secondaryLabel={`${plural(overdueVideos, "video")} due`}
                icon={<AlertCircle className="h-3.5 w-3.5" />}
                tone={overdueProjects > 0 ? "critical" : "neutral"}
                valueClass={overdueProjects > 0 ? "text-[#b91c1c]" : "text-slate-900"}
                hint={
                    overdueProjects > 0
                        ? "Team-owed work past deadline"
                        : "All inside their deadlines"
                }
                noteLabel="What counts as Overdue"
                note={
                    overdueProjects > 0 ? (
                        <InfoFrame title="Past deadline & team-owed">
                            <ScopeVisual
                                include={[
                                    { label: "Requested", tone: "rose" },
                                    { label: "Taping", tone: "rose" },
                                    { label: "Editing", tone: "rose" },
                                ]}
                                exclude={[
                                    { label: "In Review", tone: "muted" },
                                    { label: "Done", tone: "muted" },
                                ]}
                            />
                        </InfoFrame>
                    ) : undefined
                }
            />

            <MetricCell
                label={scoped ? "Completed this year" : "Completed"}
                value={totalCompleted}
                unit={plural(totalCompleted, "project")}
                secondaryValue={videosCompleted}
                secondaryLabel={`${plural(videosCompleted, "video")} done`}
                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                tone="good"
                valueClass="text-[#15803d]"
                meter={completionRate}
                meterLabel={
                    completionRate != null
                        ? `${completionRate}% of ${tracked.toLocaleString()}`
                        : undefined
                }
                hint={completionRate == null ? "Nothing completed yet" : undefined}
                noteLabel="How completion is calculated"
                note={
                    completionRate != null ? (
                        <InfoFrame title="Completion rate">
                            <FormulaVisual
                                left={`${totalCompleted} done`}
                                right={`${tracked} tracked`}
                                result={`${completionRate}%`}
                            />
                            <InfoTag tone="emerald">
                                Videos done also includes approved videos inside active projects
                            </InfoTag>
                        </InfoFrame>
                    ) : undefined
                }
            />
        </section>
    );
}

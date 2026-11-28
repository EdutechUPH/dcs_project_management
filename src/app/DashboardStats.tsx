// src/app/DashboardStats.tsx
import { Activity, AlertCircle, CheckCircle2, RotateCcw } from "lucide-react";
import { InfoNote } from "@/components/insight/primitives";
import { INK, SERIES, STATUS } from "@/components/insight/tokens";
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

type MetricCellProps = {
    label: string;
    value: number;
    unit: string;
    secondaryValue: number;
    secondaryLabel: string;
    icon: React.ReactNode;
    accent: string;
    valueClass?: string;
    surfaceClass?: string;
    hint?: string;
    note?: string;
    meter?: number | null;
    meterLabel?: string;
    className?: string;
};

function MetricCell({
    label,
    value,
    unit,
    secondaryValue,
    secondaryLabel,
    icon,
    accent,
    valueClass = "text-slate-900",
    surfaceClass = "bg-white",
    hint,
    note,
    meter = null,
    meterLabel,
    className,
}: MetricCellProps) {
    return (
        <div
            className={cn(
                "group flex flex-col justify-between px-5 py-4 transition-colors duration-150",
                surfaceClass,
                className,
            )}
        >
            <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                    <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                        style={{ background: `${accent}18`, color: accent }}
                    >
                        {icon}
                    </span>
                    <span className="truncate text-[13px] font-medium text-slate-600">
                        {label}
                    </span>
                </div>
                {note && (
                    <InfoNote
                        note={note}
                        className="opacity-45 transition-opacity duration-150 group-hover:opacity-100 focus:opacity-100"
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
                    <span className="text-[13px] font-medium text-slate-500">{unit}</span>
                </div>

                <span
                    aria-hidden
                    className="h-3.5 w-px self-center bg-slate-200/90"
                />

                <span className="text-[12.5px] tabular-nums text-slate-500">
                    <span className="font-semibold text-slate-700">
                        {secondaryValue.toLocaleString()}
                    </span>{" "}
                    {secondaryLabel}
                </span>
            </div>

            {meter != null ? (
                <div className="mt-2.5 flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-100">
                        <div
                            className="h-full rounded-full transition-[width] duration-300"
                            style={{
                                width: `${Math.min(100, Math.max(0, meter))}%`,
                                background: STATUS.good,
                            }}
                        />
                    </div>
                    {meterLabel && (
                        <span className="shrink-0 text-[11.5px] font-medium tabular-nums text-slate-500">
                            {meterLabel}
                        </span>
                    )}
                </div>
            ) : (
                hint && (
                    <p className="mt-2 text-[12px] text-slate-500">{hint}</p>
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
            className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
            <div className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                <MetricCell
                    label="Ongoing"
                    value={totalActive}
                    unit={plural(totalActive, "project")}
                    secondaryValue={videosInProduction}
                    secondaryLabel={`${plural(videosInProduction, "video")} active`}
                    icon={<Activity className="h-3.5 w-3.5" />}
                    accent={SERIES[0]}
                    hint={scoped ? `Current ${activeYearName} queue` : "All active production"}
                    note={
                        scoped
                            ? `Ongoing work for ${activeYearName}, plus anything already started for upcoming terms.`
                            : "Ongoing projects with videos still in production."
                    }
                />

                <MetricCell
                    label="Behind their term"
                    value={behindProjects}
                    unit={plural(behindProjects, "project")}
                    secondaryValue={behindVideos}
                    secondaryLabel={`${plural(behindVideos, "video")} left`}
                    icon={<RotateCcw className="h-3.5 w-3.5" />}
                    accent={behindProjects > 0 ? STATUS.warning : INK.muted}
                    valueClass={behindProjects > 0 ? "text-[#a06a00]" : "text-slate-900"}
                    surfaceClass={behindProjects > 0 ? "bg-amber-50/35" : "bg-white"}
                    hint={
                        behindProjects > 0
                            ? `Carry-over from ${behindFromYear ?? "earlier terms"}`
                            : "Nothing past its term"
                    }
                    note={
                        behindProjects > 0
                            ? `Still in production for ${behindFromYear ?? "an earlier year"}, whose terms have already run. Kept visible here so carry-over deadlines stay tracked.`
                            : undefined
                    }
                    className="sm:border-l sm:border-slate-200/80 lg:border-l-0"
                />

                <MetricCell
                    label="Overdue"
                    value={overdueProjects}
                    unit={plural(overdueProjects, "project")}
                    secondaryValue={overdueVideos}
                    secondaryLabel={`${plural(overdueVideos, "video")} due`}
                    icon={<AlertCircle className="h-3.5 w-3.5" />}
                    accent={overdueProjects > 0 ? STATUS.critical : INK.muted}
                    valueClass={overdueProjects > 0 ? "text-[#b32f2f]" : "text-slate-900"}
                    surfaceClass={overdueProjects > 0 ? "bg-rose-50/45" : "bg-white"}
                    hint={
                        overdueProjects > 0
                            ? "Team-owed work past deadline"
                            : "All inside their deadlines"
                    }
                    note={
                        overdueProjects > 0
                            ? "Ongoing projects with unfinished team-owed work past the latest agreed deadline. Videos already sitting in lecturer review are not counted as overdue."
                            : undefined
                    }
                    className="sm:border-t sm:border-slate-200/80 lg:border-t-0"
                />

                <MetricCell
                    label={scoped ? "Completed this year" : "Completed"}
                    value={totalCompleted}
                    unit={plural(totalCompleted, "project")}
                    secondaryValue={videosCompleted}
                    secondaryLabel={`${plural(videosCompleted, "video")} done`}
                    icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    accent={STATUS.good}
                    valueClass="text-[#0a7d0a]"
                    meter={completionRate}
                    meterLabel={
                        completionRate != null
                            ? `${completionRate}% of ${tracked.toLocaleString()}`
                            : undefined
                    }
                    hint={completionRate == null ? "Nothing completed yet" : undefined}
                    note={
                        completionRate != null
                            ? `${totalCompleted} of ${tracked} projects tracked here are complete. Video count includes approved videos inside projects still running.`
                            : undefined
                    }
                    className="sm:border-l sm:border-t sm:border-slate-200/80 lg:border-l-0 lg:border-t-0"
                />
            </div>
        </section>
    );
}

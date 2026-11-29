// src/components/insight/InfoVisuals.tsx
//
// Compact visual micro-diagrams for `InfoNote` hover popovers ("show more, say less").
// Pure presentational markup — safe to import from both Server and Client Components.
import { ArrowRight, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type InfoTone =
  | "blue"
  | "amber"
  | "rose"
  | "emerald"
  | "violet"
  | "orange"
  | "slate"
  | "muted";

const PILL_TONE: Record<InfoTone, string> = {
  blue: "border-blue-200 bg-blue-50 text-blue-800",
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  rose: "border-rose-200 bg-rose-50 text-rose-800",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
  violet: "border-violet-200 bg-violet-50 text-violet-800",
  orange: "border-orange-200 bg-orange-50 text-orange-800",
  slate: "border-slate-200 bg-slate-100 text-slate-700",
  muted: "border-slate-200/80 bg-slate-50 text-slate-400 line-through decoration-slate-300",
};

export function InfoFrame({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2.5">
      {title && (
        <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-slate-400">
          {title}
        </p>
      )}
      {children}
    </div>
  );
}

export function InfoPill({
  label,
  tone = "slate",
  className,
}: {
  label: string;
  tone?: InfoTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-tight",
        PILL_TONE[tone],
        className,
      )}
    >
      {label}
    </span>
  );
}

export type ScopeChip = {
  label: string;
  tone?: InfoTone;
};

/** Visual ✓ Included / ✕ Excluded pill rows. */
export function ScopeVisual({
  include,
  exclude,
  includeLabel = "Included",
  excludeLabel = "Excluded",
}: {
  include?: ScopeChip[];
  exclude?: ScopeChip[];
  includeLabel?: string;
  excludeLabel?: string;
}) {
  return (
    <div className="space-y-2">
      {include && include.length > 0 && (
        <div className="flex items-start gap-2">
          <span
            aria-label={includeLabel}
            className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"
          >
            <Check className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
          <div className="flex flex-wrap gap-1">
            {include.map((item) => (
              <InfoPill key={item.label} label={item.label} tone={item.tone ?? "blue"} />
            ))}
          </div>
        </div>
      )}
      {exclude && exclude.length > 0 && (
        <div className="flex items-start gap-2">
          <span
            aria-label={excludeLabel}
            className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400"
          >
            <X className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
          <div className="flex flex-wrap gap-1">
            {exclude.map((item) => (
              <InfoPill key={item.label} label={item.label} tone={item.tone ?? "muted"} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Compact step-by-step arrow flow: [A] → [B] → [C]. */
export function FlowVisual({
  steps,
  caption,
}: {
  steps: { label: string; tone?: InfoTone }[];
  caption?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1">
        {steps.map((step, i) => (
          <span key={`${step.label}-${i}`} className="inline-flex items-center gap-1">
            {i > 0 && <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />}
            <InfoPill label={step.label} tone={step.tone ?? "slate"} />
          </span>
        ))}
      </div>
      {caption && <p className="text-[11px] leading-snug text-slate-500">{caption}</p>}
    </div>
  );
}

/** 2-endpoint timeline: [Start] ─── label ───▶ [End]. */
export function TimelineVisual({
  start,
  end,
  spanLabel,
  tone = "blue",
  startTone = "slate",
  endTone = "blue",
}: {
  start: string;
  end: string;
  spanLabel?: string;
  tone?: "blue" | "amber" | "rose" | "emerald" | "violet";
  startTone?: InfoTone;
  endTone?: InfoTone;
}) {
  const lineClass =
    tone === "amber"
      ? "bg-amber-300"
      : tone === "rose"
        ? "bg-rose-300"
        : tone === "emerald"
          ? "bg-emerald-300"
          : tone === "violet"
            ? "bg-violet-300"
            : "bg-blue-300";

  const labelClass =
    tone === "amber"
      ? "text-amber-700"
      : tone === "rose"
        ? "text-rose-700"
        : tone === "emerald"
          ? "text-emerald-700"
          : tone === "violet"
            ? "text-violet-700"
            : "text-blue-700";

  return (
    <div className="flex items-center gap-1.5">
      <InfoPill label={start} tone={startTone} />
      <div className="flex min-w-[44px] flex-1 flex-col items-center">
        {spanLabel && (
          <span className={cn("mb-0.5 whitespace-nowrap text-[10px] font-semibold", labelClass)}>
            {spanLabel}
          </span>
        )}
        <div className="flex w-full items-center">
          <span className={cn("h-0.5 flex-1 rounded-full", lineClass)} />
          <ArrowRight className={cn("-ml-1 h-3 w-3 shrink-0", labelClass)} />
        </div>
      </div>
      <InfoPill label={end} tone={endTone} />
    </div>
  );
}

/** Visual ratio / equation row: [Numerator] ÷ [Denominator] = [Result]. */
export function FormulaVisual({
  left,
  operator = "÷",
  right,
  result,
  leftTone = "emerald",
  rightTone = "slate",
  resultTone = "emerald",
}: {
  left: string;
  operator?: string;
  right: string;
  result?: string;
  leftTone?: InfoTone;
  rightTone?: InfoTone;
  resultTone?: InfoTone;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <InfoPill label={left} tone={leftTone} />
      <span className="text-[11px] font-bold text-slate-400">{operator}</span>
      <InfoPill label={right} tone={rightTone} />
      {result && (
        <>
          <span className="text-[11px] font-bold text-slate-400">=</span>
          <InfoPill label={result} tone={resultTone} />
        </>
      )}
    </div>
  );
}

/** Compact priority fallback: 1. Primary → 2. Fallback. */
export function FallbackVisual({
  primary,
  fallback,
  primaryTone = "blue",
}: {
  primary: string;
  fallback: string;
  primaryTone?: InfoTone;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="inline-flex items-center gap-1">
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-900 text-[9.5px] font-bold text-white">
          1
        </span>
        <InfoPill label={primary} tone={primaryTone} />
      </span>
      <span className="text-[10px] font-medium text-slate-400">else</span>
      <span className="inline-flex items-center gap-1">
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-[9.5px] font-bold text-slate-700">
          2
        </span>
        <InfoPill label={fallback} tone="slate" />
      </span>
    </div>
  );
}

/** Tiny swatch key for stacked / multi-segment charts. */
export function SwatchVisual({
  items,
}: {
  items: { color: string; label: string; muted?: boolean }[];
}) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5">
      {items.map((item) => (
        <span
          key={item.label}
          className={cn(
            "inline-flex items-center gap-1.5 text-[11px] font-medium",
            item.muted ? "text-slate-400 line-through" : "text-slate-700",
          )}
        >
          <span
            aria-hidden
            className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
            style={{ background: item.color }}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

/** Compact dot-plot illustrating median resisting an outlier. */
export function MedianDotVisual() {
  return (
    <div className="space-y-1">
      <div className="relative flex h-5 items-center">
        <div className="h-0.5 w-full rounded-full bg-slate-200" />
        {[12, 22, 34, 44, 88].map((left, idx) => {
          const isMedian = idx === 2;
          const isOutlier = idx === 4;
          return (
            <span
              key={left}
              style={{ left: `${left}%` }}
              className={cn(
                "absolute -translate-x-1/2 rounded-full",
                isMedian
                  ? "h-3 w-3 bg-violet-600 ring-2 ring-violet-200"
                  : isOutlier
                    ? "h-2 w-2 border border-dashed border-slate-400 bg-white"
                    : "h-2 w-2 bg-slate-400",
              )}
            />
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[10px] font-medium">
        <span className="text-violet-700">● Median (middle)</span>
        <span className="text-slate-400">○ Old outlier ignored</span>
      </div>
    </div>
  );
}

/** Compact footnote chip inside an InfoVisual. */
export function InfoTag({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "emerald" | "amber" | "blue" | "rose";
}) {
  const cls =
    tone === "emerald"
      ? "bg-emerald-50/80 text-emerald-800 border-emerald-200/80"
      : tone === "amber"
        ? "bg-amber-50/80 text-amber-800 border-amber-200/80"
        : tone === "blue"
          ? "bg-blue-50/80 text-blue-800 border-blue-200/80"
          : tone === "rose"
            ? "bg-rose-50/80 text-rose-800 border-rose-200/80"
            : "bg-slate-50 text-slate-600 border-slate-200/80";

  return (
    <div className={cn("rounded-lg border px-2 py-1 text-[11px] font-medium leading-snug", cls)}>
      {children}
    </div>
  );
}

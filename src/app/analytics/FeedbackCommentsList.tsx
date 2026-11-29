// src/app/analytics/FeedbackCommentsList.tsx
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { AlertTriangle, ExternalLink, MessageSquareQuote, Search, Star } from "lucide-react";
import type { FeedbackCommentEntry } from "@/lib/reports/metrics";
import { ChartCard, EmptyState } from "./ui";
import { InfoFrame, ScopeVisual } from "@/components/insight/InfoVisuals";
import { cn } from "@/lib/utils";

type FilterTab = "comments" | "flagged" | "all";

const RATING_ITEMS: { key: keyof FeedbackCommentEntry["ratings"]; label: string }[] = [
  { key: "preProduction", label: "Pre-prod" },
  { key: "communication", label: "Comm" },
  { key: "quality", label: "Quality" },
  { key: "timeliness", label: "Timeliness" },
  { key: "finalProduct", label: "Final" },
  { key: "recommendation", label: "Recommend" },
];

function formatSubmittedDate(iso: string): string {
  try {
    return format(parseISO(iso), "d MMM yyyy");
  } catch {
    return iso.slice(0, 10);
  }
}

export default function FeedbackCommentsList({
  entries,
}: {
  entries: FeedbackCommentEntry[];
}) {
  const withCommentsCount = useMemo(
    () => entries.filter((e) => Boolean(e.improvementAspects || e.overallComments)).length,
    [entries],
  );
  const flaggedCount = useMemo(
    () => entries.filter((e) => e.needsImprovement).length,
    [entries],
  );

  const [tab, setTab] = useState<FilterTab>(withCommentsCount > 0 ? "comments" : "all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (tab === "comments" && !e.improvementAspects && !e.overallComments) return false;
      if (tab === "flagged" && !e.needsImprovement) return false;
      if (!q) return true;
      const haystack = [
        e.courseName,
        e.lecturerName ?? "",
        e.facultyName ?? "",
        e.termName ?? "",
        e.improvementAspects ?? "",
        e.overallComments ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, tab, query]);

  if (entries.length === 0) {
    return (
      <ChartCard title="Lecturer comments & suggestions">
        <EmptyState icon={<MessageSquareQuote className="h-8 w-8" />} title="No feedback forms in this selection">
          Once lecturers submit the post-project feedback form, their comments and improvement notes appear here.
        </EmptyState>
      </ChartCard>
    );
  }

  return (
    <ChartCard
      title="Lecturer comments & suggestions"
      titleNote={
        <InfoFrame title="Comments filter">
          <ScopeVisual
            include={[{ label: "1 form / finished project", tone: "blue" }]}
            exclude={[{ label: "Placeholders like '-'", tone: "muted" }]}
          />
        </InfoFrame>
      }
      coverage={{
        label: `${withCommentsCount} of ${entries.length} left written comments`,
        note:
          flaggedCount > 0
            ? `${flaggedCount} ${flaggedCount === 1 ? "lecturer" : "lecturers"} flagged an aspect for improvement.`
            : "No lecturers flagged an aspect needing improvement in this selection.",
      }}
    >
      {/* Filter tabs + search */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterPill
            active={tab === "comments"}
            onClick={() => setTab("comments")}
            label="With comments"
            count={withCommentsCount}
          />
          <FilterPill
            active={tab === "flagged"}
            onClick={() => setTab("flagged")}
            label="Needs improvement"
            count={flaggedCount}
            tone={flaggedCount > 0 ? "amber" : "neutral"}
          />
          <FilterPill
            active={tab === "all"}
            onClick={() => setTab("all")}
            label="All responses"
            count={entries.length}
          />
        </div>
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search comments or course..."
            className="h-8 w-full rounded-lg border border-gray-200 bg-white pl-8 pr-2.5 text-xs text-gray-800 placeholder:text-gray-400 focus:border-[var(--brand)] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/50 px-4 py-8 text-center text-sm text-gray-500">
          {query.trim()
            ? `No feedback matching "${query.trim()}".`
            : tab === "flagged"
              ? "No responses were flagged for improvement in this selection."
              : "No written comments were left in this selection — switch to 'All responses' to view ratings-only submissions."}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => {
            const hasText = Boolean(entry.improvementAspects || entry.overallComments);
            const scoreTone =
              entry.overallScore == null
                ? "bg-gray-100 text-gray-600 border-gray-200"
                : entry.overallScore >= 4.5
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : entry.overallScore >= 3.8
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-rose-50 text-rose-800 border-rose-200";

            return (
              <article
                key={entry.projectId}
                className={cn(
                  "rounded-xl border bg-white p-4 transition-colors",
                  entry.needsImprovement
                    ? "border-amber-200/90"
                    : "border-gray-200/90",
                )}
              >
                {/* Header row: Course + Lecturer/Faculty/Term on left, Score + Flag on right */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/projects/${entry.projectId}`}
                        className="group inline-flex items-center gap-1 text-sm font-semibold text-gray-900 hover:text-[var(--brand)]"
                      >
                        <span className="truncate">{entry.courseName}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gray-400 transition-colors group-hover:text-[var(--brand)]" />
                      </Link>
                      {entry.termName && (
                        <span className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11px] font-medium text-gray-600">
                          Term {entry.termName}
                        </span>
                      )}
                      {entry.facultyName && (
                        <span className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11px] font-medium text-gray-600">
                          {entry.facultyName}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {entry.lecturerName ? `${entry.lecturerName} · ` : ""}
                      Submitted {formatSubmittedDate(entry.submittedAt)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {entry.needsImprovement && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        <AlertTriangle className="h-3 w-3" />
                        Needs improvement
                      </span>
                    )}
                    {entry.overallScore != null && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums",
                          scoreTone,
                        )}
                      >
                        <Star className="h-3 w-3 fill-current" />
                        {entry.overallScore.toFixed(1)} / 5
                      </span>
                    )}
                  </div>
                </div>

                {/* Compact per-category rating breakdown */}
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-100 pt-2.5 text-[11px]">
                  {RATING_ITEMS.map(({ key, label }) => {
                    const val = entry.ratings[key];
                    if (val == null) return null;
                    const isLow = val <= 3;
                    const isMid = val === 4;
                    return (
                      <span
                        key={key}
                        className={cn(
                          "inline-flex items-center gap-1 tabular-nums",
                          isLow
                            ? "rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700"
                            : isMid
                              ? "font-medium text-amber-700"
                              : "text-gray-500",
                        )}
                      >
                        <span>{label}</span>
                        <span className="font-semibold">{val}</span>
                      </span>
                    );
                  })}
                </div>

                {/* Qualitative quotes */}
                {hasText ? (
                  <div className="mt-3 space-y-2.5">
                    {entry.improvementAspects && (
                      <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                          What could be improved
                        </p>
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-800">
                          {entry.improvementAspects}
                        </p>
                      </div>
                    )}
                    {entry.overallComments && (
                      <div className="rounded-lg border border-gray-200/80 bg-gray-50/70 px-3.5 py-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                          Overall experience
                        </p>
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-800">
                          {entry.overallComments}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-2.5 text-xs italic text-gray-400">
                    Ratings only — no written comment left.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </ChartCard>
  );
}

function FilterPill({
  active,
  onClick,
  label,
  count,
  tone = "neutral",
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  tone?: "neutral" | "amber";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? tone === "amber"
            ? "border-amber-300 bg-amber-100 text-amber-900"
            : "border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-ink)]"
          : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900",
      )}
    >
      <span>{label}</span>
      <span
        className={cn(
          "rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums",
          active
            ? tone === "amber"
              ? "bg-amber-200/80 text-amber-900"
              : "bg-white/80 text-[var(--brand-ink)]"
            : "bg-gray-100 text-gray-600",
        )}
      >
        {count}
      </span>
    </button>
  );
}

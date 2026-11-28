'use client';

import React, { useMemo, useState } from 'react';
import { Award, ExternalLink, MessageSquareText, Play } from 'lucide-react';
import {
  PEER_REVIEW_CRITERIA,
  formatVideoDuration,
  summarizePeerReviewsForEditor,
  type AnonymizedPeerReviewResult,
} from '@/lib/peer-review';
import { formatDate } from '@/lib/dates';

interface MyScoresTabProps {
  userId: string;
  results: AnonymizedPeerReviewResult[];
}

export function MyScoresTab({ userId, results }: MyScoresTabProps) {
  const myRows = useMemo(
    () => results.filter((r) => r.editor_id === userId && r.cycle_status === 'Closed'),
    [results, userId],
  );

  const cycleOptions = useMemo(() => {
    const map = new Map<number, { id: number; name: string; period_start: string }>();
    for (const r of myRows) {
      if (!map.has(r.cycle_id)) {
        map.set(r.cycle_id, {
          id: r.cycle_id,
          name: r.cycle_name,
          period_start: r.period_start,
        });
      }
    }
    return [...map.values()].sort((a, b) => b.period_start.localeCompare(a.period_start));
  }, [myRows]);

  const [selectedCycleId, setSelectedCycleId] = useState<string>('all');

  const filteredRows = useMemo(() => {
    if (selectedCycleId === 'all') return myRows;
    const id = Number(selectedCycleId);
    return myRows.filter((r) => r.cycle_id === id);
  }, [myRows, selectedCycleId]);

  const summary = useMemo(
    () => summarizePeerReviewsForEditor(filteredRows, userId),
    [filteredRows, userId],
  );

  if (!summary) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          <Award className="h-5 w-5" />
        </div>
        <h2 className="font-display mt-4 text-base font-bold text-slate-900">
          No published peer review scores yet
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed text-slate-500">
          Once a semester peer review cycle is closed by an Admin, your anonymized scores across all
          five criteria and the videos reviewed will appear here and on your Individual Report.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top filter & overall summary */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-[17px] font-bold tracking-tight text-slate-900">
              Your peer quality scores
            </h2>
            <p className="mt-0.5 text-[13px] text-slate-500">
              Based on {summary.reviewCount}{' '}
              {summary.reviewCount === 1 ? 'review' : 'reviews'} across {summary.uniqueVideoCount}{' '}
              sampled {summary.uniqueVideoCount === 1 ? 'video' : 'videos'}
            </p>
          </div>

          {cycleOptions.length > 1 && (
            <select
              aria-label="Filter scores by cycle"
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[13px] font-medium text-slate-800 focus:border-[var(--brand)] focus:outline-none"
            >
              <option value="all">All closed cycles ({cycleOptions.length})</option>
              {cycleOptions.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Connected 6-tile score strip: Overall + 5 criteria */}
        <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
          <div className="bg-blue-50/40 p-5">
            <p className="text-xs font-medium text-blue-700">Overall average</p>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                {summary.overallScore != null ? summary.overallScore.toFixed(1) : '—'}
              </span>
              <span className="text-xs font-medium text-slate-400">/ 5</span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-blue-100">
              <div
                className="h-full rounded-full bg-[var(--brand)]"
                style={{ width: `${((summary.overallScore ?? 0) / 5) * 100}%` }}
              />
            </div>
          </div>

          {summary.criteria.map((c) => (
            <div key={c.key} className="p-5">
              <p className="truncate text-xs font-medium text-slate-500" title={c.label}>
                {c.shortLabel}
              </p>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {c.score != null ? c.score.toFixed(1) : '—'}
                </span>
                <span className="text-xs font-medium text-slate-400">/ 5</span>
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-slate-700"
                  style={{ width: `${((c.score ?? 0) / 5) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Reviewed Videos Breakdown */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-6 py-4">
          <h3 className="font-display text-[15px] font-bold text-slate-900">
            Reviewed videos ({summary.videos.length})
          </h3>
        </div>

        <div className="divide-y divide-slate-100">
          {summary.videos.map((item, idx) => {
            const dur = formatVideoDuration(item.duration_minutes, item.duration_seconds);
            return (
              <div key={`${item.cycle_id}-${item.video_id}-${idx}`} className="space-y-3 p-5 sm:px-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-display truncate text-[15px] font-bold text-slate-900">
                        {item.video_title}
                      </h4>
                      {item.video_link && (
                        <a
                          href={item.video_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[var(--brand)] transition-colors duration-150 hover:bg-blue-100/80"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>Watch video</span>
                          <ExternalLink className="h-3 w-3 opacity-75" />
                        </a>
                      )}
                    </div>
                    <p className="mt-0.5 text-[13px] text-slate-500">
                      {item.course_name}
                      {dur ? ` · ${dur}` : ''}
                      {' · '}
                      {item.cycle_name}
                      {item.submitted_at ? ` · Reviewed ${formatDate(item.submitted_at)}` : ''}
                    </p>
                  </div>

                  {item.overall != null && (
                    <div className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-right tabular-nums">
                      <span className="font-display text-base font-bold text-slate-900">
                        {item.overall.toFixed(1)}
                      </span>
                      <span className="ml-0.5 text-xs text-slate-400">/ 5</span>
                    </div>
                  )}
                </div>

                {/* 5-criterion compact scores */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {PEER_REVIEW_CRITERIA.map((c) => {
                    const s = item.scores[c.key];
                    return (
                      <div
                        key={c.key}
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                      >
                        <span className="truncate text-slate-600">{c.shortLabel}</span>
                        <span className="ml-2 font-bold text-slate-900 tabular-nums">
                          {s != null ? `${s}/5` : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {item.notes && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-[13px] leading-relaxed text-slate-700">
                    <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <p className="whitespace-pre-wrap">{item.notes}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

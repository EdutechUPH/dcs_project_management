// src/app/analytics/KeyMetrics.tsx
"use client";

import { PlaySquare, Clock, Timer, Layers, Star } from "lucide-react";
import { type KeyMetricsData } from "@/lib/types";
import { StatTile } from "./ui";
import {
  FlowVisual,
  InfoFrame,
  InfoPill,
  MedianDotVisual,
  ScopeVisual,
  TimelineVisual,
} from "@/components/insight/InfoVisuals";
import { SERIES, STATUS, compactNumber, formatMinutes } from "./chart-theme";

type KeyMetricsProps = { data: KeyMetricsData | null };

export default function KeyMetrics({ data }: KeyMetricsProps) {
  if (!data) return null;

  // Exact fractional minutes — matches `formatMinutes()` rounding on Team Performance & Reports
  // (previously `Math.floor(seconds / 60)` caused a 1-minute drift between Tab 1 and Tab 2).
  const totalMinutes =
    (data.total_duration_minutes || 0) + (data.total_duration_seconds || 0) / 60;
  const avgLength =
    data.total_videos_completed > 0 ? totalMinutes / data.total_videos_completed : 0;

  const satisfaction = data.avg_satisfaction_score;
  const satisfactionTone =
    satisfaction == null ? "neutral" : satisfaction >= 4.5 ? "good" : satisfaction >= 3.5 ? "warning" : "critical";

  const cycle = data.median_cycle_days;

  // Accent colours give the five tiles distinct identities so the row can be scanned. Taken
  // from the categorical palette in slot order, matching the dashboard tiles; the satisfaction
  // tile accents on its own state because that is the one figure here that can be bad.
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      <StatTile
        hero
        label="Videos completed"
        value={compactNumber(data.total_videos_completed)}
        icon={<PlaySquare className="h-4 w-4" />}
        accent={SERIES[0]}
        hint={data.completion_sparkline.length > 1 ? "Trend: recent weeks" : "Approved as done"}
        note={
          <InfoFrame title="Counted completions">
            <FlowVisual
              steps={[
                { label: "Lecturer Approved", tone: "emerald" },
                { label: "Weekly Sparkline", tone: "blue" },
              ]}
            />
            <ScopeVisual exclude={[{ label: "No approval date logged", tone: "muted" }]} />
          </InfoFrame>
        }
        sparkline={data.completion_sparkline}
      />

      <StatTile
        label="Runtime produced"
        value={formatMinutes(totalMinutes)}
        icon={<Clock className="h-4 w-4" />}
        accent={SERIES[2]}
        hint={
          data.total_videos_completed > 0
            ? `${avgLength.toFixed(1)} min per video`
            : "No finished videos yet"
        }
        note={
          <InfoFrame title="Runtime sources">
            <ScopeVisual
              include={[
                { label: "Studio Editing", tone: "blue" },
                { label: "AI Video", tone: "violet" },
              ]}
              exclude={[{ label: "Translation (re-used footage)", tone: "muted" }]}
            />
          </InfoFrame>
        }
      />

      <StatTile
        label="Median cycle time"
        value={cycle == null ? "—" : cycle.toFixed(0)}
        unit={cycle == null ? undefined : cycle === 1 ? "day" : "days"}
        icon={<Timer className="h-4 w-4" />}
        accent={SERIES[6]}
        hint={
          cycle == null
            ? "Not measurable yet"
            : `Across ${data.cycle_sample} measurable ${data.cycle_sample === 1 ? "video" : "videos"}`
        }
        note={
          <InfoFrame title="Turnaround window">
            <TimelineVisual
              start="Logged"
              end="Approved"
              spanLabel="calendar days"
              tone="violet"
              startTone="slate"
              endTone="emerald"
            />
            <MedianDotVisual />
          </InfoFrame>
        }
      />

      <StatTile
        label="In production"
        value={compactNumber(data.active_videos)}
        icon={<Layers className="h-4 w-4" />}
        accent={SERIES[1]}
        hint={`${data.videos_in_review ?? 0} in review`}
        note={
          <InfoFrame title="Open workload">
            <ScopeVisual
              include={[
                { label: "Active", tone: "blue" },
                { label: "In Review", tone: "amber" },
              ]}
              exclude={[
                { label: "Pending", tone: "muted" },
                { label: "Cancelled", tone: "muted" },
              ]}
            />
          </InfoFrame>
        }
      />

      <StatTile
        label="Avg. satisfaction"
        value={satisfaction == null ? "—" : satisfaction.toFixed(2)}
        unit={satisfaction == null ? undefined : "/5"}
        tone={satisfactionTone}
        icon={<Star className="h-4 w-4" />}
        accent={
          satisfaction == null
            ? SERIES[3]
            : satisfactionTone === "good"
              ? STATUS.good
              : satisfactionTone === "warning"
                ? STATUS.warning
                : STATUS.critical
        }
        meter={satisfaction == null ? null : (satisfaction / 5) * 100}
        hint="Across all 5 feedback categories"
        note={
          <InfoFrame title="Mean of 5 rated areas">
            <div className="flex flex-wrap gap-1">
              <InfoPill label="Pre-prod" tone="blue" />
              <InfoPill label="Communication" tone="blue" />
              <InfoPill label="Quality" tone="blue" />
              <InfoPill label="Timeliness" tone="blue" />
              <InfoPill label="Final product" tone="blue" />
            </div>
          </InfoFrame>
        }
      />
    </div>
  );
}

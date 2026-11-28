// src/lib/peer-review.ts
//
// Shared domain types, rubric definitions, randomized assignment engine, and
// score-aggregation helpers for the semesterly blind Peer Review system.
//
// Used by:
//   - `/quality` (review queue, editor's anonymized scores, Admin cycle manager)
//   - `/reports` (`MemberReport.tsx` — printed Individual Report peer-review block)

import { isTranslationOnlyProject, isVideoAi } from './project-categories';

// ---------------------------------------------------------------------------
// Rubric (5 criteria, 1–5 scale)
// ---------------------------------------------------------------------------

export type PeerReviewScoreKey =
  | 'score_lighting'
  | 'score_framing'
  | 'score_typography_layout'
  | 'score_sound'
  | 'score_additional_values';

export interface PeerReviewCriterion {
  key: PeerReviewScoreKey;
  label: string;
  shortLabel: string;
  guidance: string;
}

export const PEER_REVIEW_CRITERIA: readonly PeerReviewCriterion[] = [
  {
    key: 'score_lighting',
    label: 'Lighting',
    shortLabel: 'Lighting',
    guidance: 'Exposure, natural skin tone, 3-point balance, and visual depth.',
  },
  {
    key: 'score_framing',
    label: 'Framing',
    shortLabel: 'Framing',
    guidance: 'Camera angle, headroom, composition, focus, and multi-cam cuts.',
  },
  {
    key: 'score_typography_layout',
    label: 'Typography & Layout',
    shortLabel: 'Typography',
    guidance: 'DCS approved fonts, text legibility, lower thirds, and on-screen hierarchy.',
  },
  {
    key: 'score_sound',
    label: 'Sound',
    shortLabel: 'Sound',
    guidance: 'Voice clarity, balanced volume levels, clean noise floor, and audio sync.',
  },
  {
    key: 'score_additional_values',
    label: 'Additional Values',
    shortLabel: 'Additional values',
    guidance: 'Animations, motion graphics, B-roll, or visual aids that strengthen learning.',
  },
] as const;

export const SCORE_SCALE_LABELS: Record<number, string> = {
  1: 'Needs major work',
  2: 'Below standard',
  3: 'Meets standard',
  4: 'Strong',
  5: 'Exemplary',
};

// ---------------------------------------------------------------------------
// Core Types
// ---------------------------------------------------------------------------

export type PeerReviewCycleStatus = 'Draft' | 'Open' | 'Closed';
export type PeerReviewAssignmentStatus = 'Pending' | 'Submitted';
export type PeerReviewEvaluatorGroup = 'editor' | 'non_editor';

export type PeerReviewSelectionTier =
  | 'ideal'
  | 'ai_or_translation'
  | 'duration_fallback'
  | 'in_review_fallback'
  | 'own_project_fallback'
  | 'term_fallback'
  | 'reuse_fallback';

export interface PeerReviewCycle {
  id: number;
  name: string;
  term_id: number | null;
  period_start: string;
  period_end: string;
  due_date: string | null;
  status: PeerReviewCycleStatus;
  non_editor_quota: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  closed_at: string | null;
}

/** Evaluator's blind assignment card — deliberately contains NO `editor_id`. */
export interface BlindPeerReviewTask {
  id: number;
  cycle_id: number;
  status: PeerReviewAssignmentStatus;
  video_id: number;
  video_title: string;
  video_link: string | null;
  duration_minutes: number | null;
  duration_seconds: number | null;
  course_name: string;
  score_lighting: number | null;
  score_framing: number | null;
  score_typography_layout: number | null;
  score_sound: number | null;
  score_additional_values: number | null;
  notes: string | null;
  submitted_at: string | null;
}

/** Full assignment row visible ONLY to Admins (and Supabase SQL). */
export interface AdminPeerReviewAssignment {
  id: number;
  cycle_id: number;
  evaluator_id: string;
  editor_id: string;
  video_id: number;
  evaluator_group: PeerReviewEvaluatorGroup;
  selection_tier: string | null;
  status: PeerReviewAssignmentStatus;
  score_lighting: number | null;
  score_framing: number | null;
  score_typography_layout: number | null;
  score_sound: number | null;
  score_additional_values: number | null;
  notes: string | null;
  submitted_at: string | null;
  video_title: string;
  video_link: string | null;
  duration_minutes: number | null;
  duration_seconds: number | null;
  course_name: string;
}

/** Anonymized row returned by `public.get_peer_review_results()` RPC. */
export interface AnonymizedPeerReviewResult {
  cycle_id: number;
  cycle_name: string;
  cycle_status: PeerReviewCycleStatus;
  term_id: number | null;
  period_start: string;
  period_end: string;
  closed_at: string | null;
  editor_id: string;
  video_id: number;
  video_title: string;
  video_link: string | null;
  duration_minutes: number | null;
  duration_seconds: number | null;
  course_name: string;
  score_lighting: number | null;
  score_framing: number | null;
  score_typography_layout: number | null;
  score_sound: number | null;
  score_additional_values: number | null;
  notes: string | null;
  submitted_at: string | null;
}

export interface PeerReviewProfileOption {
  id: string;
  full_name: string;
  role: string | null;
  default_project_role?: string | null;
  is_active?: boolean | null;
}

// ---------------------------------------------------------------------------
// Participant Classification
// ---------------------------------------------------------------------------

/**
 * Splits active team members into default Peer Review groups based on existing
 * `profiles.role` and `profiles.default_project_role` fields:
 *   - `editors`: Digital Content Specialists without a non-editing specialty
 *   - `nonEditors`: Instructional Designers + Sound Engineer + Graphic Designer
 *     (and any other non-editor DCS specialist)
 *   - `admins`: Admin accounts (excluded by default, opt-in per cycle)
 */
export function classifyPeerReviewParticipants<T extends PeerReviewProfileOption>(
  profiles: readonly T[],
): {
  editors: T[];
  nonEditors: T[];
  admins: T[];
} {
  const editors: T[] = [];
  const nonEditors: T[] = [];
  const admins: T[] = [];

  for (const p of profiles) {
    if (p.is_active === false) continue;
    if (!p.role) continue;

    if (p.role === 'Admin') {
      admins.push(p);
    } else if (p.role === 'Instructional Designer') {
      nonEditors.push(p);
    } else if (p.role === 'Digital Content Specialist') {
      const spec = (p.default_project_role ?? '').trim();
      if (!spec || spec === 'Main Editor / Videographer') {
        editors.push(p);
      } else {
        nonEditors.push(p);
      }
    }
  }

  const byName = (a: T, b: T) => (a.full_name ?? '').localeCompare(b.full_name ?? '');
  editors.sort(byName);
  nonEditors.sort(byName);
  admins.sort(byName);

  return { editors, nonEditors, admins };
}

// ---------------------------------------------------------------------------
// Randomization Engine
// ---------------------------------------------------------------------------

export interface CandidateVideoInput {
  id: number;
  project_id: number;
  title: string;
  status: string;
  main_editor_id: string | null;
  duration_minutes: number | null;
  duration_seconds: number | null;
  video_link: string | null;
  delivered_at?: string | null;
  completed_at?: string | null;
  is_ai_video?: boolean | null;
  /** Latest 'Approved' log timestamp if available. */
  approved_at?: string | null;
  /** Parent project metadata. */
  project_term_id: number | null;
  project_status: string | null;
  project_type?: string | null;
  project_work_scope?: string[] | null;
  /** Profile IDs assigned on the parent project (used for ID fresh-eyes priority). */
  project_member_ids: string[];
}

export interface GeneratedPeerAssignment {
  evaluator_id: string;
  editor_id: string;
  video_id: number;
  evaluator_group: PeerReviewEvaluatorGroup;
  selection_tier: PeerReviewSelectionTier;
}

export interface GenerateAssignmentsInput {
  editorIds: string[];
  nonEditorIds: string[];
  nonEditorQuota: 1 | 2;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;   // YYYY-MM-DD
  termId?: number | null;
  videos: CandidateVideoInput[];
}

export interface GenerateAssignmentsOutput {
  assignments: GeneratedPeerAssignment[];
  warnings: string[];
  stats: {
    editorAssignments: number;
    nonEditorAssignments: number;
    uniqueVideos: number;
    aiOrTranslationCount: number;
    fallbackCount: number;
    reusedVideoCount: number;
  };
}

/** Fisher-Yates shuffle returning a new array. */
function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function durationSecondsOf(v: {
  duration_minutes: number | null;
  duration_seconds: number | null;
}): number | null {
  if (v.duration_minutes == null && v.duration_seconds == null) return null;
  const total = (v.duration_minutes ?? 0) * 60 + (v.duration_seconds ?? 0);
  return total > 0 ? total : null;
}

function isIdealDuration(sec: number | null): boolean {
  return sec != null && sec >= 60 && sec <= 600;
}

/** Distance in seconds from the preferred [60, 600]s band (0 if inside). */
function distanceFromIdealDuration(sec: number | null): number {
  if (sec == null) return 999_999;
  if (sec < 60) return 60 - sec;
  if (sec > 600) return sec - 600;
  return 0;
}

function effectiveCompletionDateMs(v: CandidateVideoInput): number | null {
  const raw = v.completed_at || v.approved_at || v.delivered_at || null;
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : ms;
}

const MAX_SOFT_AI_TRANSLATION_IN_CYCLE = 2;

/**
 * Generates randomized, blind peer-review assignments for one semester cycle:
 *   1. Every participating video editor receives 1 video from every other editor.
 *   2. Every participating non-editor receives `nonEditorQuota` (1 or 2) videos
 *      from distinct editors, balanced evenly across the editor roster.
 *   3. Priority rules per pick:
 *        - Must have a non-empty `video_link` and belong to the target editor.
 *        - Prefer videos not yet assigned anywhere in the cycle (`usedVideoIds`).
 *        - For non-editors (especially IDs), prioritize projects they were NOT
 *          assigned to (`!project_member_ids.includes(evaluatorId)`), falling
 *          back only if needed.
 *        - Prefer videos completed (or delivered, for pre-trigger rows) within
 *          `[periodStart, periodEnd]`, lecturer-approved (`Done`), and 1–10 min.
 *        - Deprioritize AI / Translation-only videos (still allowing up to ~1–2
 *          when available so quality is still spot-checked).
 */
export function generatePeerReviewAssignments(
  input: GenerateAssignmentsInput,
): GenerateAssignmentsOutput {
  const editorIds = [...new Set(input.editorIds)];
  const editorSet = new Set(editorIds);
  const nonEditorIds = [...new Set(input.nonEditorIds)].filter((id) => !editorSet.has(id));

  const startMs = Date.parse(`${input.periodStart}T00:00:00.000Z`);
  const endMs = Date.parse(`${input.periodEnd}T23:59:59.999Z`);

  type EnrichedVideo = CandidateVideoInput & {
    sec: number | null;
    idealDuration: boolean;
    inWindow: boolean;
    isDone: boolean;
    isReview: boolean;
    isAiOrTranslation: boolean;
    memberSet: Set<string>;
    effectiveMs: number | null;
  };

  // Pre-filter to watchable videos owned by participating editors, excluding Cancelled projects.
  const byEditor = new Map<string, EnrichedVideo[]>();
  for (const id of editorIds) byEditor.set(id, []);

  for (const v of input.videos) {
    if (!v.main_editor_id || !editorSet.has(v.main_editor_id)) continue;
    if (!v.video_link || !v.video_link.trim()) continue;
    if (v.project_status === 'Cancelled') continue;

    const sec = durationSecondsOf(v);
    const effMs = effectiveCompletionDateMs(v);
    const inWindow =
      effMs != null && !Number.isNaN(startMs) && !Number.isNaN(endMs)
        ? effMs >= startMs && effMs <= endMs
        : false;
    const isAiOrTranslation =
      isVideoAi(v, v.project_work_scope) ||
      isTranslationOnlyProject({
        project_type: v.project_type,
        work_scope: v.project_work_scope,
      });

    byEditor.get(v.main_editor_id)!.push({
      ...v,
      sec,
      idealDuration: isIdealDuration(sec),
      inWindow,
      isDone: v.status === 'Done',
      isReview: v.status === 'Review',
      isAiOrTranslation,
      memberSet: new Set(v.project_member_ids),
      effectiveMs: effMs,
    });
  }

  const usedVideoIds = new Set<number>();
  const evaluatorAssignedVideos = new Map<string, Set<number>>();
  const assignments: GeneratedPeerAssignment[] = [];
  const warnings: string[] = [];
  let aiOrTranslationCount = 0;
  let fallbackCount = 0;
  let reusedVideoCount = 0;

  const markUsed = (evaluatorId: string, videoId: number) => {
    usedVideoIds.add(videoId);
    const set = evaluatorAssignedVideos.get(evaluatorId) ?? new Set<number>();
    set.add(videoId);
    evaluatorAssignedVideos.set(evaluatorId, set);
  };

  /**
   * Pick one video from `targetEditorId` for `evaluatorId` using tiered
   * fallback rules.
   */
  const pickVideoFor = (
    evaluatorId: string,
    targetEditorId: string,
    preferFreshProject: boolean,
  ): { video: EnrichedVideo; tier: PeerReviewSelectionTier; reused: boolean } | null => {
    const pool = byEditor.get(targetEditorId) ?? [];
    if (pool.length === 0) return null;

    const alreadyAssignedToEvaluator = evaluatorAssignedVideos.get(evaluatorId) ?? new Set<number>();

    const pickFromBucket = (
      candidates: EnrichedVideo[],
      allowWeightedAiMix: boolean,
    ): { video: EnrichedVideo; pickedAi: boolean } | null => {
      if (candidates.length === 0) return null;

      const regular = shuffle(candidates.filter((v) => !v.isAiOrTranslation));
      const aiTrans = shuffle(candidates.filter((v) => v.isAiOrTranslation));

      if (regular.length === 0) {
        return { video: aiTrans[0], pickedAi: true };
      }

      // Deprioritize AI/Translation: normally pick regular studio videos, while
      // giving AI/Translation a small ~15% chance (capped at 2 per cycle) so
      // the team still spot-checks 1–2 of them when they exist in the window.
      if (
        allowWeightedAiMix &&
        aiTrans.length > 0 &&
        aiOrTranslationCount < MAX_SOFT_AI_TRANSLATION_IN_CYCLE &&
        Math.random() < 0.15
      ) {
        return { video: aiTrans[0], pickedAi: true };
      }

      return { video: regular[0], pickedAi: false };
    };

    const runTiers = (
      baseCandidates: EnrichedVideo[],
      isOwnProjectFallback: boolean,
      reused: boolean,
    ): { video: EnrichedVideo; tier: PeerReviewSelectionTier; reused: boolean } | null => {
      if (baseCandidates.length === 0) return null;

      // Tier 1: In completion window + lecturer-approved (Done) + 1–10 min
      const t1 = baseCandidates.filter((v) => v.inWindow && v.isDone && v.idealDuration);
      const p1 = pickFromBucket(t1, true);
      if (p1) {
        return {
          video: p1.video,
          tier: reused
            ? 'reuse_fallback'
            : isOwnProjectFallback
              ? 'own_project_fallback'
              : p1.pickedAi
                ? 'ai_or_translation'
                : 'ideal',
          reused,
        };
      }

      // Tier 2: In completion window + Done + any duration (prefer closest to 1–10m)
      const t2 = baseCandidates
        .filter((v) => v.inWindow && v.isDone)
        .sort((a, b) => {
          if (a.isAiOrTranslation !== b.isAiOrTranslation) {
            return a.isAiOrTranslation ? 1 : -1;
          }
          return distanceFromIdealDuration(a.sec) - distanceFromIdealDuration(b.sec);
        });
      if (t2.length > 0) {
        // Pick randomly among the top 3 closest-duration candidates so draws stay varied
        const topSlice = shuffle(t2.slice(0, Math.min(3, t2.length)));
        return {
          video: topSlice[0],
          tier: reused
            ? 'reuse_fallback'
            : isOwnProjectFallback
              ? 'own_project_fallback'
              : 'duration_fallback',
          reused,
        };
      }

      // Tier 3: In completion window + Review (delivered with link, awaiting approval)
      const t3Ideal = baseCandidates.filter((v) => v.inWindow && v.isReview && v.idealDuration);
      const p3Ideal = pickFromBucket(t3Ideal, true);
      if (p3Ideal) {
        return {
          video: p3Ideal.video,
          tier: reused
            ? 'reuse_fallback'
            : isOwnProjectFallback
              ? 'own_project_fallback'
              : 'in_review_fallback',
          reused,
        };
      }

      const t3Any = baseCandidates.filter((v) => v.inWindow && v.isReview);
      const p3Any = pickFromBucket(t3Any, false);
      if (p3Any) {
        return {
          video: p3Any.video,
          tier: reused
            ? 'reuse_fallback'
            : isOwnProjectFallback
              ? 'own_project_fallback'
              : 'in_review_fallback',
          reused,
        };
      }

      // Tier 4a: Matching term_id (useful for historical Done videos before completed_at existed)
      if (input.termId != null) {
        const t4TermDoneIdeal = baseCandidates.filter(
          (v) => v.project_term_id === input.termId && v.isDone && v.idealDuration,
        );
        const p4a = pickFromBucket(t4TermDoneIdeal, true);
        if (p4a) {
          return {
            video: p4a.video,
            tier: reused
              ? 'reuse_fallback'
              : isOwnProjectFallback
                ? 'own_project_fallback'
                : 'term_fallback',
            reused,
          };
        }

        const t4TermAny = baseCandidates.filter(
          (v) => v.project_term_id === input.termId && (v.isDone || v.isReview),
        );
        const p4b = pickFromBucket(t4TermAny, false);
        if (p4b) {
          return {
            video: p4b.video,
            tier: reused
              ? 'reuse_fallback'
              : isOwnProjectFallback
                ? 'own_project_fallback'
                : 'term_fallback',
            reused,
          };
        }
      }

      // Tier 4b: Most recent Done or Review videos with a link from any period
      const recentFallback = baseCandidates
        .filter((v) => v.isDone || v.isReview)
        .sort((a, b) => {
          if (a.isDone !== b.isDone) return a.isDone ? -1 : 1;
          if (a.idealDuration !== b.idealDuration) return a.idealDuration ? -1 : 1;
          if (a.isAiOrTranslation !== b.isAiOrTranslation) {
            return a.isAiOrTranslation ? 1 : -1;
          }
          return (b.effectiveMs ?? 0) - (a.effectiveMs ?? 0);
        });

      if (recentFallback.length > 0) {
        const topSlice = shuffle(recentFallback.slice(0, Math.min(4, recentFallback.length)));
        return {
          video: topSlice[0],
          tier: reused
            ? 'reuse_fallback'
            : isOwnProjectFallback
              ? 'own_project_fallback'
              : 'term_fallback',
          reused,
        };
      }

      return null;
    };

    // Pass 1: Globally unused videos, prioritizing projects evaluator is NOT assigned on
    const unused = pool.filter(
      (v) => !usedVideoIds.has(v.id) && !alreadyAssignedToEvaluator.has(v.id),
    );
    if (preferFreshProject) {
      const freshUnused = unused.filter((v) => !v.memberSet.has(evaluatorId));
      const freshPick = runTiers(freshUnused, false, false);
      if (freshPick) return freshPick;

      // Pass 1b: Fall back to unused videos on projects evaluator WAS assigned on
      const ownProjectUnused = unused.filter((v) => v.memberSet.has(evaluatorId));
      const ownPick = runTiers(ownProjectUnused, true, false);
      if (ownPick) return ownPick;
    } else {
      const pick = runTiers(unused, false, false);
      if (pick) return pick;
    }

    // Pass 2 (absolute safety net): Reuse a video already assigned to a DIFFERENT evaluator
    const reusable = pool.filter((v) => !alreadyAssignedToEvaluator.has(v.id));
    if (preferFreshProject) {
      const freshReusable = reusable.filter((v) => !v.memberSet.has(evaluatorId));
      const p = runTiers(freshReusable, false, true);
      if (p) return p;
    }
    return runTiers(reusable, false, true);
  };

  // --- Step A: Editor-to-Editor (every editor reviews 1 video from every other editor) ---
  const shuffledEditors = shuffle(editorIds);
  for (const evaluatorId of shuffledEditors) {
    const otherEditors = shuffle(editorIds.filter((id) => id !== evaluatorId));
    for (const targetEditorId of otherEditors) {
      const picked = pickVideoFor(evaluatorId, targetEditorId, true);
      if (!picked) {
        warnings.push(
          `Could not find any watchable video with a link for one editor pair.`,
        );
        continue;
      }

      markUsed(evaluatorId, picked.video.id);
      if (picked.video.isAiOrTranslation) aiOrTranslationCount += 1;
      if (picked.tier !== 'ideal' && picked.tier !== 'ai_or_translation') fallbackCount += 1;
      if (picked.reused) reusedVideoCount += 1;

      assignments.push({
        evaluator_id: evaluatorId,
        editor_id: targetEditorId,
        video_id: picked.video.id,
        evaluator_group: 'editor',
        selection_tier: picked.tier,
      });
    }
  }

  // --- Step B: Non-Editors (1–2 videos each, balanced across editors, fresh-eyes priority) ---
  const nonEditorLoadByEditor = new Map<string, number>();
  for (const id of editorIds) nonEditorLoadByEditor.set(id, 0);

  const shuffledNonEditors = shuffle(nonEditorIds);
  const quota = Math.min(input.nonEditorQuota, editorIds.length);

  for (const evaluatorId of shuffledNonEditors) {
    const pickedEditorsForThisPerson = new Set<string>();

    for (let slot = 0; slot < quota; slot++) {
      // Sort available editors by fewest non-editor assignments so far (random tie-break)
      const candidatesByBalance = shuffle(
        editorIds.filter((id) => !pickedEditorsForThisPerson.has(id)),
      ).sort(
        (a, b) => (nonEditorLoadByEditor.get(a) ?? 0) - (nonEditorLoadByEditor.get(b) ?? 0),
      );

      let chosen: {
        editorId: string;
        video: EnrichedVideo;
        tier: PeerReviewSelectionTier;
        reused: boolean;
      } | null = null;

      // Prefer an editor that yields a fresh-project, non-reused pick first
      for (const targetEditorId of candidatesByBalance) {
        const attempt = pickVideoFor(evaluatorId, targetEditorId, true);
        if (!attempt) continue;
        if (!chosen) {
          chosen = { editorId: targetEditorId, ...attempt };
        }
        // Ideal or fresh non-reused pick wins immediately
        if (
          !attempt.reused &&
          attempt.tier !== 'own_project_fallback'
        ) {
          chosen = { editorId: targetEditorId, ...attempt };
          break;
        }
      }

      if (!chosen) break;

      pickedEditorsForThisPerson.add(chosen.editorId);
      nonEditorLoadByEditor.set(
        chosen.editorId,
        (nonEditorLoadByEditor.get(chosen.editorId) ?? 0) + 1,
      );
      markUsed(evaluatorId, chosen.video.id);
      if (chosen.video.isAiOrTranslation) aiOrTranslationCount += 1;
      if (chosen.tier !== 'ideal' && chosen.tier !== 'ai_or_translation') fallbackCount += 1;
      if (chosen.reused) reusedVideoCount += 1;

      assignments.push({
        evaluator_id: evaluatorId,
        editor_id: chosen.editorId,
        video_id: chosen.video.id,
        evaluator_group: 'non_editor',
        selection_tier: chosen.tier,
      });
    }
  }

  if (reusedVideoCount > 0) {
    warnings.push(
      `${reusedVideoCount} assignment${reusedVideoCount === 1 ? '' : 's'} reused a video across two different reviewers because an editor had fewer unique videos than required.`,
    );
  }

  const editorAssignments = assignments.filter((a) => a.evaluator_group === 'editor').length;
  const nonEditorAssignments = assignments.filter((a) => a.evaluator_group === 'non_editor').length;

  return {
    assignments,
    warnings: [...new Set(warnings)],
    stats: {
      editorAssignments,
      nonEditorAssignments,
      uniqueVideos: usedVideoIds.size,
      aiOrTranslationCount,
      fallbackCount,
      reusedVideoCount,
    },
  };
}

// ---------------------------------------------------------------------------
// Score Aggregation (for `/quality` My Scores, Admin Results, and `/reports`)
// ---------------------------------------------------------------------------

export interface PeerReviewCriterionAverage {
  key: PeerReviewScoreKey;
  label: string;
  shortLabel: string;
  score: number | null;
}

export interface PeerReviewVideoResultItem {
  cycle_id: number;
  cycle_name: string;
  video_id: number;
  video_title: string;
  video_link: string | null;
  course_name: string;
  duration_minutes: number | null;
  duration_seconds: number | null;
  overall: number | null;
  scores: Record<PeerReviewScoreKey, number | null>;
  notes: string | null;
  submitted_at: string | null;
}

export interface EditorPeerReviewSummary {
  editorId: string;
  reviewCount: number;
  uniqueVideoCount: number;
  cycleNames: string[];
  overallScore: number | null;
  criteria: PeerReviewCriterionAverage[];
  videos: PeerReviewVideoResultItem[];
}

export interface TeamPeerReviewSummary {
  reviewCount: number;
  uniqueVideoCount: number;
  editorCount: number;
  cycleNames: string[];
  overallScore: number | null;
  criteria: PeerReviewCriterionAverage[];
}

export function summarizeTeamPeerReviews(
  rows: readonly AnonymizedPeerReviewResult[],
): TeamPeerReviewSummary | null {
  if (rows.length === 0) return null;

  const criteria: PeerReviewCriterionAverage[] = PEER_REVIEW_CRITERIA.map((c) => {
    const vals = rows
      .map((r) => r[c.key])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    return {
      key: c.key,
      label: c.label,
      shortLabel: c.shortLabel,
      score: vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : null,
    };
  });

  const validCriteria = criteria
    .map((c) => c.score)
    .filter((v): v is number => v != null);
  const overallScore =
    validCriteria.length > 0
      ? validCriteria.reduce((s, v) => s + v, 0) / validCriteria.length
      : null;

  return {
    reviewCount: rows.length,
    uniqueVideoCount: new Set(rows.map((r) => r.video_id)).size,
    editorCount: new Set(rows.map((r) => r.editor_id)).size,
    cycleNames: [...new Set(rows.map((r) => r.cycle_name))],
    overallScore,
    criteria,
  };
}

export function rowOverallScore(row: {
  score_lighting: number | null;
  score_framing: number | null;
  score_typography_layout: number | null;
  score_sound: number | null;
  score_additional_values: number | null;
}): number | null {
  const vals = [
    row.score_lighting,
    row.score_framing,
    row.score_typography_layout,
    row.score_sound,
    row.score_additional_values,
  ].filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (vals.length === 0) return null;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

export function summarizePeerReviewsForEditor(
  rows: readonly AnonymizedPeerReviewResult[],
  editorId: string,
): EditorPeerReviewSummary | null {
  const mine = rows.filter((r) => r.editor_id === editorId);
  if (mine.length === 0) return null;

  const criteria: PeerReviewCriterionAverage[] = PEER_REVIEW_CRITERIA.map((c) => {
    const vals = mine
      .map((r) => r[c.key])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    return {
      key: c.key,
      label: c.label,
      shortLabel: c.shortLabel,
      score: vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : null,
    };
  });

  const validCriteria = criteria
    .map((c) => c.score)
    .filter((v): v is number => v != null);
  const overallScore =
    validCriteria.length > 0
      ? validCriteria.reduce((s, v) => s + v, 0) / validCriteria.length
      : null;

  const cycleNames = [...new Set(mine.map((r) => r.cycle_name))];
  const uniqueVideoCount = new Set(mine.map((r) => r.video_id)).size;

  const videos: PeerReviewVideoResultItem[] = mine.map((r) => ({
    cycle_id: r.cycle_id,
    cycle_name: r.cycle_name,
    video_id: r.video_id,
    video_title: r.video_title,
    video_link: r.video_link,
    course_name: r.course_name,
    duration_minutes: r.duration_minutes,
    duration_seconds: r.duration_seconds,
    overall: rowOverallScore(r),
    scores: {
      score_lighting: r.score_lighting,
      score_framing: r.score_framing,
      score_typography_layout: r.score_typography_layout,
      score_sound: r.score_sound,
      score_additional_values: r.score_additional_values,
    },
    notes: r.notes,
    submitted_at: r.submitted_at,
  }));

  return {
    editorId,
    reviewCount: mine.length,
    uniqueVideoCount,
    cycleNames,
    overallScore,
    criteria,
    videos,
  };
}

/**
 * Filters closed-cycle peer review results to match the active `/reports` scope
 * (Activity Period overlap OR selected Term IDs).
 */
export function filterPeerReviewResultsForReport(
  rows: readonly AnonymizedPeerReviewResult[],
  opts: {
    scope: 'activity' | 'term';
    activityFrom?: string;
    activityTo?: string;
    selectedTermIds?: number[];
  },
): AnonymizedPeerReviewResult[] {
  const closedOnly = rows.filter((r) => r.cycle_status === 'Closed');
  if (closedOnly.length === 0) return [];

  if (opts.scope === 'term') {
    const termSet = new Set(opts.selectedTermIds ?? []);
    if (termSet.size === 0) return [];
    return closedOnly.filter((r) => r.term_id != null && termSet.has(r.term_id));
  }

  // Activity period: include any closed cycle whose [period_start, period_end] overlaps [from, to]
  if (!opts.activityFrom || !opts.activityTo) return closedOnly;
  return closedOnly.filter(
    (r) => r.period_start <= opts.activityTo! && r.period_end >= opts.activityFrom!,
  );
}

export function formatVideoDuration(
  minutes: number | null | undefined,
  seconds: number | null | undefined,
): string | null {
  const total = (minutes ?? 0) * 60 + (seconds ?? 0);
  if (total <= 0) return null;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function selectionTierLabel(tier: string | null | undefined): {
  label: string;
  tone: 'good' | 'muted' | 'warn';
} {
  switch (tier) {
    case 'ideal':
      return { label: 'Ideal sample (1–10m, approved)', tone: 'good' };
    case 'ai_or_translation':
      return { label: 'AI / Translation spot-check', tone: 'muted' };
    case 'duration_fallback':
      return { label: 'Duration fallback (<1m or >10m)', tone: 'warn' };
    case 'in_review_fallback':
      return { label: 'In Review fallback', tone: 'warn' };
    case 'own_project_fallback':
      return { label: 'Same-project fallback', tone: 'warn' };
    case 'term_fallback':
      return { label: 'Extended window fallback', tone: 'warn' };
    case 'reuse_fallback':
      return { label: 'Reused video fallback', tone: 'warn' };
    default:
      return { label: 'Sampled', tone: 'muted' };
  }
}

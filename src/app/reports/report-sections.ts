// src/app/reports/report-sections.ts
//
// Pure shared helpers for Report section visibility and A4 sheet counting.
// Safe to import from BOTH Server Components (`reports/page.tsx`) and
// Client Components (`TeamReport.tsx`, `MemberReport.tsx`, `ReportControls.tsx`).

import {
    collectFeedbackComments,
    deliverableCredit,
    editorCredit,
    projectRoleCredit,
    type MetricProject,
    type MetricVideo,
} from '@/lib/reports/metrics';
import type { EditorPeerReviewSummary } from '@/lib/peer-review';

export type ReportSectionVisibility = {
    otherProductions: boolean;
    peerReview: boolean;
    lecturerComments: boolean;
    completeness: boolean;
};

export const DEFAULT_REPORT_SECTIONS: ReportSectionVisibility = {
    otherProductions: true,
    peerReview: true,
    lecturerComments: true,
    completeness: true,
};

export const REPORT_PROJECT_ROLES = [
    'Sound Engineer',
    'Instructional Designer',
    'Assistant Editor',
    'Assistant Videographer',
    'Graphic Designer',
    'Live Stream Operator',
    'Documenter / Photographer',
    'Presenter / Trainer',
    'Copywriter',
] as const;

export function countMemberSheets({
    member,
    projects,
    peerReviewSummary = null,
    sections = DEFAULT_REPORT_SECTIONS,
}: {
    member: { id: string; projectRoles: string[] };
    projects: MetricProject[];
    peerReviewSummary?: EditorPeerReviewSummary | null;
    sections?: ReportSectionVisibility;
}): number {
    const editor = editorCredit(projects, member.id);
    const isEditor = editor.completedVideos > 0 || editor.videosInProduction > 0;
    const deliverables = deliverableCredit(projects, member.id);
    const hasDeliverables = deliverables.total > 0;
    const roleSections = REPORT_PROJECT_ROLES
        .filter(role => member.projectRoles.includes(role))
        .map(role => ({ role, credit: projectRoleCredit(projects, member.id, role) }))
        .filter(section => section.credit.projects.length > 0);

    if (!isEditor && !hasDeliverables && roleSections.length === 0) return 1;

    const ownVideos: MetricVideo[] = isEditor
        ? projects.flatMap(p => (p.videos ?? []).filter(v => v.main_editor_id === member.id))
        : [...new Map(
            roleSections
                .flatMap(s => s.credit.projects.map(r => r.project))
                .map(p => [p.id, p]),
        ).values()].flatMap(p => p.videos ?? []);

    const memberProjectsMap = new Map<number, MetricProject>();
    for (const r of editor.projects) memberProjectsMap.set(r.project.id, r.project);
    for (const r of deliverables.projects) memberProjectsMap.set(r.project.id, r.project);
    for (const s of roleSections) {
        for (const r of s.credit.projects) memberProjectsMap.set(r.project.id, r.project);
    }
    const memberLecturerNotes = collectFeedbackComments([...memberProjectsMap.values()]).filter(
        e => Boolean(e.improvementAspects || e.overallComments || e.needsImprovement),
    );

    const hasSupportingSheet = isEditor && (hasDeliverables || roleSections.length > 0);
    const hasQualitySheet =
        (sections.peerReview && Boolean(peerReviewSummary)) ||
        (sections.lecturerComments && memberLecturerNotes.length > 0) ||
        (sections.completeness && ownVideos.length > 0);

    return 1 + (hasSupportingSheet ? 1 : 0) + (hasQualitySheet ? 1 : 0);
}

import { endOfDay, parseISO } from 'date-fns';
import { createClient } from '@/lib/supabase/server';
import { academicYearDateBounds, getYearScope } from '@/lib/academic-year';
import { videoInActivityWindow, type MetricProject, type MetricVideo } from '@/lib/reports/metrics';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
    const supabase = await createClient();
    const searchParams = request.nextUrl.searchParams;

    const toArray = (value: string | null): string[] | null => {
        if (!value) return null;
        return value.split(",");
    };

    // --- Read all filters from the URL (mirrors AnalyticsPage defaults) ---
    const scope = searchParams.get('scope') === 'term' ? 'term' : 'activity';
    const periodAll = searchParams.get('period') === 'all';
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const facultyIds = toArray(searchParams.get('faculties'));
    const prodiIds = toArray(searchParams.get('prodi'));
    const lecturerIds = toArray(searchParams.get('lecturers'));
    const termIds = toArray(searchParams.get('terms'));
    const editorIds = toArray(searchParams.get('editors'));
    const categories = toArray(searchParams.get('categories'));

    const yearScope = await getYearScope(supabase);
    const defaultActivityRange = academicYearDateBounds(yearScope.active?.name);
    const effectiveActivityFrom =
        scope === 'activity' ? (periodAll ? null : (from ?? defaultActivityRange?.from ?? null)) : null;
    const effectiveActivityTo =
        scope === 'activity' ? (periodAll ? null : (to ?? defaultActivityRange?.to ?? null)) : null;

    // --- Query videos + related project/editor info ---
    let query = supabase
        .from("videos")
        .select(
            `
      *,
      projects!inner (
        *,
        faculties ( name, short_name ),
        prodi ( name ),
        lecturers ( name ),
        terms ( name )
      ),
      profiles ( full_name )
    `
        );

    // Apply filters
    if (scope === 'term' && from) query = query.gte("projects.created_at", from);
    if (scope === 'term' && to) query = query.lte("projects.created_at", to);
    if (facultyIds) query = query.in("projects.faculty_id", facultyIds);
    if (prodiIds) query = query.in("projects.prodi_id", prodiIds);
    if (lecturerIds) query = query.in("projects.lecturer_id", lecturerIds);
    if (termIds) query = query.in("projects.term_id", termIds);
    if (categories) query = query.in("projects.project_category", categories);
    if (editorIds) query = query.in("main_editor_id", editorIds);

    const { data: rawVideos, error } = await query;

    if (error) {
        console.error("Error exporting analytics data:", error);
        return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 });
    }

    let videos = (rawVideos ?? []) as Record<string, unknown>[];

    if (scope === 'activity' && (effectiveActivityFrom || effectiveActivityTo)) {
        const rawIds = videos.map(v => v.id).filter((id): id is number => typeof id === 'number');
        const { data: logs } = rawIds.length > 0
            ? await supabase
                .from('video_feedback_log')
                .select('video_id, created_at')
                .eq('status_context', 'Approved')
                .in('video_id', rawIds)
            : { data: [] as { video_id: number; created_at: string | null }[] };
        const approvedAtByVideo = new Map<number, number>();
        for (const row of logs ?? []) {
            if (!row.created_at) continue;
            const ts = parseISO(row.created_at).getTime();
            const cur = approvedAtByVideo.get(row.video_id);
            if (cur == null || ts > cur) approvedAtByVideo.set(row.video_id, ts);
        }

        const fromMs = effectiveActivityFrom ? parseISO(effectiveActivityFrom).getTime() : null;
        const toMs = effectiveActivityTo ? endOfDay(parseISO(effectiveActivityTo)).getTime() : null;
        const nowMs = Date.now();
        const includesToday = (fromMs == null || nowMs >= fromMs) && (toMs == null || nowMs <= toMs);
        const matchedYear = yearScope.years.find(y => {
            const b = academicYearDateBounds(y.name);
            return b && b.from === effectiveActivityFrom && b.to === effectiveActivityTo;
        });
        const fallbackTermSet = matchedYear
            ? new Set(yearScope.terms.filter(t => t.academic_year_id === matchedYear.id).map(t => t.id))
            : new Set<number>();

        videos = videos.filter(v => {
            const proj = v.projects as unknown as MetricProject | null;
            if (!proj) return false;
            const projTermNum = proj.term_id != null ? Number(proj.term_id) : null;
            return videoInActivityWindow(v as unknown as MetricVideo, proj, {
                fromMs,
                toMs,
                approvedAtByVideo,
                includeActiveQueue: includesToday,
                fallbackInWindowTerm: projTermNum != null && fallbackTermSet.has(projTermNum),
            });
        });
    }

    // --- Convert to CSV ---
    // Define CSV Headers
    const csvHeaders = [
        'Video ID',
        'Title',
        'Status',
        'Project ID',
        'Course Name',
        'Project Created At',
        'Due Date',
        'Faculty',
        'Study Program',
        'Lecturer',
        'Term',
        'Main Editor',
        'Duration (Min)',
        'Duration (Sec)',
        'Language',
        'Category',
        'Services',
        'Project Type'
    ];

    // Map data to rows
    const csvRows = videos.map((v: Record<string, unknown>) => {
        const proj = v.projects as Record<string, unknown> | null;
        const prof = v.profiles as { full_name?: string } | null;
        const fac = proj?.faculties as { short_name?: string; name?: string } | null;
        const prodiObj = proj?.prodi as { name?: string } | null;
        const lec = proj?.lecturers as { name?: string } | null;
        const termObj = proj?.terms as { name?: string } | null;
        const scope = Array.isArray(proj?.work_scope) ? (proj.work_scope as string[]).join('; ') : '';

        // Helper to safely handle commas in values by wrapping in quotes
        const safe = (val: unknown) => {
            const str = String(val ?? '');
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
        };

        return [
            safe(v.id),
            safe(v.title),
            safe(v.status),
            safe(v.project_id),
            safe(proj?.course_name),
            safe(proj?.created_at),
            safe(proj?.due_date),
            safe(fac?.short_name || fac?.name),
            safe(prodiObj?.name),
            safe(lec?.name),
            safe(termObj?.name),
            safe(prof?.full_name || 'Unassigned'),
            safe(v.duration_minutes),
            safe(v.duration_seconds),
            safe(v.language),
            safe(proj?.project_category || 'Course Video'),
            safe(scope),
            safe(proj?.project_type || 'Editing'),
        ].join(',');
    });

    const csvContent = [csvHeaders.join(','), ...csvRows].join('\n');

    // Return CSV Response
    return new NextResponse(csvContent, {
        status: 200,
        headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition': `attachment; filename="analytics_export_${new Date().toISOString().split('T')[0]}.csv"`,
        },
    });
}

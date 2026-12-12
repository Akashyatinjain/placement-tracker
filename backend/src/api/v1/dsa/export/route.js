import { handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import {
  getDsaCurriculumProblems,
  getDsaOverviewData,
} from '@placepilot/backend/server/services/dsa';
import { getStudyGoalAndPlan } from '@placepilot/backend/server/services/dsa-planner';
import { getRevisionOverview } from '@placepilot/backend/server/services/dsa-revisions';
import { buildTextReportPdf } from '@placepilot/backend/utils/pdf';

function csvEscape(val) {
  const str = String(val ?? '');
  if (/[,"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-export', includeWorkspace: false });
    const { searchParams } = new URL(request.url);
    const format = ['csv', 'md', 'pdf'].includes(searchParams.get('format')) ? searchParams.get('format') : 'pdf';
    const scope = ['full', 'progress', 'revisions', 'planner', 'sheets', 'topics'].includes(searchParams.get('scope'))
      ? searchParams.get('scope')
      : 'full';

    const [overview, revisions, planner, fullCurriculum] = await Promise.all([
      getDsaOverviewData(ctx.user.id),
      getRevisionOverview(ctx.user.id),
      getStudyGoalAndPlan(ctx.user.id),
      getDsaCurriculumProblems(ctx.user.id, { page: 1, pageSize: 600 }),
    ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    const filename = `placepilot-dsa-${scope}-${todayStr}.${format}`;

    if (format === 'csv') {
      let headers = [];
      let rows = [];

      if (scope === 'topics') {
        headers = ['Topic', 'Total', 'Solved', 'Mastered', 'Due Revision', 'Completion %'];
        rows = overview.topicStats.map((t) => [t.topic, t.total, t.solved, t.mastered, t.needsRevision, `${t.percent}%`]);
      } else if (scope === 'revisions') {
        headers = ['Queue', 'Title', 'Topic', 'Difficulty', 'Status', 'Interval Days', 'Next Revision'];
        const allRev = [
          ...revisions.overdue.map((r) => ['Overdue', r]),
          ...revisions.dueToday.map((r) => ['Due Today', r]),
          ...revisions.upcoming.map((r) => ['Upcoming', r]),
          ...revisions.mastered.map((r) => ['Mastered', r]),
        ];
        rows = allRev.map(([q, r]) => [
          q,
          r.title,
          r.topic,
          r.difficulty,
          r.status,
          r.revisionInterval,
          r.nextRevisionDate ? new Date(r.nextRevisionDate).toISOString().slice(0, 10) : '',
        ]);
      } else if (scope === 'planner') {
        headers = ['Date', 'Type', 'Step', 'Title', 'Minutes', 'Completed', 'Rescheduled From'];
        rows = planner.scheduleDays.flatMap((d) =>
          d.items.map((it) => [
            d.date,
            it.itemType,
            it.stepNumber || '',
            it.title,
            it.estimatedMinutes,
            it.isCompleted ? 'Yes' : 'No',
            it.rescheduledFrom || '',
          ]),
        );
      } else if (scope === 'sheets') {
        headers = ['Sheet Title', 'Problem Title', 'Difficulty', 'Topic', 'Status', 'Platform', 'URL'];
        rows = overview.studySheets.flatMap((s) =>
          s.problems.map((p) => [s.title, p.title, p.difficulty, p.topic, p.status, p.platform, p.problemUrl || '']),
        );
      } else {
        headers = [
          'Step',
          'Title',
          'Topic',
          'Subtopic',
          'Difficulty',
          'Pattern',
          'Platform',
          'Status',
          'Attempts',
          'Time (mins)',
          'Expected Complexity',
          'URL',
        ];
        rows = fullCurriculum.items.map((p) => [
          p.stepNumber || 'Custom',
          p.title,
          p.topic,
          p.subtopic || '',
          p.difficulty,
          p.pattern || '',
          p.platform,
          p.progress.status,
          p.progress.attempts,
          p.progress.timeSpentMinutes,
          p.expectedComplexity || '',
          p.problemUrl || '',
        ]);
      }

      const csvBody = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');
      return new Response(csvBody, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // Build structured sections used identically by both Markdown & PDF exports
    const { summary, readiness, steps, topicStats, studySheets } = overview;
    const sections = [
      {
        heading: 'Executive Summary',
        lines: [
          `Solved: ${summary.solvedCount} / ${summary.totalProblems} (${summary.completionPercent}%)`,
          `Breakdown: Easy ${summary.easySolved}/${summary.easyTotal} | Medium ${summary.mediumSolved}/${summary.mediumTotal} | Hard ${summary.hardSolved}/${summary.hardTotal}`,
          `Mastered: ${summary.masteredCount} | Independent: ${summary.independentSolvedCount} | Solved w/ Help: ${summary.solvedWithHelpCount}`,
          `Streak: ${summary.currentStreak}d current (${summary.longestStreak}d best) | Total Time: ${summary.totalTimeMinutes} mins`,
          `Readiness Score: ${readiness.overallScore}/100 (${readiness.tier})`,
        ],
      },
    ];

    if (scope === 'full' || scope === 'progress') {
      sections.push({
        heading: '18-Step A-to-Z Curriculum Progress',
        lines: steps.map(
          (s) =>
            `Step ${s.stepNumber}: ${s.title} - ${s.solvedCount}/${s.totalProblems} (${s.completionPercent}%) | E:${s.difficultyBreakdown.easy} M:${s.difficultyBreakdown.medium} H:${s.difficultyBreakdown.hard}`,
        ),
      });
    }

    if (scope === 'full' || scope === 'topics') {
      sections.push({
        heading: 'Topic-Wise Performance Report',
        lines: topicStats.map(
          (t) => `${t.topic}: ${t.solved}/${t.total} solved (${t.percent}%), ${t.mastered} mastered, ${t.needsRevision} due review`,
        ),
      });
    }

    if (scope === 'full' || scope === 'revisions') {
      const dueAll = [...revisions.overdue, ...revisions.dueToday];
      sections.push({
        heading: `Spaced Repetition Schedule (${dueAll.length} Due Now · ${revisions.upcoming.length} Upcoming)`,
        lines: dueAll.length
          ? dueAll.slice(0, 40).map((r) => `[DUE] ${r.title} (${r.topic} · ${r.difficulty}) - Interval ${r.revisionInterval}d`)
          : ['All revisions caught up! No overdue or due-today problems.'],
      });
    }

    if (scope === 'full' || scope === 'planner') {
      sections.push({
        heading: `Daily Study Plan (${planner.goal.dailyTarget} problems/day · ${planner.goal.dailyMinutes} mins/day)`,
        lines: planner.scheduleDays.length
          ? planner.scheduleDays.flatMap((d) => [
              `Date ${d.date} (${d.completedCount}/${d.totalCount} done, ~${d.totalMinutes} mins):`,
              ...d.items.map((it) => `  - [${it.isCompleted ? 'x' : ' '}] ${it.title} (${it.itemType}, ${it.estimatedMinutes}m)`),
            ])
          : ['No active daily schedule generated yet. Configure Study Goals in the Planner tab.'],
      });
    }

    if (scope === 'full' || scope === 'sheets') {
      sections.push({
        heading: `Custom Study Sheets (${studySheets.length})`,
        lines: studySheets.length
          ? studySheets.flatMap((s) => [
              `${s.title} - ${s.solvedProblems}/${s.totalProblems} (${s.completionPercent}%)`,
              ...s.problems.slice(0, 25).map((p) => `  * [${p.status}] ${p.title} (${p.difficulty} · ${p.platform})`),
            ])
          : ['No custom study sheets created yet.'],
      });
    }

    if (format === 'md') {
      const mdLines = [
        `# PlacePilot AI - DSA Preparation Export (${scope.toUpperCase()})`,
        `Generated: ${new Date().toISOString()} · User: ${ctx.user.name || ctx.user.email}`,
        '',
        ...sections.flatMap((sec) => [`## ${sec.heading}`, '', ...sec.lines, '']),
      ];
      return new Response(mdLines.join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const pdfBuffer = buildTextReportPdf({
      title: `PlacePilot AI - DSA Preparation Report (${scope.toUpperCase()})`,
      subtitle: `Generated ${todayStr} for ${ctx.user.name || ctx.user.email}`,
      sections,
    });

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

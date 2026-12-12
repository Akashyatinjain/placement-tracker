import {
  DEFAULT_REVISION_INTERVALS,
  DSA_INDEPENDENT_STATUSES,
  DSA_SOLVED_STATUSES,
  DSA_TOPICS,
} from '@placepilot/backend/constants';
import {
  A2Z_CURATED_PROBLEMS,
  A2Z_META_BY_ID,
  A2Z_STEP_BY_NUMBER,
  A2Z_STEPS,
  DSA_BEGINNER_FOUNDATIONS,
} from '@placepilot/backend/constants/dsa-a2z';
import { ForbiddenError, NotFoundError } from '@placepilot/backend/lib/errors';
import { prisma } from '@placepilot/backend/lib/prisma';
import { assertOwnedReference } from '@placepilot/backend/server/policies/access';
import { buildDsaAnalytics } from '@placepilot/backend/server/services/dsa-analytics';
import { getStudyGoalAndPlan } from '@placepilot/backend/server/services/dsa-planner';
import { computeDsaReadiness } from '@placepilot/backend/server/services/dsa-readiness';
import {
  addDaysUtc,
  getDayKeyInTimezone,
  getRevisionOverview,
  getUserTimezone,
} from '@placepilot/backend/server/services/dsa-revisions';
import { getUserStudySheets } from '@placepilot/backend/server/services/dsa-sheets';

const SOLVED_SET = new Set(DSA_SOLVED_STATUSES);
const INDEPENDENT_SET = new Set(DSA_INDEPENDENT_STATUSES);

let catalogSeedReadyPromise = null;
let catalogSyncedCount = 0;

/**
 * Ensures all curated A-to-Z problems exist in `coding_problems` and carry updated
 * step/pattern/complexity/milestone metadata while preserving existing IDs and user progress.
 * Fast-paths in ~0ms inside a live worker once all 468 entries are verified.
 */
export async function ensureA2zCatalogSeeded(force = false) {
  if (!force && catalogSyncedCount >= A2Z_CURATED_PROBLEMS.length) {
    return;
  }
  if (!force && catalogSeedReadyPromise) {
    return catalogSeedReadyPromise;
  }

  catalogSeedReadyPromise = (async () => {
    const existingCurated = await prisma.codingProblem.findMany({
      where: { isCurated: true },
      select: { id: true, subtopic: true, expectedTimeComplexity: true, problemUrl: true },
    });

    const byId = new Map(existingCurated.map((row) => [row.id, row]));
    const missing = A2Z_CURATED_PROBLEMS.filter((p) => !byId.has(p.id));
    const needsMetadataPatch = A2Z_CURATED_PROBLEMS.filter((p) => {
      const ex = byId.get(p.id);
      return ex && (!ex.subtopic || !ex.expectedTimeComplexity || ex.problemUrl !== p.problemUrl);
    });

    if (missing.length > 0) {
      await prisma.codingProblem.createMany({
        data: missing.map((p) => ({
          id: p.id,
          userId: null,
          title: p.title,
          problemUrl: p.problemUrl,
          platform: p.platform,
          difficulty: p.difficulty,
          topic: p.topic,
          subtopic: p.subtopic || p.lectureTitle,
          stepNumber: p.stepNumber,
          pattern: p.pattern,
          estimatedMinutes: p.estimatedMinutes || 25,
          expectedTimeComplexity: p.expectedTimeComplexity,
          expectedSpaceComplexity: p.expectedSpaceComplexity,
          isCoreMilestone: Boolean(p.isCoreMilestone),
          isCurated: true,
        })),
        skipDuplicates: true,
      });
    }

    if (needsMetadataPatch.length > 0) {
      // Batch in small chunks to avoid overloading remote connections
      const chunkSize = 40;
      for (let i = 0; i < needsMetadataPatch.length; i += chunkSize) {
        const slice = needsMetadataPatch.slice(i, i + chunkSize);
        await prisma.$transaction(
          slice.map((p) =>
            prisma.codingProblem.update({
              where: { id: p.id },
              data: {
                title: p.title,
                problemUrl: p.problemUrl,
                platform: p.platform,
                difficulty: p.difficulty,
                topic: p.topic,
                subtopic: p.subtopic || p.lectureTitle,
                stepNumber: p.stepNumber,
                pattern: p.pattern,
                estimatedMinutes: p.estimatedMinutes || 25,
                expectedTimeComplexity: p.expectedTimeComplexity,
                expectedSpaceComplexity: p.expectedSpaceComplexity,
                isCoreMilestone: Boolean(p.isCoreMilestone),
              },
            }),
          ),
        );
      }
    }

    catalogSyncedCount = A2Z_CURATED_PROBLEMS.length;
  })().finally(() => {
    catalogSeedReadyPromise = null;
  });

  return catalogSeedReadyPromise;
}

function mergeCatalogItem(problem, progress) {
  const meta = A2Z_META_BY_ID.get(problem.id);
  const hints = meta?.hints || {
    observation: 'Examine constraints, inputs, and brute-force bottleneck first.',
    pattern: problem.pattern || meta?.pattern || `Apply ${problem.topic}`,
    approach: meta?.recommendedApproach || 'Start with small dry-run cases and trace transitions cleanly.',
    optimization: meta?.expectedTimeComplexity
      ? `Target ${meta.expectedTimeComplexity} time and ${meta.expectedSpaceComplexity || 'optimal'} space.`
      : 'Eliminate repeated scanning using hashing, sorting, pointers, or DP state.',
  };

  return {
    id: problem.id,
    title: problem.title,
    problemUrl: problem.problemUrl || meta?.problemUrl || null,
    platform: problem.platform,
    difficulty: problem.difficulty,
    topic: problem.topic,
    subtopic: problem.subtopic || meta?.subtopic || meta?.lectureTitle || null,
    stepNumber: problem.stepNumber ?? meta?.stepNumber ?? null,
    orderIndex: meta?.orderIndex ?? 99999,
    pattern: problem.pattern || meta?.pattern || null,
    prerequisites: meta?.prerequisites || [],
    estimatedMinutes: problem.estimatedMinutes || meta?.estimatedMinutes || 25,
    expectedTimeComplexity: problem.expectedTimeComplexity || meta?.expectedTimeComplexity || null,
    expectedSpaceComplexity: problem.expectedSpaceComplexity || meta?.expectedSpaceComplexity || null,
    expectedComplexity:
      meta?.expectedComplexity ||
      [problem.expectedTimeComplexity, problem.expectedSpaceComplexity].filter(Boolean).join(' · ') ||
      null,
    interviewRelevance: meta?.interviewRelevance || (problem.userId ? 'Custom Added Problem' : 'Core Curriculum Pattern'),
    revisionPriority: meta?.revisionPriority || (problem.difficulty === 'HARD' ? 'HIGH' : 'MEDIUM'),
    hint: hints.observation,
    hints,
    recommendedApproach: meta?.recommendedApproach || hints.approach,
    isCoreMilestone: Boolean(problem.isCoreMilestone || meta?.isCoreMilestone),
    isCurated: Boolean(problem.isCurated),
    isCustom: Boolean(problem.userId),
    progress: progress
      ? {
          id: progress.id,
          status: progress.status,
          timeSpentMinutes: progress.timeSpentMinutes,
          attempts: progress.attempts,
          isBookmarked: progress.isBookmarked,
          requiredHelp: progress.requiredHelp,
          difficultyExperienced: progress.difficultyExperienced,
          nextRevisionDate: progress.nextRevisionDate,
          lastAttemptedAt: progress.lastAttemptedAt,
          firstSolvedAt: progress.firstSolvedAt,
          lastRevisedAt: progress.lastRevisedAt,
          revisionCount: progress.revisionCount,
          revisionInterval: progress.revisionInterval,
          hasNotes: Boolean(progress.solutionNotes || progress.approachUsed || progress.codeSnippet),
          dataOrigin: progress.dataOrigin,
          studySheetId: progress.studySheetId,
        }
      : {
          status: 'TODO',
          timeSpentMinutes: 0,
          attempts: 0,
          isBookmarked: false,
          requiredHelp: false,
          hasNotes: false,
          dataOrigin: 'MANUAL',
        },
  };
}

function buildCompactCatalogRow(problem, progress) {
  const full = mergeCatalogItem(problem, progress);
  // Strip verbose multi-stage hints & full approach from bulk list responses to keep payloads tiny
  return {
    id: full.id,
    title: full.title,
    problemUrl: full.problemUrl,
    platform: full.platform,
    difficulty: full.difficulty,
    topic: full.topic,
    subtopic: full.subtopic,
    stepNumber: full.stepNumber,
    orderIndex: full.orderIndex,
    pattern: full.pattern,
    estimatedMinutes: full.estimatedMinutes,
    expectedTimeComplexity: full.expectedTimeComplexity,
    expectedSpaceComplexity: full.expectedSpaceComplexity,
    expectedComplexity: full.expectedComplexity,
    interviewRelevance: full.interviewRelevance,
    revisionPriority: full.revisionPriority,
    hint: full.hint,
    isCoreMilestone: full.isCoreMilestone,
    isCurated: full.isCurated,
    isCustom: full.isCustom,
    progress: full.progress,
  };
}

/**
 * Adaptive recommendation engine:
 * - Beginners (< 25% solved): prioritizes sequential foundational problems from active step.
 * - Intermediate (25%–70% solved): balances due spaced-repetition + weak topic reinforcement + sequential next.
 * - Advanced (> 70% solved or upcoming interview <= 14 days): prioritizes core milestones, Medium/Hard interview patterns, and due reviews.
 * Excludes completed problems unless currently due for revision.
 */
function buildRecommendations({
  mergedCatalog,
  stepSummaries,
  topicStats,
  upcomingInterview,
  dailyMinutes = 90,
  dueRevisionIds,
}) {
  const solvedTotal = mergedCatalog.filter((p) => SOLVED_SET.has(p.progress.status)).length;
  const pct = mergedCatalog.length > 0 ? solvedTotal / mergedCatalog.length : 0;

  const daysUntilInterview = upcomingInterview?.scheduledAt
    ? Math.ceil((new Date(upcomingInterview.scheduledAt).getTime() - Date.now()) / 86_400_000)
    : null;

  const mode =
    daysUntilInterview !== null && daysUntilInterview <= 14
      ? 'INTERVIEW_SPRINT'
      : pct >= 0.7
        ? 'ADVANCED'
        : pct >= 0.22
          ? 'INTERMEDIATE'
          : 'BEGINNER';

  const currentFocusStep = stepSummaries.find((s) => s.solvedCount < s.totalProblems) || stepSummaries[0];
  const weakTopicSet = new Set(
    topicStats.filter((t) => t.needsRevision > 0 || (t.attempted > 0 && t.percent < 45)).map((t) => t.topic),
  );

  const dueItems = mergedCatalog.filter((p) => dueRevisionIds.has(p.id));
  const unsolved = mergedCatalog.filter((p) => !SOLVED_SET.has(p.progress.status));

  let rankedUnsolved = [];
  if (mode === 'BEGINNER') {
    rankedUnsolved = unsolved
      .sort((a, b) => {
        const aFocus = a.stepNumber === currentFocusStep?.stepNumber ? 0 : 1;
        const bFocus = b.stepNumber === currentFocusStep?.stepNumber ? 0 : 1;
        if (aFocus !== bFocus) return aFocus - bFocus;
        return a.orderIndex - b.orderIndex;
      })
      .map((p) => ({
        ...p,
        reason: `Sequential next in Step ${p.stepNumber || 1}${p.isCoreMilestone ? ' · Core Milestone' : ''}`,
      }));
  } else if (mode === 'INTERVIEW_SPRINT' || mode === 'ADVANCED') {
    rankedUnsolved = unsolved
      .sort((a, b) => {
        const score = (p) => {
          let s = 0;
          if (p.isCoreMilestone) s += 40;
          if (p.difficulty === 'MEDIUM') s += 25;
          if (p.difficulty === 'HARD') s += 20;
          if (weakTopicSet.has(p.topic)) s += 30;
          if (p.estimatedMinutes <= dailyMinutes) s += 10;
          return s;
        };
        return score(b) - score(a) || a.orderIndex - b.orderIndex;
      })
      .map((p) => ({
        ...p,
        reason: weakTopicSet.has(p.topic)
          ? `Strengthen weak topic (${p.topic}) · High interview signal`
          : daysUntilInterview !== null && daysUntilInterview <= 14
            ? `Interview sprint (${daysUntilInterview}d left) · Core ${p.pattern || p.topic}`
            : `Advanced interview pattern · ${p.pattern || p.topic}`,
      }));
  } else {
    // Intermediate: balance current step, weak topics, and milestone Mediums
    rankedUnsolved = unsolved
      .sort((a, b) => {
        const score = (p) => {
          let s = 0;
          if (p.stepNumber === currentFocusStep?.stepNumber) s += 35;
          if (weakTopicSet.has(p.topic)) s += 30;
          if (p.progress.status === 'STUCK' || p.progress.status === 'ATTEMPTING') s += 25;
          if (p.isCoreMilestone) s += 15;
          return s;
        };
        return score(b) - score(a) || a.orderIndex - b.orderIndex;
      })
      .map((p) => ({
        ...p,
        reason:
          p.progress.status === 'STUCK' || p.progress.status === 'ATTEMPTING'
            ? 'Resume unfinished attempt to convert into solved'
            : weakTopicSet.has(p.topic)
              ? `Reinforce developing topic (${p.topic})`
              : `Continue Step ${p.stepNumber || 1} balanced path`,
      }));
  }

  const recommendations = [];
  const used = new Set();

  // Up to 2 due revision cards first in non-beginner mode (or 1 in beginner mode)
  const revCap = mode === 'BEGINNER' ? 1 : 2;
  for (const rev of dueItems.slice(0, revCap)) {
    recommendations.push({
      ...rev,
      reason: 'Scheduled Spaced Repetition Due · Active Recall',
      isRevisionRecommendation: true,
    });
    used.add(rev.id);
  }

  for (const cand of rankedUnsolved) {
    if (recommendations.length >= 6) break;
    if (used.has(cand.id)) continue;
    recommendations.push({
      ...cand,
      isRevisionRecommendation: false,
    });
    used.add(cand.id);
  }

  return {
    mode,
    daysUntilInterview,
    currentFocusStep: currentFocusStep
      ? {
          stepNumber: currentFocusStep.stepNumber,
          title: currentFocusStep.title,
          solvedCount: currentFocusStep.solvedCount,
          totalProblems: currentFocusStep.totalProblems,
        }
      : null,
    items: recommendations,
  };
}

/**
 * Lightweight, fast overview payload powering initial `/dsa` SSR hydration and dashboard KPIs.
 * Does NOT dump all 468 verbose problems, attempt histories, or notes into the initial response;
 * step problems & global table rows load via paginated `/api/v1/dsa/curriculum`.
 */
export async function getDsaOverviewData(userId, preferredTimeZone) {
  const [timeZone] = await Promise.all([
    preferredTimeZone || getUserTimezone(userId),
    ensureA2zCatalogSeeded(),
  ]);

  const [
    curatedDbRows,
    customProblems,
    progressRows,
    sheets,
    revisionOverview,
    planState,
    codingProfiles,
    codingActivities,
    recentAttempts,
    upcomingInterview,
  ] = await Promise.all([
    prisma.codingProblem.findMany({
      where: { isCurated: true },
      orderBy: [{ stepNumber: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        title: true,
        problemUrl: true,
        platform: true,
        difficulty: true,
        topic: true,
        subtopic: true,
        stepNumber: true,
        pattern: true,
        estimatedMinutes: true,
        expectedTimeComplexity: true,
        expectedSpaceComplexity: true,
        isCoreMilestone: true,
        isCurated: true,
        userId: true,
      },
    }),
    prisma.codingProblem.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.problemProgress.findMany({
      where: { userId },
      select: {
        id: true,
        problemId: true,
        status: true,
        timeSpentMinutes: true,
        attempts: true,
        isBookmarked: true,
        requiredHelp: true,
        difficultyExperienced: true,
        nextRevisionDate: true,
        lastAttemptedAt: true,
        firstSolvedAt: true,
        completedAt: true,
        lastRevisedAt: true,
        revisionCount: true,
        revisionInterval: true,
        dataOrigin: true,
        studySheetId: true,
        solutionNotes: true,
        approachUsed: true,
        codeSnippet: true,
      },
    }),
    getUserStudySheets(userId),
    getRevisionOverview(userId, timeZone),
    getStudyGoalAndPlan(userId, timeZone),
    prisma.codingProfile.findMany({
      where: { userId },
      include: { statistics: true },
      orderBy: { platform: 'asc' },
    }),
    prisma.codingActivity.findMany({
      where: { userId },
      orderBy: { activityDate: 'asc' },
      take: 365,
    }),
    prisma.problemAttempt.findMany({
      where: { userId },
      orderBy: { attemptedAt: 'desc' },
      take: 200,
      select: { attemptedAt: true, durationMinutes: true, status: true },
    }),
    prisma.interview.findFirst({
      where: { userId, result: 'PENDING', scheduledAt: { gte: new Date() } },
      orderBy: { scheduledAt: 'asc' },
      select: { id: true, companyName: true, jobRole: true, scheduledAt: true },
    }),
  ]);

  const progressByProblem = new Map(progressRows.map((p) => [p.problemId, p]));
  const allCuratedMerged = curatedDbRows
    .map((p) => buildCompactCatalogRow(p, progressByProblem.get(p.id)))
    .sort((a, b) => (a.stepNumber ?? 99) - (b.stepNumber ?? 99) || a.orderIndex - b.orderIndex);

  const customMerged = customProblems.map((p) => buildCompactCatalogRow(p, progressByProblem.get(p.id)));
  const allProblems = [...allCuratedMerged, ...customMerged];

  let solvedCount = 0;
  let independentSolvedCount = 0;
  let solvedWithHelpCount = 0;
  let masteredCount = 0;
  let attemptingCount = 0;
  let inProgressCount = 0;
  let stuckCount = 0;
  let needsRevisionCount = 0;
  let bookmarkedCount = 0;
  let totalTimeMinutes = 0;
  let externalSyncedCount = 0;

  let easyTotal = 0;
  let mediumTotal = 0;
  let hardTotal = 0;
  let easySolved = 0;
  let mediumSolved = 0;
  let hardSolved = 0;

  for (const item of allProblems) {
    const st = item.progress.status;
    const isSolved = SOLVED_SET.has(st);
    if (item.difficulty === 'EASY') {
      easyTotal += 1;
      if (isSolved) easySolved += 1;
    } else if (item.difficulty === 'HARD') {
      hardTotal += 1;
      if (isSolved) hardSolved += 1;
    } else {
      mediumTotal += 1;
      if (isSolved) mediumSolved += 1;
    }

    if (isSolved) solvedCount += 1;
    if (INDEPENDENT_SET.has(st)) independentSolvedCount += 1;
    if (st === 'SOLVED_WITH_HELP') solvedWithHelpCount += 1;
    if (st === 'MASTERED') masteredCount += 1;
    if (st === 'ATTEMPTING') attemptingCount += 1;
    if (st === 'IN_PROGRESS') inProgressCount += 1;
    if (st === 'STUCK') stuckCount += 1;
    if (st === 'NEEDS_REVISION') needsRevisionCount += 1;
    if (item.progress.isBookmarked) bookmarkedCount += 1;
    if (item.progress.dataOrigin === 'SYNCED') externalSyncedCount += 1;
    totalTimeMinutes += item.progress.timeSpentMinutes || 0;
  }

  // Build 18 Step Summaries
  const stepProblemBuckets = new Map();
  for (const p of allCuratedMerged) {
    const arr = stepProblemBuckets.get(p.stepNumber) || [];
    arr.push(p);
    stepProblemBuckets.set(p.stepNumber, arr);
  }

  const stepSummaries = A2Z_STEPS.map((step) => {
    const stepList = stepProblemBuckets.get(step.stepNumber) || [];
    const total = stepList.length;
    const solved = stepList.filter((p) => SOLVED_SET.has(p.progress.status)).length;
    const mastered = stepList.filter((p) => p.progress.status === 'MASTERED').length;
    const revisionDue = stepList.filter((p) => p.progress.status === 'NEEDS_REVISION').length;
    const attempted = stepList.filter((p) => ['ATTEMPTING', 'IN_PROGRESS', 'STUCK'].includes(p.progress.status)).length;
    const easy = stepList.filter((p) => p.difficulty === 'EASY').length;
    const medium = stepList.filter((p) => p.difficulty === 'MEDIUM').length;
    const hard = stepList.filter((p) => p.difficulty === 'HARD').length;
    const subtopics = [...new Set(stepList.map((p) => p.subtopic).filter(Boolean))];
    const nextSuggested = stepList.find((p) => !SOLVED_SET.has(p.progress.status)) || stepList[0] || null;

    return {
      ...step,
      subtopics,
      totalProblems: total,
      solvedCount: solved,
      masteredCount: mastered,
      attemptedCount: attempted,
      needsRevisionCount: revisionDue,
      completionPercent: total > 0 ? Math.round((solved / total) * 100) : 0,
      difficultyBreakdown: { easy, medium, hard },
      nextProblem: nextSuggested
        ? { id: nextSuggested.id, title: nextSuggested.title, difficulty: nextSuggested.difficulty }
        : null,
    };
  });

  // Topic stats across all 19 DSA topics + any custom topics
  const allTopicNames = [...new Set([...DSA_TOPICS, ...allProblems.map((p) => p.topic)])];
  const topicStats = allTopicNames.map((topic) => {
    const list = allProblems.filter((p) => p.topic === topic);
    const total = list.length;
    const solved = list.filter((p) => SOLVED_SET.has(p.progress.status)).length;
    const mastered = list.filter((p) => p.progress.status === 'MASTERED').length;
    const needsRevision = list.filter((p) => p.progress.status === 'NEEDS_REVISION').length;
    const attempted = list.filter((p) => ['ATTEMPTING', 'IN_PROGRESS', 'STUCK'].includes(p.progress.status)).length;
    return {
      topic,
      total,
      solved,
      mastered,
      needsRevision,
      attempted,
      percent: total > 0 ? Math.round((solved / total) * 100) : 0,
    };
  });

  const dueRevisionIds = new Set([
    ...revisionOverview.overdue.map((r) => r.problemId),
    ...revisionOverview.dueToday.map((r) => r.problemId),
  ]);

  const recommendations = buildRecommendations({
    mergedCatalog: allCuratedMerged,
    stepSummaries,
    topicStats,
    upcomingInterview,
    dailyMinutes: planState.goal.dailyMinutes || 90,
    dueRevisionIds,
  });

  const analytics = buildDsaAnalytics({
    timeZone,
    catalog: allProblems,
    progressRows,
    attempts: recentAttempts,
    activities: codingActivities,
    steps: A2Z_STEPS,
  });

  const readiness = computeDsaReadiness({
    catalog: allCuratedMerged,
    progressRows,
    topicStats,
    activityDaysLast30: analytics.activeDaysLast30,
    overdueRevisions: revisionOverview.stats.overdueCount,
    dueTodayRevisions: revisionOverview.stats.dueTodayCount,
    totalReviewsLogged: revisionOverview.stats.totalReviewsLogged,
  });

  const activeStepNum = recommendations.currentFocusStep?.stepNumber || 1;
  const activeStepProblems = allCuratedMerged.filter((p) => p.stepNumber === activeStepNum);

  const platformSnapshots = codingProfiles.map((cp) => ({
    id: cp.id,
    platform: cp.platform,
    username: cp.username,
    profileUrl: cp.profileUrl,
    syncStatus: cp.syncStatus,
    dataOrigin: cp.statistics?.dataOrigin || cp.dataOrigin,
    lastSyncedAt: cp.lastSyncedAt,
    lastError: cp.lastError,
    totalSolved: cp.statistics?.totalSolved || 0,
    easySolved: cp.statistics?.easySolved || 0,
    mediumSolved: cp.statistics?.mediumSolved || 0,
    hardSolved: cp.statistics?.hardSolved || 0,
    contestRating: cp.statistics?.contestRating || null,
    contestsAttended: cp.statistics?.contestsAttended || 0,
    currentStreak: cp.statistics?.currentStreak || 0,
  }));

  return {
    summary: {
      totalProblems: allProblems.length,
      curatedTotal: allCuratedMerged.length,
      customCount: customMerged.length,
      solvedCount,
      independentSolvedCount,
      solvedWithHelpCount,
      masteredCount,
      attemptedCount: attemptingCount + inProgressCount + stuckCount,
      attemptingCount,
      inProgressCount,
      stuckCount,
      needsRevisionCount,
      dueRevisionCount: revisionOverview.stats.totalDueCount,
      overdueRevisionCount: revisionOverview.stats.overdueCount,
      bookmarkedCount,
      totalTimeMinutes,
      completionPercent: allProblems.length > 0 ? Math.round((solvedCount / allProblems.length) * 100) : 0,
      easyTotal,
      mediumTotal,
      hardTotal,
      easySolved,
      mediumSolved,
      hardSolved,
      solvedToday: analytics.solvedToday,
      solvedThisWeek: analytics.solvedThisWeek,
      solvedThisMonth: analytics.solvedThisMonth,
      currentStreak: analytics.currentStreak,
      longestStreak: analytics.longestStreak,
      lastActivityDate: analytics.lastActivityDate,
      activeSheetsCount: sheets.length,
      externalSyncedCount,
      manualProgressCount: Math.max(0, solvedCount - externalSyncedCount),
    },
    beginnerFoundations: DSA_BEGINNER_FOUNDATIONS,
    steps: stepSummaries,
    topicStats,
    recommendations,
    activeStepNumber: activeStepNum,
    activeStepProblems,
    customProblems: customMerged,
    studySheets: sheets,
    revisions: {
      timeZone: revisionOverview.timeZone,
      stats: revisionOverview.stats,
      dueToday: revisionOverview.dueToday.slice(0, 20),
      overdue: revisionOverview.overdue.slice(0, 20),
    },
    studyPlan: {
      goal: planState.goal,
      todayKey: planState.todayKey,
      missedPastCount: planState.missedPastCount,
      todayProgress: planState.todayProgress,
      todayItems: planState.scheduleDays.find((d) => d.isToday)?.items || [],
    },
    analytics,
    readiness,
    platformSnapshots,
  };
}

/**
 * Legacy helper name kept for any internal caller/tests expecting `getDsaWorkspaceData`.
 */
export async function getDsaWorkspaceData(userId) {
  return getDsaOverviewData(userId);
}

/**
 * Paginated and filterable curriculum query returning lightweight compact problem rows.
 * Used when expanding any Step 1..18 accordion or searching/filtering across all 468+ items.
 */
export async function getDsaCurriculumProblems(
  userId,
  {
    stepNumber = null,
    topic = null,
    difficulty = null,
    status = null,
    platform = null,
    bookmarked = false,
    customOnly = false,
    search = '',
    sortBy = 'order',
    page = 1,
    pageSize = 60,
  } = {},
) {
  await ensureA2zCatalogSeeded();

  const where = {
    OR: customOnly ? [{ userId }] : [{ isCurated: true }, { userId }],
  };
  if (stepNumber) where.stepNumber = Number(stepNumber);
  if (topic) where.topic = topic;
  if (difficulty) where.difficulty = difficulty;
  if (platform) where.platform = platform;
  if (search && search.trim()) {
    const q = search.trim();
    where.AND = [
      {
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { topic: { contains: q, mode: 'insensitive' } },
          { pattern: { contains: q, mode: 'insensitive' } },
          { subtopic: { contains: q, mode: 'insensitive' } },
        ],
      },
    ];
  }

  const [dbProblems, progressRows] = await Promise.all([
    prisma.codingProblem.findMany({ where }),
    prisma.problemProgress.findMany({
      where: { userId, problem: where },
      select: {
        id: true,
        problemId: true,
        status: true,
        timeSpentMinutes: true,
        attempts: true,
        isBookmarked: true,
        requiredHelp: true,
        difficultyExperienced: true,
        nextRevisionDate: true,
        lastAttemptedAt: true,
        firstSolvedAt: true,
        lastRevisedAt: true,
        revisionCount: true,
        revisionInterval: true,
        dataOrigin: true,
        studySheetId: true,
        solutionNotes: true,
        approachUsed: true,
        codeSnippet: true,
      },
    }),
  ]);

  const progressMap = new Map(progressRows.map((p) => [p.problemId, p]));
  let rows = dbProblems.map((p) => buildCompactCatalogRow(p, progressMap.get(p.id)));

  if (status) {
    if (status === 'SOLVED_ANY') {
      rows = rows.filter((r) => SOLVED_SET.has(r.progress.status));
    } else if (status === 'UNSOLVED') {
      rows = rows.filter((r) => !SOLVED_SET.has(r.progress.status));
    } else {
      rows = rows.filter((r) => r.progress.status === status);
    }
  }
  if (bookmarked) {
    rows = rows.filter((r) => r.progress.isBookmarked);
  }

  const diffRank = { EASY: 1, MEDIUM: 2, HARD: 3 };
  rows.sort((a, b) => {
    if (sortBy === 'difficulty') {
      return (diffRank[a.difficulty] || 2) - (diffRank[b.difficulty] || 2) || a.orderIndex - b.orderIndex;
    }
    if (sortBy === 'status') {
      return a.progress.status.localeCompare(b.progress.status) || a.orderIndex - b.orderIndex;
    }
    if (sortBy === 'time') {
      return (a.estimatedMinutes || 25) - (b.estimatedMinutes || 25) || a.orderIndex - b.orderIndex;
    }
    return (a.stepNumber ?? 99) - (b.stepNumber ?? 99) || a.orderIndex - b.orderIndex;
  });

  const total = rows.length;
  const safeSize = Math.min(200, Math.max(10, Number(pageSize) || 60));
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.min(totalPages, Math.max(1, Number(page) || 1));
  const start = (safePage - 1) * safeSize;
  const items = rows.slice(start, start + safeSize);

  return {
    items,
    pagination: {
      page: safePage,
      pageSize: safeSize,
      total,
      totalPages,
    },
  };
}

/**
 * Lazy-loaded complete problem detail endpoint:
 * 4-level progressive hints, approach notes, prerequisites, detailed personal notes,
 * code snippet, attempt history, and spaced-repetition review history.
 */
export async function getDsaProblemDetail(userId, problemId) {
  await ensureA2zCatalogSeeded();

  const [problem, progress, attempts, revisionHistory, sheetMemberships] = await Promise.all([
    prisma.codingProblem.findFirst({
      where: { id: problemId, OR: [{ isCurated: true }, { userId }] },
    }),
    prisma.problemProgress.findUnique({
      where: { userId_problemId: { userId, problemId } },
    }),
    prisma.problemAttempt.findMany({
      where: { userId, problemId },
      orderBy: { attemptedAt: 'desc' },
      take: 30,
    }),
    prisma.revisionHistory.findMany({
      where: { userId, problemId },
      orderBy: { reviewedAt: 'desc' },
      take: 20,
    }),
    prisma.studySheetProblem.findMany({
      where: { problemId, studySheet: { userId } },
      select: { studySheet: { select: { id: true, title: true } } },
    }),
  ]);

  if (!problem) {
    throw new NotFoundError('Problem not found');
  }

  const enriched = mergeCatalogItem(problem, progress);
  const stepGuide = enriched.stepNumber ? A2Z_STEP_BY_NUMBER.get(enriched.stepNumber) || null : null;

  return {
    ...enriched,
    stepGuide: stepGuide ? { stepNumber: stepGuide.stepNumber, title: stepGuide.title, phase: stepGuide.phase } : null,
    progressDetail: progress || null,
    attempts,
    revisionHistory,
    studySheets: sheetMemberships.map((m) => m.studySheet),
  };
}

/**
 * Records status transitions, solving duration, structured notes, spaced repetition,
 * immutable `ProblemAttempt` audit logs, and real `CodingActivity` daily counts transactionally.
 */
export async function recordProblemProgress(userId, input) {
  const [problem, goalRow, timeZone] = await Promise.all([
    prisma.codingProblem.findFirst({
      where: { id: input.problemId, OR: [{ isCurated: true }, { userId }] },
    }),
    prisma.dsaStudyGoal.findUnique({
      where: { userId },
      select: { revisionIntervals: true },
    }),
    getUserTimezone(userId),
  ]);

  if (!problem) {
    throw new NotFoundError('Coding problem not found');
  }

  if (input.studySheetId) {
    await assertOwnedReference(prisma.studySheet, input.studySheetId, userId, 'Study sheet');
  }

  const now = new Date();
  const isSolved = SOLVED_SET.has(input.status);
  const isIndependent = INDEPENDENT_SET.has(input.status);
  const firstIntervalDays = goalRow?.revisionIntervals?.[0] ?? DEFAULT_REVISION_INTERVALS[0] ?? 2;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.problemProgress.findUnique({
      where: { userId_problemId: { userId, problemId: input.problemId } },
    });

    const previouslySolved = SOLVED_SET.has(existing?.status || 'TODO');
    const shouldScheduleRevision =
      input.scheduleRevision ??
      (input.status === 'NEEDS_REVISION' || (isSolved && !existing?.nextRevisionDate && input.status !== 'MASTERED'));

    const nextRevisionDate =
      input.status === 'MASTERED'
        ? addDaysUtc(now, goalRow?.revisionIntervals?.at(-1) ?? 60)
        : input.status === 'NEEDS_REVISION'
          ? addDaysUtc(now, 1)
          : shouldScheduleRevision
            ? addDaysUtc(now, firstIntervalDays)
            : existing?.nextRevisionDate ?? null;

    const addedMinutes = input.timeSpentMinutes ?? 0;
    const nextTotalMinutes = (existing?.timeSpentMinutes || 0) + addedMinutes;
    const nextAttempts = input.recordAttempt === false ? (existing?.attempts || 0) : (existing?.attempts || 0) + 1;

    const progress = await tx.problemProgress.upsert({
      where: { userId_problemId: { userId, problemId: input.problemId } },
      update: {
        status: input.status,
        timeSpentMinutes: nextTotalMinutes,
        attempts: nextAttempts,
        lastAttemptedAt: now,
        firstSolvedAt: isSolved ? (existing?.firstSolvedAt || now) : existing?.firstSolvedAt,
        completedAt: isIndependent ? now : existing?.completedAt,
        ...(input.solutionNotes !== undefined ? { solutionNotes: input.solutionNotes } : {}),
        ...(input.approachUsed !== undefined ? { approachUsed: input.approachUsed } : {}),
        ...(input.mistakesMade !== undefined ? { mistakesMade: input.mistakesMade } : {}),
        ...(input.edgeCasesNoted !== undefined ? { edgeCasesNoted: input.edgeCasesNoted } : {}),
        ...(input.timeComplexityRecorded !== undefined ? { timeComplexityRecorded: input.timeComplexityRecorded } : {}),
        ...(input.spaceComplexityRecorded !== undefined ? { spaceComplexityRecorded: input.spaceComplexityRecorded } : {}),
        ...(input.codeSnippet !== undefined ? { codeSnippet: input.codeSnippet } : {}),
        ...(input.difficultyExperienced !== undefined ? { difficultyExperienced: input.difficultyExperienced } : {}),
        ...(input.requiredHelp !== undefined
          ? { requiredHelp: input.requiredHelp }
          : input.status === 'SOLVED_WITH_HELP'
            ? { requiredHelp: true }
            : {}),
        ...(input.externalSubmissionUrl !== undefined
          ? { externalSubmissionUrl: input.externalSubmissionUrl || null }
          : {}),
        ...(input.isBookmarked !== undefined ? { isBookmarked: input.isBookmarked } : {}),
        ...(input.studySheetId !== undefined ? { studySheetId: input.studySheetId } : {}),
        nextRevisionDate,
        revisionInterval:
          input.status === 'MASTERED'
            ? goalRow?.revisionIntervals?.at(-1) ?? 60
            : shouldScheduleRevision
              ? firstIntervalDays
              : existing?.revisionInterval || 1,
      },
      create: {
        userId,
        problemId: input.problemId,
        status: input.status,
        timeSpentMinutes: addedMinutes,
        attempts: input.recordAttempt === false ? 0 : 1,
        lastAttemptedAt: now,
        firstSolvedAt: isSolved ? now : null,
        completedAt: isIndependent ? now : null,
        solutionNotes: input.solutionNotes ?? null,
        approachUsed: input.approachUsed ?? null,
        mistakesMade: input.mistakesMade ?? null,
        edgeCasesNoted: input.edgeCasesNoted ?? null,
        timeComplexityRecorded: input.timeComplexityRecorded ?? null,
        spaceComplexityRecorded: input.spaceComplexityRecorded ?? null,
        codeSnippet: input.codeSnippet ?? null,
        difficultyExperienced: input.difficultyExperienced ?? null,
        requiredHelp: input.requiredHelp ?? input.status === 'SOLVED_WITH_HELP',
        externalSubmissionUrl: input.externalSubmissionUrl || null,
        isBookmarked: input.isBookmarked ?? false,
        studySheetId: input.studySheetId ?? null,
        nextRevisionDate,
        revisionInterval: input.status === 'MASTERED' ? 60 : firstIntervalDays,
      },
    });

    if (input.recordAttempt !== false) {
      await tx.problemAttempt.create({
        data: {
          userId,
          problemId: input.problemId,
          status: input.status,
          durationMinutes: addedMinutes,
          difficultyExperienced: input.difficultyExperienced || null,
          requiredHelp: input.requiredHelp ?? input.status === 'SOLVED_WITH_HELP',
          approachNotes: input.approachUsed || input.solutionNotes || null,
          mistakes: input.mistakesMade || null,
          edgeCases: input.edgeCasesNoted || null,
          timeComplexity: input.timeComplexityRecorded || null,
          spaceComplexity: input.spaceComplexityRecorded || null,
          externalSubmissionUrl: input.externalSubmissionUrl || null,
          dataOrigin: 'MANUAL',
          attemptedAt: now,
        },
      });
    }

    if (input.studySheetId) {
      await tx.studySheetProblem.upsert({
        where: {
          studySheetId_problemId: {
            studySheetId: input.studySheetId,
            problemId: input.problemId,
          },
        },
        update: {},
        create: {
          studySheetId: input.studySheetId,
          problemId: input.problemId,
          sortOrder: 0,
        },
      });
    }

    // Record daily solved snapshot if newly solved today
    if (isSolved && !previouslySolved) {
      const dayKey = getDayKeyInTimezone(now, timeZone);
      const dayDate = new Date(`${dayKey}T00:00:00.000Z`);
      await tx.codingActivity.upsert({
        where: {
          userId_platform_activityDate: {
            userId,
            platform: problem.platform,
            activityDate: dayDate,
          },
        },
        update: {
          problemsSolved: { increment: 1 },
        },
        create: {
          userId,
          platform: problem.platform,
          activityDate: dayDate,
          problemsSolved: 1,
          notes: `Solved ${problem.title}`,
          dataOrigin: 'MANUAL',
        },
      });
    }

    return progress;
  });
}

export async function updateProblemNotes(userId, problemId, input) {
  const problem = await prisma.codingProblem.findFirst({
    where: { id: problemId, OR: [{ isCurated: true }, { userId }] },
    select: { id: true },
  });
  if (!problem) {
    throw new NotFoundError('Problem not found');
  }

  return prisma.problemProgress.upsert({
    where: { userId_problemId: { userId, problemId } },
    update: {
      ...(input.solutionNotes !== undefined ? { solutionNotes: input.solutionNotes } : {}),
      ...(input.approachUsed !== undefined ? { approachUsed: input.approachUsed } : {}),
      ...(input.mistakesMade !== undefined ? { mistakesMade: input.mistakesMade } : {}),
      ...(input.edgeCasesNoted !== undefined ? { edgeCasesNoted: input.edgeCasesNoted } : {}),
      ...(input.timeComplexityRecorded !== undefined ? { timeComplexityRecorded: input.timeComplexityRecorded } : {}),
      ...(input.spaceComplexityRecorded !== undefined ? { spaceComplexityRecorded: input.spaceComplexityRecorded } : {}),
      ...(input.codeSnippet !== undefined ? { codeSnippet: input.codeSnippet } : {}),
      ...(input.externalSubmissionUrl !== undefined
        ? { externalSubmissionUrl: input.externalSubmissionUrl || null }
        : {}),
      ...(input.isBookmarked !== undefined ? { isBookmarked: input.isBookmarked } : {}),
    },
    create: {
      userId,
      problemId,
      status: 'TODO',
      solutionNotes: input.solutionNotes ?? null,
      approachUsed: input.approachUsed ?? null,
      mistakesMade: input.mistakesMade ?? null,
      edgeCasesNoted: input.edgeCasesNoted ?? null,
      timeComplexityRecorded: input.timeComplexityRecorded ?? null,
      spaceComplexityRecorded: input.spaceComplexityRecorded ?? null,
      codeSnippet: input.codeSnippet ?? null,
      externalSubmissionUrl: input.externalSubmissionUrl || null,
      isBookmarked: input.isBookmarked ?? false,
    },
  });
}

export async function createCustomProblem(userId, input) {
  if (input.studySheetId) {
    await assertOwnedReference(prisma.studySheet, input.studySheetId, userId, 'Study sheet');
  }

  return prisma.$transaction(async (tx) => {
    const problem = await tx.codingProblem.create({
      data: {
        userId,
        title: input.title,
        problemUrl: input.problemUrl || null,
        platform: input.platform,
        difficulty: input.difficulty,
        topic: input.topic,
        subtopic: input.subtopic || null,
        stepNumber: input.stepNumber ?? null,
        pattern: input.pattern || null,
        estimatedMinutes: input.estimatedMinutes || 25,
        expectedTimeComplexity: input.expectedTimeComplexity || null,
        expectedSpaceComplexity: input.expectedSpaceComplexity || null,
        isCurated: false,
      },
    });
    if (input.studySheetId) {
      await tx.studySheetProblem.create({
        data: {
          studySheetId: input.studySheetId,
          problemId: problem.id,
          sortOrder: 0,
        },
      });
    }
    return problem;
  });
}

export async function deleteOwnedCustomProblem(userId, problemId) {
  const existing = await prisma.codingProblem.findUnique({ where: { id: problemId } });
  if (!existing) throw new NotFoundError('Problem not found');
  if (!existing.userId || existing.userId !== userId) {
    throw new ForbiddenError('Curated curriculum problems cannot be deleted');
  }
  await prisma.codingProblem.delete({ where: { id: problemId } });
  return { deleted: true, id: problemId };
}

export async function assignStepProblemsToSheet(arg1, arg2) {
  const userId = typeof arg1 === 'object' ? arg1.userId : arg1;
  const studySheetId = typeof arg1 === 'object' ? (arg1.sheetId || arg1.studySheetId) : (arg2.studySheetId || arg2.sheetId);
  const stepNumber = typeof arg1 === 'object' ? arg1.stepNumber : arg2.stepNumber;
  await assertOwnedReference(prisma.studySheet, studySheetId, userId, 'Study sheet');
  await ensureA2zCatalogSeeded();
  const problems = await prisma.codingProblem.findMany({
    where: { isCurated: true, stepNumber },
    select: { id: true },
  });
  if (!problems.length) return { count: 0, assignedCount: 0 };

  const existingCount = await prisma.studySheetProblem.count({ where: { studySheetId } });
  const res = await prisma.studySheetProblem.createMany({
    data: problems.map((p, idx) => ({
      studySheetId,
      problemId: p.id,
      sortOrder: existingCount + idx + 1,
    })),
    skipDuplicates: true,
  });
  return { count: res.count, assignedCount: res.count };
}

export async function deleteOwnedStudySheet(arg1, arg2) {
  const userId = typeof arg1 === 'object' ? arg1.userId : arg1;
  const studySheetId = typeof arg1 === 'object' ? (arg1.sheetId || arg1.studySheetId) : arg2;
  const sheet = await prisma.studySheet.findUnique({ where: { id: studySheetId } });
  if (!sheet) throw new NotFoundError('Study sheet not found');
  if (sheet.userId !== userId) throw new ForbiddenError('Access denied to study sheet');
  await prisma.studySheet.delete({ where: { id: studySheetId } });
}

/**
 * Retrieves concise real user DSA progress, weak topics, due revisions,
 * and recommendations so the AI Career Assistant stays grounded in truth.
 */
export async function getDsaAssistantSummary(userId) {
  const overview = await getDsaOverviewData(userId);
  return {
    solvedCount: overview.summary.solvedCount,
    totalProblems: overview.summary.totalProblems,
    completionPercent: overview.summary.completionPercent,
    easySolved: overview.summary.easySolved,
    mediumSolved: overview.summary.mediumSolved,
    hardSolved: overview.summary.hardSolved,
    currentStreak: overview.summary.currentStreak,
    dueRevisionCount: overview.summary.dueRevisionCount,
    overdueRevisionCount: overview.summary.overdueRevisionCount,
    currentFocusStep: overview.recommendations.currentFocusStep,
    recommendationMode: overview.recommendations.mode,
    recommendedNext: overview.recommendations.items.slice(0, 5).map((p) => ({
      id: p.id,
      title: p.title,
      difficulty: p.difficulty,
      topic: p.topic,
      reason: p.reason,
    })),
    weakTopics: overview.readiness.weakTopics.slice(0, 4).map((t) => ({
      topic: t.topic,
      solved: t.solved,
      total: t.total,
      needsRevision: t.needsRevision,
    })),
    strongTopics: overview.readiness.strongTopics.slice(0, 4).map((t) => t.topic),
    dueRevisions: [...overview.revisions.overdue, ...overview.revisions.dueToday]
      .slice(0, 5)
      .map((r) => ({ title: r.title, topic: r.topic })),
    studyGoal: {
      dailyTarget: overview.studyPlan.goal.dailyTarget,
      dailyMinutes: overview.studyPlan.goal.dailyMinutes,
      preferredLanguage: overview.studyPlan.goal.preferredLanguage,
    },
  };
}

/**
 * Generates deterministic, factual DSA mentoring guidance from real database records
 * when no external LLM key is configured or provider falls back.
 */
export function buildDsaFallbackReply(question, dsaSummary) {
  const q = String(question || '').toLowerCase();
  const focus = dsaSummary.currentFocusStep;
  const recs = dsaSummary.recommendedNext || [];
  const weak = dsaSummary.weakTopics || [];
  const revs = dsaSummary.dueRevisions || [];

  if (q.includes('weak') || q.includes('improve') || q.includes('focus')) {
    const lines = [
      `Based on your **${dsaSummary.solvedCount}/${dsaSummary.totalProblems}** solved progress (${dsaSummary.completionPercent}%):`,
    ];
    if (weak.length > 0) {
      lines.push(`- **Weak / Attention Topics:** ${weak.map((t) => `${t.topic} (${t.solved}/${t.total} solved, ${t.needsRevision} due review)`).join(', ')}`);
    } else if (focus) {
      lines.push(`- **Current Sequential Step:** Step ${focus.stepNumber} — **${focus.title}** (${focus.solvedCount}/${focus.totalProblems} completed)`);
    }
    if (revs.length > 0) {
      lines.push(`- **Due Revisit Queue (${dsaSummary.dueRevisionCount}):** ${revs.map((r) => r.title).join(', ')}`);
    }
    lines.push('Focus on clearing due spaced-repetition items before starting net-new topics.');
    return lines.join('\n');
  }

  if (q.includes('30-day') || q.includes('plan') || q.includes('hour') || q.includes('schedule') || q.includes('revision')) {
    const dailyTarget = q.includes('hour') ? 2 : dsaSummary.studyGoal.dailyTarget;
    return [
      `Here is a realistic schedule calibrated to **${dailyTarget} problems/day** (${q.includes('hour') ? '60' : dsaSummary.studyGoal.dailyMinutes} mins/day) in **${dsaSummary.studyGoal.preferredLanguage}**:`,
      focus ? `- **Days 1–10:** Complete active Step ${focus.stepNumber} (**${focus.title}**, ${focus.totalProblems - focus.solvedCount} remaining).` : '- **Days 1–10:** Focus sequentially on active curriculum step.',
      `- **Daily Spaced Repetition:** Clear due recalls first (${dsaSummary.dueRevisionCount} currently due).`,
      `- **Days 11–20:** Prioritize core Medium patterns in Arrays, Binary Search, Sliding Window, Trees & Graphs.`,
      `- **Days 21–30:** Dynamic Programming, Mixed Interview Sprints & timed mocks.`,
      '',
      'Use the **Study Plan** tab inside `/dsa` to generate and persist this schedule cleanly.',
    ].join('\n');
  }

  if (q.includes('binary search')) {
    return [
      '**Binary Search Intuition (Step 4):**',
      '1. Use Binary Search whenever the answer space is **monotonic** (`[false, ..., false, true, ..., true]`).',
      '2. Track safe boundaries (`low`, `high`) with `mid = low + Math.floor((high - low) / 2)`.',
      '3. Always ask: *If `mid` works, can I tighten right (`high = mid - 1`) for an even smaller valid answer, or tighten left (`low = mid + 1`) for a larger valid one?*',
      recs.length ? `\n**Suggested practice:** ${recs.slice(0, 3).map((r) => `${r.title} (${r.difficulty})`).join(', ')}.` : '',
    ].join('\n');
  }

  return [
    `**PlacePilot DSA Progress Snapshot:** ${dsaSummary.solvedCount}/${dsaSummary.totalProblems} solved (E:${dsaSummary.easySolved} · M:${dsaSummary.mediumSolved} · H:${dsaSummary.hardSolved}) · Streak: ${dsaSummary.currentStreak}d.`,
    focus ? `- **Active Step:** Step ${focus.stepNumber}: **${focus.title}** (${focus.solvedCount}/${focus.totalProblems})` : '',
    recs.length
      ? `\n**Recommended Next Problems (${dsaSummary.recommendationMode}):**\n${recs.map((r, idx) => `${idx + 1}. **${r.title}** (${r.difficulty} · ${r.topic}) — _${r.reason}_`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

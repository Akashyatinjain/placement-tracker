import {
  DEFAULT_REVISION_INTERVALS,
  DEFAULT_TIMEZONE,
  DSA_INDEPENDENT_STATUSES,
  DSA_SOLVED_STATUSES,
} from '@placepilot/backend/constants';
import { A2Z_META_BY_ID } from '@placepilot/backend/constants/dsa-a2z';
import { NotFoundError } from '@placepilot/backend/lib/errors';
import { prisma } from '@placepilot/backend/lib/prisma';

const SOLVED_STATUS_SET = new Set(DSA_SOLVED_STATUSES);

/**
 * Formats a Date into YYYY-MM-DD inside the user's configured IANA timezone.
 */
export function getDayKeyInTimezone(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || DEFAULT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: DEFAULT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
}

export function addDaysUtc(date = new Date(), days = 1) {
  return new Date(date.getTime() + days * 86_400_000);
}

/**
 * Computes the next spaced-repetition interval and status update from a rating.
 */
export function computeNextRevisionPlan({
  rating,
  currentIntervalDays = 1,
  currentStatus = 'SOLVED',
  intervals = DEFAULT_REVISION_INTERVALS,
  now = new Date(),
}) {
  const ladder = Array.isArray(intervals) && intervals.length >= 2 ? [...intervals].sort((a, b) => a - b) : DEFAULT_REVISION_INTERVALS;
  const firstStep = ladder[0] ?? 2;
  const finalStep = ladder.at(-1) ?? 60;
  let nextIntervalDays = firstStep;
  let nextStatus = currentStatus;

  switch (rating) {
    case 'FORGOT':
      nextIntervalDays = 1;
      nextStatus = 'NEEDS_REVISION';
      break;
    case 'DIFFICULT':
      nextIntervalDays = firstStep;
      nextStatus = 'NEEDS_REVISION';
      break;
    case 'REMEMBERED_WITH_HELP': {
      const cap = ladder[Math.min(2, ladder.length - 1)] ?? 14;
      nextIntervalDays = Math.min(cap, Math.max(firstStep, Math.round(Math.max(1, currentIntervalDays) * 1.5)));
      if (currentStatus === 'NEEDS_REVISION' || currentStatus === 'STUCK' || currentStatus === 'TODO') {
        nextStatus = 'SOLVED_WITH_HELP';
      }
      break;
    }
    case 'COMFORTABLE': {
      const nextTier = ladder.find((step) => step > currentIntervalDays);
      nextIntervalDays = nextTier ?? Math.min(90, Math.round(Math.max(firstStep, currentIntervalDays) * 1.6));
      if (!SOLVED_STATUS_SET.has(currentStatus)) {
        nextStatus = 'SOLVED';
      }
      break;
    }
    case 'MASTERED':
      nextIntervalDays = finalStep;
      nextStatus = 'MASTERED';
      break;
    default:
      nextIntervalDays = firstStep;
  }

  return {
    previousIntervalDays: currentIntervalDays || 1,
    newIntervalDays: nextIntervalDays,
    nextStatus,
    nextRevisionDate: addDaysUtc(now, nextIntervalDays),
  };
}

export async function getUserTimezone(userId) {
  const pref = await prisma.userPreference.findUnique({
    where: { userId },
    select: { timezone: true },
  });
  return pref?.timezone || DEFAULT_TIMEZONE;
}

export async function getRevisionOverview(userId, explicitTimezone = null) {
  const [timeZone, progressRows, historyRows] = await Promise.all([
    explicitTimezone ? Promise.resolve(explicitTimezone) : getUserTimezone(userId),
    prisma.problemProgress.findMany({
      where: {
        userId,
        OR: [
          { nextRevisionDate: { not: null } },
          { status: { in: ['NEEDS_REVISION', 'MASTERED', 'STUCK', 'SOLVED_WITH_HELP'] } },
        ],
      },
      include: {
        problem: {
          select: {
            id: true,
            title: true,
            topic: true,
            subtopic: true,
            stepNumber: true,
            difficulty: true,
            platform: true,
            problemUrl: true,
            pattern: true,
            estimatedMinutes: true,
            expectedTimeComplexity: true,
          },
        },
      },
      orderBy: [{ nextRevisionDate: 'asc' }, { updatedAt: 'desc' }],
    }),
    prisma.revisionHistory.findMany({
      where: { userId },
      orderBy: { reviewedAt: 'desc' },
      take: 30,
      include: {
        problem: {
          select: { id: true, title: true, topic: true, difficulty: true },
        },
      },
    }),
  ]);

  const now = new Date();
  const todayKey = getDayKeyInTimezone(now, timeZone);

  const overdue = [];
  const dueToday = [];
  const upcoming = [];
  const mastered = [];
  const weakTopicMap = new Map();

  for (const row of progressRows) {
    const meta = A2Z_META_BY_ID.get(row.problemId);
    const enriched = {
      progressId: row.id,
      problemId: row.problemId,
      title: row.problem.title,
      topic: row.problem.topic,
      subtopic: row.problem.subtopic || meta?.subtopic || null,
      stepNumber: row.problem.stepNumber || meta?.stepNumber || null,
      difficulty: row.problem.difficulty,
      platform: row.problem.platform,
      problemUrl: row.problem.problemUrl,
      pattern: row.problem.pattern || meta?.pattern || null,
      status: row.status,
      revisionCount: row.revisionCount,
      revisionInterval: row.revisionInterval,
      lastRevisionRating: row.lastRevisionRating,
      lastRevisedAt: row.lastRevisedAt,
      nextRevisionDate: row.nextRevisionDate,
      attempts: row.attempts,
      requiredHelp: row.requiredHelp,
    };

    if (row.status === 'MASTERED') {
      mastered.push(enriched);
    }

    const isWeak =
      row.status === 'STUCK' ||
      row.status === 'NEEDS_REVISION' ||
      row.status === 'SOLVED_WITH_HELP' ||
      row.lastRevisionRating === 'FORGOT' ||
      row.lastRevisionRating === 'DIFFICULT';

    if (isWeak) {
      const bucket = weakTopicMap.get(row.problem.topic) || {
        topic: row.problem.topic,
        struggleCount: 0,
        problems: [],
      };
      bucket.struggleCount += 1;
      if (bucket.problems.length < 5) {
        bucket.problems.push({ problemId: row.problemId, title: row.problem.title, status: row.status });
      }
      weakTopicMap.set(row.problem.topic, bucket);
    }

    if (row.nextRevisionDate) {
      const dueKey = getDayKeyInTimezone(new Date(row.nextRevisionDate), timeZone);
      if (dueKey < todayKey) {
        overdue.push(enriched);
      } else if (dueKey === todayKey || row.status === 'NEEDS_REVISION') {
        dueToday.push(enriched);
      } else if (row.status !== 'MASTERED') {
        upcoming.push(enriched);
      }
    } else if (row.status === 'NEEDS_REVISION') {
      dueToday.push(enriched);
    }
  }

  const weakTopics = [...weakTopicMap.values()].sort((a, b) => b.struggleCount - a.struggleCount);

  return {
    timeZone,
    todayKey,
    dueToday,
    overdue,
    upcoming: upcoming.slice(0, 60),
    mastered,
    weakTopics,
    history: historyRows.map((h) => ({
      id: h.id,
      problemId: h.problemId,
      problemTitle: h.problem?.title || 'Problem',
      topic: h.problem?.topic || '',
      difficulty: h.problem?.difficulty || 'MEDIUM',
      rating: h.rating,
      previousIntervalDays: h.previousIntervalDays,
      newIntervalDays: h.newIntervalDays,
      notes: h.notes,
      reviewedAt: h.reviewedAt,
    })),
    stats: {
      dueTodayCount: dueToday.length,
      overdueCount: overdue.length,
      totalDueCount: overdue.length + dueToday.length,
      upcomingCount: upcoming.length,
      masteredCount: mastered.length,
      totalReviewsLogged: historyRows.length,
    },
  };
}

export async function recordRevisionRating(userId, { problemId, rating, notes = null }) {
  const [problem, studyGoal] = await Promise.all([
    prisma.codingProblem.findFirst({
      where: {
        id: problemId,
        OR: [{ userId: null }, { userId }],
      },
      select: { id: true, title: true },
    }),
    prisma.dsaStudyGoal.findUnique({
      where: { userId },
      select: { revisionIntervals: true },
    }),
  ]);

  if (!problem) {
    throw new NotFoundError('Problem not found');
  }

  const now = new Date();
  const intervals = studyGoal?.revisionIntervals?.length ? studyGoal.revisionIntervals : DEFAULT_REVISION_INTERVALS;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.problemProgress.findUnique({
      where: { userId_problemId: { userId, problemId } },
    });

    const plan = computeNextRevisionPlan({
      rating,
      currentIntervalDays: existing?.revisionInterval || 1,
      currentStatus: existing?.status || 'SOLVED',
      intervals,
      now,
    });

    const progress = await tx.problemProgress.upsert({
      where: { userId_problemId: { userId, problemId } },
      update: {
        status: plan.nextStatus,
        lastRevisedAt: now,
        revisionCount: (existing?.revisionCount || 0) + 1,
        lastRevisionRating: rating,
        revisionInterval: plan.newIntervalDays,
        nextRevisionDate: plan.nextRevisionDate,
        completedAt: DSA_INDEPENDENT_STATUSES.includes(plan.nextStatus) ? (existing?.completedAt || now) : existing?.completedAt,
      },
      create: {
        userId,
        problemId,
        status: plan.nextStatus,
        lastRevisedAt: now,
        revisionCount: 1,
        lastRevisionRating: rating,
        revisionInterval: plan.newIntervalDays,
        nextRevisionDate: plan.nextRevisionDate,
        firstSolvedAt: SOLVED_STATUS_SET.has(plan.nextStatus) ? now : null,
        completedAt: DSA_INDEPENDENT_STATUSES.includes(plan.nextStatus) ? now : null,
      },
    });

    const historyEntry = await tx.revisionHistory.create({
      data: {
        userId,
        problemId,
        rating,
        previousIntervalDays: plan.previousIntervalDays,
        newIntervalDays: plan.newIntervalDays,
        notes: notes || null,
        reviewedAt: now,
      },
    });

    return { progress, historyEntry, plan };
  });
}

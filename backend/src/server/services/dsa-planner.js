import {
  DEFAULT_REVISION_INTERVALS,
  DSA_SOLVED_STATUSES,
} from '@placepilot/backend/constants';
import {
  A2Z_CURATED_PROBLEMS,
  A2Z_STEP_BY_NUMBER,
} from '@placepilot/backend/constants/dsa-a2z';
import { ForbiddenError, NotFoundError } from '@placepilot/backend/lib/errors';
import { prisma } from '@placepilot/backend/lib/prisma';
import { getDayKeyInTimezone, getUserTimezone } from '@placepilot/backend/server/services/dsa-revisions';

const SOLVED_SET = new Set(DSA_SOLVED_STATUSES);

const DEFAULT_GOAL = {
  dailyTarget: 3,
  weeklyTarget: 18,
  dailyMinutes: 90,
  targetCompletionDate: null,
  preferredDifficulty: 'BALANCED',
  preferredLanguage: 'JavaScript',
  availableDaysPerWeek: [1, 2, 3, 4, 5, 6],
  upcomingInterviewDate: null,
  revisionIntervals: DEFAULT_REVISION_INTERVALS,
};

function startOfUtcDayFromKey(dayKey) {
  return new Date(`${dayKey}T00:00:00.000Z`);
}

function addDaysToDayKey(dayKey, offset) {
  const base = startOfUtcDayFromKey(dayKey);
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0, 10);
}

function pickNextCandidateOrder(catalog, progressById, preferredDifficulty) {
  const unsolved = catalog.filter((p) => !SOLVED_SET.has(progressById.get(p.id)?.status || 'TODO'));
  if (preferredDifficulty === 'BEGINNER_EASY') {
    return [
      ...unsolved.filter((p) => p.difficulty === 'EASY'),
      ...unsolved.filter((p) => p.difficulty === 'MEDIUM'),
      ...unsolved.filter((p) => p.difficulty === 'HARD'),
    ];
  }
  if (preferredDifficulty === 'CHALLENGE_HARD') {
    return [
      ...unsolved.filter((p) => p.difficulty === 'HARD'),
      ...unsolved.filter((p) => p.difficulty === 'MEDIUM'),
      ...unsolved.filter((p) => p.difficulty === 'EASY'),
    ];
  }
  if (preferredDifficulty === 'INTERVIEW_MEDIUM') {
    return [
      ...unsolved.filter((p) => p.isCoreMilestone || p.difficulty === 'MEDIUM'),
      ...unsolved.filter((p) => !p.isCoreMilestone && p.difficulty !== 'MEDIUM'),
    ];
  }
  return unsolved;
}

export async function getStudyGoalAndPlan(userId, explicitTimezone = null) {
  const [timeZone, goalRow, planItems] = await Promise.all([
    explicitTimezone ? Promise.resolve(explicitTimezone) : getUserTimezone(userId),
    prisma.dsaStudyGoal.findUnique({ where: { userId } }),
    prisma.dailyStudyPlanItem.findMany({
      where: { userId },
      orderBy: [{ planDate: 'asc' }, { sortOrder: 'asc' }],
      include: {
        problem: {
          select: {
            id: true,
            title: true,
            difficulty: true,
            topic: true,
            platform: true,
            problemUrl: true,
            estimatedMinutes: true,
          },
        },
      },
      take: 140,
    }),
  ]);

  const goal = goalRow || { ...DEFAULT_GOAL, userId, isDefault: true };
  const todayKey = getDayKeyInTimezone(new Date(), timeZone);

  const groupedByDate = new Map();
  let missedPastCount = 0;
  let todayCompletedCount = 0;
  let todayTotalCount = 0;

  for (const item of planItems) {
    const dayKey = item.planDate.toISOString().slice(0, 10);
    if (dayKey < todayKey && !item.isCompleted) {
      missedPastCount += 1;
    }
    if (dayKey === todayKey) {
      todayTotalCount += 1;
      if (item.isCompleted) todayCompletedCount += 1;
    }
    const list = groupedByDate.get(dayKey) || [];
    list.push({
      id: item.id,
      planDate: dayKey,
      itemType: item.itemType,
      stepNumber: item.stepNumber,
      problemId: item.problemId,
      title: item.title,
      estimatedMinutes: item.estimatedMinutes,
      isCompleted: item.isCompleted,
      completedAt: item.completedAt,
      rescheduledFrom: item.rescheduledFrom ? item.rescheduledFrom.toISOString().slice(0, 10) : null,
      problem: item.problem || null,
    });
    groupedByDate.set(dayKey, list);
  }

  const scheduleDays = [...groupedByDate.entries()].map(([date, items]) => ({
    date,
    isToday: date === todayKey,
    isPast: date < todayKey,
    totalMinutes: items.reduce((sum, x) => sum + (x.estimatedMinutes || 0), 0),
    completedCount: items.filter((x) => x.isCompleted).length,
    totalCount: items.length,
    items,
  }));

  return {
    goal,
    todayKey,
    missedPastCount,
    todayProgress: {
      completed: todayCompletedCount,
      total: todayTotalCount,
    },
    scheduleDays,
  };
}

export async function upsertStudyGoal(userId, input) {
  const goal = await prisma.dsaStudyGoal.upsert({
    where: { userId },
    update: {
      dailyTarget: input.dailyTarget,
      weeklyTarget: input.weeklyTarget,
      dailyMinutes: input.dailyMinutes,
      targetCompletionDate: input.targetCompletionDate ? new Date(input.targetCompletionDate) : null,
      preferredDifficulty: input.preferredDifficulty,
      preferredLanguage: input.preferredLanguage,
      availableDaysPerWeek: input.availableDaysPerWeek,
      upcomingInterviewDate: input.upcomingInterviewDate ? new Date(input.upcomingInterviewDate) : null,
      revisionIntervals: input.revisionIntervals,
    },
    create: {
      userId,
      dailyTarget: input.dailyTarget,
      weeklyTarget: input.weeklyTarget,
      dailyMinutes: input.dailyMinutes,
      targetCompletionDate: input.targetCompletionDate ? new Date(input.targetCompletionDate) : null,
      preferredDifficulty: input.preferredDifficulty,
      preferredLanguage: input.preferredLanguage,
      availableDaysPerWeek: input.availableDaysPerWeek,
      upcomingInterviewDate: input.upcomingInterviewDate ? new Date(input.upcomingInterviewDate) : null,
      revisionIntervals: input.revisionIntervals,
    },
  });
  return goal;
}

export async function generateDailyStudyPlan(userId, { days = 7 } = {}) {
  const [timeZone, goalRow, progressRows] = await Promise.all([
    getUserTimezone(userId),
    prisma.dsaStudyGoal.findUnique({ where: { userId } }),
    prisma.problemProgress.findMany({
      where: { userId },
      select: { problemId: true, status: true, nextRevisionDate: true },
    }),
  ]);

  const goal = goalRow || DEFAULT_GOAL;
  const availableDays = new Set(goal.availableDaysPerWeek?.length ? goal.availableDaysPerWeek : [1, 2, 3, 4, 5, 6]);
  const progressById = new Map(progressRows.map((r) => [r.problemId, r]));
  const todayKey = getDayKeyInTimezone(new Date(), timeZone);
  const todayUtc = startOfUtcDayFromKey(todayKey);
  const horizonDays = Math.min(30, Math.max(1, days));

  const dueRevisions = progressRows
    .filter((r) => r.status === 'NEEDS_REVISION' || (r.nextRevisionDate && r.nextRevisionDate <= addDaysUtcEnd(horizonDays)))
    .sort((a, b) => {
      const da = a.nextRevisionDate ? a.nextRevisionDate.getTime() : 0;
      const db = b.nextRevisionDate ? b.nextRevisionDate.getTime() : 0;
      return da - db;
    });
  const revMeta = new Map(A2Z_CURATED_PROBLEMS.map((p) => [p.id, p]));
  const orderedNew = pickNextCandidateOrder(A2Z_CURATED_PROBLEMS, progressById, goal.preferredDifficulty);

  let revIdx = 0;
  let newIdx = 0;
  let lastConceptStep = -1;
  const toCreate = [];

  for (let d = 0; d < horizonDays; d += 1) {
    const dayKey = addDaysToDayKey(todayKey, d);
    const dayDate = startOfUtcDayFromKey(dayKey);
    const dow = dayDate.getUTCDay();
    if (!availableDays.has(dow)) continue;

    let minutesBudget = goal.dailyMinutes;
    let problemBudget = goal.dailyTarget;
    let sortOrder = 1;

    // 1. Add at most 1 due revision per day first if any queued
    if (revIdx < dueRevisions.length && problemBudget > 0 && minutesBudget >= 15) {
      const rev = dueRevisions[revIdx++];
      const meta = revMeta.get(rev.problemId);
      if (meta) {
        const est = Math.min(25, meta.estimatedMinutes || 20);
        toCreate.push({
          userId,
          planDate: dayDate,
          itemType: 'REVISION',
          stepNumber: meta.stepNumber,
          problemId: meta.id,
          title: `Revise: ${meta.title}`,
          estimatedMinutes: est,
          sortOrder: sortOrder++,
        });
        minutesBudget -= est;
        problemBudget -= 1;
      }
    }

    // 2. Peek next new problem step to insert 1 focused concept study item whenever step changes
    const peekNext = orderedNew[newIdx];
    if (peekNext && peekNext.stepNumber !== lastConceptStep && minutesBudget >= 35) {
      const stepGuide = A2Z_STEP_BY_NUMBER.get(peekNext.stepNumber);
      lastConceptStep = peekNext.stepNumber;
      toCreate.push({
        userId,
        planDate: dayDate,
        itemType: 'CONCEPT',
        stepNumber: peekNext.stepNumber,
        problemId: null,
        title: `Concept Study — Step ${peekNext.stepNumber}: ${stepGuide?.title || 'Core Patterns'}`,
        estimatedMinutes: 20,
        sortOrder: sortOrder++,
      });
      minutesBudget -= 20;
    }

    // 3. Fill remaining daily slots respecting target & study duration
    while (problemBudget > 0 && newIdx < orderedNew.length && minutesBudget >= 10) {
      const nextProb = orderedNew[newIdx++];
      const est = nextProb.estimatedMinutes || 25;
      toCreate.push({
        userId,
        planDate: dayDate,
        itemType: 'NEW_PROBLEM',
        stepNumber: nextProb.stepNumber,
        problemId: nextProb.id,
        title: nextProb.title,
        estimatedMinutes: est,
        sortOrder: sortOrder++,
      });
      minutesBudget -= est;
      problemBudget -= 1;
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.dailyStudyPlanItem.deleteMany({
      where: {
        userId,
        isCompleted: false,
        planDate: { gte: todayUtc },
      },
    });
    if (toCreate.length > 0) {
      await tx.dailyStudyPlanItem.createMany({ data: toCreate });
    }
  });

  return getStudyGoalAndPlan(userId, timeZone);
}

function addDaysUtcEnd(days) {
  return new Date(Date.now() + days * 86_400_000);
}

export async function togglePlanItemCompletion(userId, itemId, explicitState) {
  const existing = await prisma.dailyStudyPlanItem.findUnique({ where: { id: itemId } });
  if (!existing) throw new NotFoundError('Study plan item not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied to study plan item');
  const nextCompleted = explicitState !== undefined ? explicitState : !existing.isCompleted;
  return prisma.dailyStudyPlanItem.update({
    where: { id: itemId },
    data: {
      isCompleted: nextCompleted,
      completedAt: nextCompleted ? new Date() : null,
    },
  });
}

export async function rescheduleMissedPlanItems(userId, explicitTimezone = null) {
  const timeZone = explicitTimezone || (await getUserTimezone(userId));
  const todayKey = getDayKeyInTimezone(new Date(), timeZone);
  const todayUtc = startOfUtcDayFromKey(todayKey);

  const [goalRow, missed] = await Promise.all([
    prisma.dsaStudyGoal.findUnique({ where: { userId } }),
    prisma.dailyStudyPlanItem.findMany({
      where: {
        userId,
        isCompleted: false,
        planDate: { lt: todayUtc },
      },
      orderBy: [{ planDate: 'asc' }, { sortOrder: 'asc' }],
    }),
  ]);

  if (missed.length === 0) {
    return { rescheduled: 0, plan: await getStudyGoalAndPlan(userId, timeZone) };
  }

  const availableDays = new Set(goalRow?.availableDaysPerWeek?.length ? goalRow.availableDaysPerWeek : [1, 2, 3, 4, 5, 6]);
  const perDayCap = Math.max(2, goalRow?.dailyTarget || 3);

  const targetDates = [];
  for (let offset = 0; offset < 21 && targetDates.length < missed.length; offset += 1) {
    const dk = addDaysToDayKey(todayKey, offset);
    const dt = startOfUtcDayFromKey(dk);
    if (availableDays.has(dt.getUTCDay())) {
      for (let s = 0; s < perDayCap && targetDates.length < missed.length; s += 1) {
        targetDates.push(dt);
      }
    }
  }

  await prisma.$transaction(
    missed.map((item, idx) =>
      prisma.dailyStudyPlanItem.update({
        where: { id: item.id },
        data: {
          planDate: targetDates[idx] || todayUtc,
          rescheduledFrom: item.rescheduledFrom || item.planDate,
        },
      }),
    ),
  );

  return {
    rescheduled: missed.length,
    plan: await getStudyGoalAndPlan(userId, timeZone),
  };
}

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { A2Z_CURATED_PROBLEMS } from '@placepilot/backend/constants/dsa-a2z';
import { prisma } from '@placepilot/backend/lib/prisma';
import {
  createCustomProblem,
  deleteOwnedCustomProblem,
  getDsaAssistantSummary,
  getDsaCurriculumProblems,
  getDsaOverviewData,
  getDsaProblemDetail,
  recordProblemProgress,
  updateProblemNotes,
} from '@placepilot/backend/server/services/dsa';
import {
  getRevisionOverview,
  recordRevisionRating,
} from '@placepilot/backend/server/services/dsa-revisions';
import {
  getUserStudySheets,
  mutateStudySheet,
} from '@placepilot/backend/server/services/dsa-sheets';
import {
  generateDailyStudyPlan,
  rescheduleMissedPlanItems,
  togglePlanItemCompletion,
  upsertStudyGoal,
} from '@placepilot/backend/server/services/dsa-planner';

describe('DSA Preparation Management Integration Tests (placepilot_test)', () => {
  const user1Id = `dsa-int-u1-${Date.now()}`;
  const user2Id = `dsa-int-u2-${Date.now()}`;

  beforeAll(async () => {
    await prisma.user.createMany({
      data: [
        { id: user1Id, email: `${user1Id}@test.local`, name: 'DSA Learner 1', role: 'STUDENT' },
        { id: user2Id, email: `${user2Id}@test.local`, name: 'DSA Learner 2', role: 'STUDENT' },
      ],
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [user1Id, user2Id] } } });
    await prisma.$disconnect();
  });

  it('tracks empty account baseline accurately and isolates custom problems across users', async () => {
    const emptyOverview = await getDsaOverviewData(user2Id);
    expect(emptyOverview.summary.solvedCount).toBe(0);
    expect(emptyOverview.summary.curatedTotal).toBe(A2Z_CURATED_PROBLEMS.length);
    expect(emptyOverview.readiness.overallScore).toBe(0);
    expect(emptyOverview.recommendations.mode).toBe('BEGINNER');

    const custom = await createCustomProblem(user1Id, {
      title: 'User 1 Private Graph Problem',
      platform: 'CODEFORCES',
      difficulty: 'HARD',
      topic: 'Graphs',
      problemUrl: 'https://codeforces.com/problemset/problem/1/A',
    });

    // User 2 must not see or delete User 1's custom problem
    await expect(getDsaProblemDetail(user2Id, custom.id)).rejects.toThrow();
    await expect(deleteOwnedCustomProblem(user2Id, custom.id)).rejects.toThrow();

    await deleteOwnedCustomProblem(user1Id, custom.id);
    expect(await prisma.codingProblem.findUnique({ where: { id: custom.id } })).toBeNull();
  });

  it('logs 8-status transitions, accumulates attempts & solve time, and computes due spaced repetition without duplicating progress', async () => {
    const problemId = 'dsa-arrays-1';

    await recordProblemProgress(user1Id, {
      problemId,
      status: 'ATTEMPTING',
      timeSpentMinutes: 15,
      mistakesMade: 'Returned duplicate indices',
      recordAttempt: true,
    });

    await recordProblemProgress(user1Id, {
      problemId,
      status: 'SOLVED_WITH_HELP',
      timeSpentMinutes: 20,
      requiredHelp: true,
      approachUsed: 'HashMap complement check',
      codeSnippet: 'const map = new Map();',
      recordAttempt: true,
    });

    // Updating notes via PATCH should not increment attempts
    await updateProblemNotes(user1Id, problemId, {
      isBookmarked: true,
      edgeCasesNoted: 'Duplicate pairs targeting half of target',
    });

    const detail = await getDsaProblemDetail(user1Id, problemId);
    expect(detail.progress.status).toBe('SOLVED_WITH_HELP');
    expect(detail.progress.timeSpentMinutes).toBe(35);
    expect(detail.progress.attempts).toBe(2);
    expect(detail.progress.isBookmarked).toBe(true);
    expect(detail.attempts.length).toBe(2);
    expect(detail.hints.observation).toBeTruthy();
    expect(detail.hints.optimization).toBeTruthy();

    // Only one progress row may ever exist per user+problem
    const rowCount = await prisma.problemProgress.count({ where: { userId: user1Id, problemId } });
    expect(rowCount).toBe(1);

    // Rate spaced repetition & inspect RevisionHistory
    const revRes = await recordRevisionRating(user1Id, {
      problemId,
      rating: 'COMFORTABLE',
      notes: 'Clean recall under 5 minutes',
    });
    expect(revRes.historyEntry.newIntervalDays).toBeGreaterThanOrEqual(2);

    const revOverview = await getRevisionOverview(user1Id);
    expect(revOverview.history.length).toBeGreaterThanOrEqual(1);

    // Search & filter pagination returns matching row
    const filtered = await getDsaCurriculumProblems(user1Id, {
      search: 'Two Sum',
      bookmarked: true,
      page: 1,
      pageSize: 20,
    });
    expect(filtered.items.some((p) => p.id === problemId)).toBe(true);
  });

  it('manages multi-problem study sheets with global progress sync and cross-user isolation', async () => {
    const sheet = await mutateStudySheet(user1Id, {
      action: 'CREATE',
      title: 'Placement Crunch',
      description: 'Core problems',
      dailyTarget: 4,
    });

    await mutateStudySheet(user1Id, {
      action: 'ADD_PROBLEM',
      studySheetId: sheet.id,
      problemId: 'dsa-arrays-1', // Already solved above by user1!
    });

    await mutateStudySheet(user1Id, {
      action: 'ADD_EXTERNAL_PROBLEM',
      studySheetId: sheet.id,
      title: 'External Binary Search Drill',
      problemUrl: 'https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/',
      platform: 'LEETCODE',
      difficulty: 'MEDIUM',
      topic: 'Binary Search',
    });

    const dup = await mutateStudySheet(user1Id, {
      action: 'DUPLICATE',
      studySheetId: sheet.id,
      title: 'Placement Crunch Backup',
    });

    const user1Sheets = await getUserStudySheets(user1Id);
    const active = user1Sheets.find((s) => s.id === sheet.id);
    expect(active.totalProblems).toBe(2);
    expect(active.solvedProblems).toBe(1); // Synchronized seamlessly from global progress!
    expect(active.completionPercent).toBe(50);

    // Cross-user isolation on rename/duplicate/delete
    await expect(
      mutateStudySheet(user2Id, { action: 'RENAME', studySheetId: sheet.id, title: 'Hacked' }),
    ).rejects.toThrow();

    await mutateStudySheet(user1Id, { action: 'DELETE', studySheetId: dup.id });
    await mutateStudySheet(user1Id, { action: 'DELETE', studySheetId: sheet.id });
  });

  it('generates adaptive daily study schedules, toggles tasks, reschedules missed past tasks, and grounds AI context', async () => {
    await upsertStudyGoal(user1Id, {
      dailyTarget: 2,
      weeklyTarget: 12,
      dailyMinutes: 60,
      preferredDifficulty: 'BALANCED',
      preferredLanguage: 'JavaScript',
      availableDaysPerWeek: [0, 1, 2, 3, 4, 5, 6],
      revisionIntervals: [2, 7, 14, 30, 60],
    });

    const plan = await generateDailyStudyPlan(user1Id, { days: 5 });
    expect(plan.scheduleDays.length).toBe(5);
    const firstItem = plan.scheduleDays[0].items[0];
    const toggled = await togglePlanItemCompletion(user1Id, firstItem.id, true);
    expect(toggled.isCompleted).toBe(true);

    // Insert a past incomplete task and verify auto-rebalance moves it cleanly to today/future
    const pastDate = new Date(Date.now() - 3 * 86_400_000);
    await prisma.dailyStudyPlanItem.create({
      data: {
        userId: user1Id,
        planDate: pastDate,
        itemType: 'NEW_PROBLEM',
        stepNumber: 1,
        problemId: 'a2z-s01-01',
        title: 'Count Digits in a Number',
        estimatedMinutes: 12,
        isCompleted: false,
      },
    });
    const rebalanced = await rescheduleMissedPlanItems(user1Id);
    expect(rebalanced.rescheduled).toBe(1);
    expect(rebalanced.plan.missedPastCount).toBe(0);

    const aiCtx = await getDsaAssistantSummary(user1Id);
    expect(aiCtx.solvedCount).toBeGreaterThanOrEqual(1);
    expect(aiCtx.recommendedNext.length).toBeGreaterThan(0);
  });
});

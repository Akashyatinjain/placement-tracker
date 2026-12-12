import { describe, it, expect } from 'vitest';
import {
  A2Z_CURATED_PROBLEMS,
  A2Z_SLUG_TO_PROBLEM_ID,
  A2Z_STEPS,
  DSA_BEGINNER_FOUNDATIONS,
  extractProblemSlug,
} from '@placepilot/backend/constants/dsa-a2z';
import { DSA_STATUS_LIST } from '@placepilot/backend/constants';
import {
  dsaPlanActionSchema,
  dsaProgressSchema,
  dsaRevisionRateSchema,
  dsaSheetActionSchema,
  dsaStudyGoalSchema,
} from '@placepilot/backend/server/validators/career';
import {
  computeNextRevisionPlan,
  getDayKeyInTimezone,
} from '@placepilot/backend/server/services/dsa-revisions';
import { computeDsaReadiness } from '@placepilot/backend/server/services/dsa-readiness';
import { buildDsaAnalytics } from '@placepilot/backend/server/services/dsa-analytics';
import { buildTextReportPdf } from '@placepilot/backend/utils/pdf';

describe('DSA A2Z Catalog, Validators, Spaced Repetition & Analytics (Unit)', () => {
  it('maintains 450–500 unique non-duplicate curated problems across all 18 steps with valid URLs and 4-stage hints', () => {
    expect(A2Z_CURATED_PROBLEMS.length).toBeGreaterThanOrEqual(450);
    expect(A2Z_CURATED_PROBLEMS.length).toBeLessThanOrEqual(500);
    expect(A2Z_STEPS.length).toBe(18);

    const ids = new Set();
    const urls = new Set();
    const stepCoverage = new Set();

    for (const p of A2Z_CURATED_PROBLEMS) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(urls.has(p.problemUrl)).toBe(false);
      urls.add(p.problemUrl);
      expect(p.problemUrl).toMatch(/^https:\/\//);
      expect(['EASY', 'MEDIUM', 'HARD']).toContain(p.difficulty);
      expect(p.hints?.observation?.length).toBeGreaterThan(5);
      expect(p.hints?.pattern?.length).toBeGreaterThan(3);
      expect(p.hints?.approach?.length).toBeGreaterThan(5);
      expect(p.hints?.optimization?.length).toBeGreaterThan(5);
      stepCoverage.add(p.stepNumber);
    }

    expect(stepCoverage.size).toBe(18);
    expect(DSA_BEGINNER_FOUNDATIONS.asymptoticNotations.length).toBe(3);
    expect(DSA_BEGINNER_FOUNDATIONS.fiveStepMethod.length).toBe(5);

    // Slug matching index resolution
    expect(extractProblemSlug('https://leetcode.com/problems/two-sum/description/', 'LEETCODE')).toBe('LEETCODE:two-sum');
    expect(A2Z_SLUG_TO_PROBLEM_ID.get('LEETCODE:two-sum')).toBe('dsa-arrays-1');
  });

  it('validates all 8 DSA problem statuses, rich notes, sheets, goals, and revision inputs via Zod', () => {
    for (const st of DSA_STATUS_LIST) {
      const parsed = dsaProgressSchema.safeParse({
        problemId: 'dsa-arrays-1',
        status: st,
        timeSpentMinutes: 25,
        approachUsed: 'HashMap lookup',
        difficultyExperienced: 'AS_EXPECTED',
      });
      expect(parsed.success).toBe(true);
    }

    expect(dsaProgressSchema.safeParse({ problemId: 'dsa-arrays-1', status: 'INVALID' }).success).toBe(false);
    expect(dsaRevisionRateSchema.safeParse({ problemId: 'dsa-arrays-1', rating: 'COMFORTABLE' }).success).toBe(true);
    expect(dsaSheetActionSchema.safeParse({ action: 'CREATE', title: 'Top 50 Arrays', dailyTarget: 3 }).success).toBe(true);
    expect(dsaStudyGoalSchema.safeParse({ dailyTarget: 4, dailyMinutes: 120, availableDaysPerWeek: [1, 2, 3, 4, 5] }).success).toBe(true);
    expect(dsaPlanActionSchema.safeParse({ action: 'RESCHEDULE_MISSED' }).success).toBe(true);
  });

  it('adjusts spaced-repetition intervals across all 5 Anki recall ratings cleanly', () => {
    const fixedNow = new Date('2026-06-01T00:00:00.000Z');
    const intervals = [2, 7, 14, 30, 60];

    const forgot = computeNextRevisionPlan({ rating: 'FORGOT', currentIntervalDays: 14, currentStatus: 'SOLVED', intervals, now: fixedNow });
    expect(forgot.newIntervalDays).toBe(1);
    expect(forgot.nextStatus).toBe('NEEDS_REVISION');

    const diff = computeNextRevisionPlan({ rating: 'DIFFICULT', currentIntervalDays: 14, currentStatus: 'SOLVED', intervals, now: fixedNow });
    expect(diff.newIntervalDays).toBe(2);
    expect(diff.nextStatus).toBe('NEEDS_REVISION');

    const withHelp = computeNextRevisionPlan({ rating: 'REMEMBERED_WITH_HELP', currentIntervalDays: 4, currentStatus: 'NEEDS_REVISION', intervals, now: fixedNow });
    expect(withHelp.newIntervalDays).toBe(6);
    expect(withHelp.nextStatus).toBe('SOLVED_WITH_HELP');

    const comfy = computeNextRevisionPlan({ rating: 'COMFORTABLE', currentIntervalDays: 2, currentStatus: 'SOLVED', intervals, now: fixedNow });
    expect(comfy.newIntervalDays).toBe(7);

    const mastered = computeNextRevisionPlan({ rating: 'MASTERED', currentIntervalDays: 30, currentStatus: 'SOLVED', intervals, now: fixedNow });
    expect(mastered.newIntervalDays).toBe(60);
    expect(mastered.nextStatus).toBe('MASTERED');

    expect(getDayKeyInTimezone(new Date('2026-06-01T22:00:00.000Z'), 'Asia/Kolkata')).toBe('2026-06-02');
  });

  it('computes readiness safely on empty progress and scales accurately with solved/independent problems', () => {
    const emptyReadiness = computeDsaReadiness({
      catalog: A2Z_CURATED_PROBLEMS.slice(0, 20),
      progressRows: [],
      topicStats: [{ topic: 'Arrays', total: 20, solved: 0, mastered: 0, needsRevision: 0, attempted: 0, percent: 0 }],
    });
    expect(emptyReadiness.overallScore).toBe(0);
    expect(emptyReadiness.notStartedTopics.length).toBe(1);
    expect(emptyReadiness.disclaimer).toContain('does not guarantee');

    const partialReadiness = computeDsaReadiness({
      catalog: A2Z_CURATED_PROBLEMS.slice(0, 10),
      progressRows: A2Z_CURATED_PROBLEMS.slice(0, 5).map((p) => ({ problemId: p.id, status: 'MASTERED', timeSpentMinutes: 20 })),
      topicStats: [{ topic: 'Arrays', total: 10, solved: 5, mastered: 5, needsRevision: 0, attempted: 0, percent: 50 }],
      activityDaysLast30: 10,
      totalReviewsLogged: 4,
    });
    expect(partialReadiness.overallScore).toBeGreaterThan(40);
  });

  it('builds 84-day heatmap, streaks, and valid multi-page PDF exports', () => {
    const analytics = buildDsaAnalytics({
      timeZone: 'Asia/Kolkata',
      catalog: A2Z_CURATED_PROBLEMS.slice(0, 10),
      progressRows: [],
      attempts: [],
      activities: [],
      steps: A2Z_STEPS,
    });
    expect(analytics.heatmap.length).toBe(84);
    expect(analytics.currentStreak).toBe(0);
    expect(analytics.difficultyChart.reduce((s, d) => s + d.total, 0)).toBe(10);

    const pdf = buildTextReportPdf({
      title: 'PlacePilot DSA Test Report',
      subtitle: 'Unit Verification',
      sections: [{ heading: 'Summary', lines: Array.from({ length: 65 }, (_, i) => `Curriculum Item #${i + 1}`) }],
    });
    const text = pdf.toString('utf8');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 2');
    expect(text).toContain('%%EOF');
  });
});

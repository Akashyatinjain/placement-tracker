import { DSA_SOLVED_STATUSES } from '@placepilot/backend/constants';
import { getDayKeyInTimezone } from '@placepilot/backend/server/services/dsa-revisions';

const SOLVED_SET = new Set(DSA_SOLVED_STATUSES);

function shiftDayKey(dayKey, deltaDays) {
  const dt = new Date(`${dayKey}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes heatmap (84 days / 12 weeks), streaks, today/weekly/monthly progress,
 * difficulty breakdown, topic mastery chart rows, and curriculum phase completion
 * strictly from stored CodingActivity, ProblemAttempt, ProblemProgress & RevisionHistory rows.
 */
export function buildDsaAnalytics({
  timeZone,
  catalog,
  progressRows,
  attempts = [],
  activities = [],
  steps = [],
}) {
  const now = new Date();
  const todayKey = getDayKeyInTimezone(now, timeZone);

  const countByDate = new Map();
  const addActivity = (dayKey, amount = 1) => {
    if (!dayKey) return;
    countByDate.set(dayKey, (countByDate.get(dayKey) || 0) + amount);
  };

  // Explicit platform / manual coding activity snapshots
  for (const act of activities) {
    const key = new Date(act.activityDate).toISOString().slice(0, 10);
    if ((act.problemsSolved || 0) > 0) {
      addActivity(key, act.problemsSolved);
    }
  }

  // Track unique solved-per-day from firstSolvedAt / completedAt to avoid inflating counts when synced + logged
  const solvedDaysByProblem = new Map();
  for (const prog of progressRows) {
    const solvedTs = prog.firstSolvedAt || prog.completedAt;
    if (SOLVED_SET.has(prog.status) && solvedTs) {
      const key = getDayKeyInTimezone(new Date(solvedTs), timeZone);
      solvedDaysByProblem.set(prog.problemId, key);
      if (!countByDate.has(key)) {
        addActivity(key, 1);
      } else {
        // Ensure today's heatmap shows at least cumulative distinct actions without fabricating
        countByDate.set(key, Math.max(countByDate.get(key) || 0, 1));
      }
    }
  }
  for (const att of attempts) {
    if (att.attemptedAt) {
      const key = getDayKeyInTimezone(new Date(att.attemptedAt), timeZone);
      if (!countByDate.has(key)) addActivity(key, 1);
    }
  }

  // 84-day (12 weeks) activity heatmap sorted oldest -> today
  const heatmap = [];
  let activeDaysLast30 = 0;
  let solvedToday = 0;
  let solvedThisWeek = 0;
  let solvedThisMonth = 0;
  const weekCutoff = shiftDayKey(todayKey, -6);
  const monthCutoff = shiftDayKey(todayKey, -29);

  for (const [, solvedDay] of solvedDaysByProblem.entries()) {
    if (solvedDay === todayKey) solvedToday += 1;
    if (solvedDay >= weekCutoff) solvedThisWeek += 1;
    if (solvedDay >= monthCutoff) solvedThisMonth += 1;
  }

  for (let offset = -83; offset <= 0; offset += 1) {
    const dateKey = shiftDayKey(todayKey, offset);
    const count = countByDate.get(dateKey) || 0;
    if (dateKey >= monthCutoff && count > 0) activeDaysLast30 += 1;
    const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;
    heatmap.push({ date: dateKey, count, level });
  }

  // Calculate current streak & longest streak purely from real activity dates
  const activeDatesSorted = [...countByDate.entries()]
    .filter(([, c]) => c > 0)
    .map(([d]) => d)
    .sort();
  const activeSet = new Set(activeDatesSorted);

  let currentStreak = 0;
  let probe = activeSet.has(todayKey) ? todayKey : shiftDayKey(todayKey, -1);
  while (activeSet.has(probe)) {
    currentStreak += 1;
    probe = shiftDayKey(probe, -1);
  }

  let longestStreak = 0;
  let running = 0;
  let prevDay = null;
  for (const d of activeDatesSorted) {
    if (prevDay && shiftDayKey(prevDay, 1) === d) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevDay = d;
  }

  // Weekly 8-week consistency chart
  const weeklyActivity = [];
  for (let w = 7; w >= 0; w -= 1) {
    const endKey = shiftDayKey(todayKey, -w * 7);
    const startKey = shiftDayKey(endKey, -6);
    let actions = 0;
    let uniqueSolved = 0;
    for (let i = 0; i < 7; i += 1) {
      const k = shiftDayKey(startKey, i);
      actions += countByDate.get(k) || 0;
    }
    for (const [, solvedDay] of solvedDaysByProblem.entries()) {
      if (solvedDay >= startKey && solvedDay <= endKey) uniqueSolved += 1;
    }
    weeklyActivity.push({
      week: `${startKey.slice(5)}`,
      solved: uniqueSolved,
      activity: actions,
    });
  }

  // Monthly 6-month consistency chart
  const monthlyConsistency = [];
  const baseMonth = new Date(`${todayKey.slice(0, 7)}-01T00:00:00.000Z`);
  for (let m = 5; m >= 0; m -= 1) {
    const dt = new Date(Date.UTC(baseMonth.getUTCFullYear(), baseMonth.getUTCMonth() - m, 1));
    const prefix = dt.toISOString().slice(0, 7);
    const label = dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    let activeDays = 0;
    let solved = 0;
    for (const [k, v] of countByDate.entries()) {
      if (k.startsWith(prefix) && v > 0) activeDays += 1;
    }
    for (const [, solvedDay] of solvedDaysByProblem.entries()) {
      if (solvedDay.startsWith(prefix)) solved += 1;
    }
    monthlyConsistency.push({ month: label, monthKey: prefix, activeDays, solved });
  }

  // Difficulty distribution chart
  const progressById = new Map(progressRows.map((p) => [p.problemId, p]));
  const diffChart = [
    { difficulty: 'EASY', total: 0, solved: 0, remaining: 0 },
    { difficulty: 'MEDIUM', total: 0, solved: 0, remaining: 0 },
    { difficulty: 'HARD', total: 0, solved: 0, remaining: 0 },
  ];
  const diffMap = new Map(diffChart.map((d) => [d.difficulty, d]));

  for (const problem of catalog) {
    const entry = diffMap.get(problem.difficulty);
    if (!entry) continue;
    entry.total += 1;
    if (SOLVED_SET.has(progressById.get(problem.id)?.status || 'TODO')) {
      entry.solved += 1;
    }
  }
  for (const d of diffChart) {
    d.remaining = Math.max(0, d.total - d.solved);
    d.percent = d.total > 0 ? Math.round((d.solved / d.total) * 100) : 0;
  }

  // Curriculum phase completion chart
  const phaseBuckets = new Map();
  for (const s of steps) {
    phaseBuckets.set(s.phase, { phase: s.phase, total: 0, solved: 0 });
  }
  const stepPhaseMap = new Map(steps.map((s) => [s.stepNumber, s.phase]));
  for (const p of catalog) {
    const phase = stepPhaseMap.get(p.stepNumber) || 'Other';
    const bucket = phaseBuckets.get(phase) || { phase, total: 0, solved: 0 };
    bucket.total += 1;
    if (SOLVED_SET.has(progressById.get(p.id)?.status || 'TODO')) {
      bucket.solved += 1;
    }
    phaseBuckets.set(phase, bucket);
  }
  const curriculumCompletion = [...phaseBuckets.values()].map((b) => ({
    ...b,
    percent: b.total > 0 ? Math.round((b.solved / b.total) * 100) : 0,
  }));

  const lastActivityDate = activeDatesSorted.length ? activeDatesSorted.at(-1) : null;

  return {
    todayKey,
    solvedToday,
    solvedThisWeek,
    solvedThisMonth,
    activeDaysLast30,
    currentStreak,
    longestStreak,
    lastActivityDate,
    heatmap,
    difficultyChart: diffChart,
    weeklyActivity,
    monthlyConsistency,
    curriculumCompletion,
  };
}

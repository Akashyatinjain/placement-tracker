import {
  DSA_INDEPENDENT_STATUSES,
  DSA_SOLVED_STATUSES,
} from '@placepilot/backend/constants';
import {
  A2Z_CURATED_PROBLEMS,
  A2Z_STEPS,
} from '@placepilot/backend/constants/dsa-a2z';

const SOLVED_SET = new Set(DSA_SOLVED_STATUSES);
const INDEPENDENT_SET = new Set(DSA_INDEPENDENT_STATUSES);

const TOPIC_INTERVIEW_WEIGHT = new Map([
  ['Arrays', 1.4],
  ['Strings', 1.2],
  ['Binary Search', 1.3],
  ['Linked Lists', 1.1],
  ['Stack and Queue', 1.2],
  ['Two Pointers', 1.3],
  ['Sliding Window', 1.3],
  ['Trees', 1.4],
  ['Binary Search Trees', 1.1],
  ['Heaps', 1.2],
  ['Graphs', 1.4],
  ['Dynamic Programming', 1.5],
  ['Greedy Algorithms', 1.2],
  ['Recursion', 1.1],
  ['Backtracking', 1.2],
]);

/**
 * Computes an explainable placement-readiness breakdown strictly from
 * real stored progress, revision consistency, coding streak, and topic coverage.
 * Explicitly clarifies that readiness measures preparation rigor, never predicting hiring offers.
 */
export function computeDsaReadiness({
  catalog = A2Z_CURATED_PROBLEMS,
  progressRows = [],
  topicStats = [],
  activityDaysLast30 = 0,
  overdueRevisions = 0,
  dueTodayRevisions = 0,
  totalReviewsLogged = 0,
}) {
  const progressById = new Map(progressRows.map((p) => [p.problemId, p]));
  const totalCurated = Math.max(1, catalog.length);

  let solvedCount = 0;
  let independentSolvedCount = 0;
  let solvedMinutesCount = 0;
  let solvedMinutesSum = 0;
  let mediumHardTotal = 0;
  let mediumHardSolved = 0;
  let remainingMinutes = 0;

  for (const problem of catalog) {
    if (problem.difficulty !== 'EASY') mediumHardTotal += 1;
    const prog = progressById.get(problem.id);
    const status = prog?.status || 'TODO';
    if (SOLVED_SET.has(status)) {
      solvedCount += 1;
      if (problem.difficulty !== 'EASY') mediumHardSolved += 1;
      if (INDEPENDENT_SET.has(status)) independentSolvedCount += 1;
      if (prog?.timeSpentMinutes > 0) {
        solvedMinutesCount += 1;
        solvedMinutesSum += prog.timeSpentMinutes;
      }
    } else {
      remainingMinutes += problem.estimatedMinutes || 25;
    }
  }

  const curriculumScore = Math.min(100, Math.round((solvedCount / totalCurated) * 100));
  const difficultyScore = mediumHardTotal > 0 ? Math.round((mediumHardSolved / mediumHardTotal) * 100) : 0;
  const independenceScore = solvedCount > 0 ? Math.round((independentSolvedCount / solvedCount) * 100) : 0;

  const totalTopics = Math.max(1, topicStats.length);
  const coveredTopics = topicStats.filter((t) => t.solved > 0).length;
  const topicCoverageScore = Math.round((coveredTopics / totalTopics) * 100);

  const overduePenalty = Math.min(40, overdueRevisions * 8);
  const revisionBase = solvedCount === 0 ? 0 : Math.max(25, Math.min(100, 65 + totalReviewsLogged * 5 - overduePenalty));
  const consistencyScore = Math.min(100, Math.round((activityDaysLast30 / 15) * 100));

  // Weighted transparent composite (0..100)
  const factors = [
    {
      key: 'curriculumCoverage',
      label: 'Curriculum Completion',
      weight: 25,
      score: curriculumScore,
      detail: `${solvedCount}/${totalCurated} curated curriculum problems completed`,
    },
    {
      key: 'topicBreadth',
      label: 'Topic Breadth & Core Coverage',
      weight: 20,
      score: topicCoverageScore,
      detail: `${coveredTopics}/${totalTopics} DSA topics actively practiced`,
    },
    {
      key: 'difficultyProgression',
      label: 'Medium & Hard Readiness',
      weight: 20,
      score: difficultyScore,
      detail: `${mediumHardSolved}/${mediumHardTotal} Medium/Hard problems solved`,
    },
    {
      key: 'independence',
      label: 'Independent Solving Ability',
      weight: 15,
      score: independenceScore,
      detail: solvedCount > 0 ? `${independentSolvedCount}/${solvedCount} solved without help or mastered` : 'No solved problems recorded yet',
    },
    {
      key: 'revisionConsistency',
      label: 'Spaced Repetition Hygiene',
      weight: 10,
      score: revisionBase,
      detail: `${totalReviewsLogged} reviews logged · ${overdueRevisions} overdue`,
    },
    {
      key: 'recentActivity',
      label: '30-Day Coding Consistency',
      weight: 10,
      score: consistencyScore,
      detail: `${activityDaysLast30} active coding day(s) in the last 30 days`,
    },
  ];

  const overallScore = Math.round(
    factors.reduce((sum, f) => sum + (f.score * f.weight) / 100, 0),
  );

  const tier =
    overallScore >= 80
      ? 'Interview Ready'
      : overallScore >= 55
        ? 'Building Strong Momentum'
        : overallScore >= 25
          ? 'Solid Foundation In Progress'
          : 'Getting Started';

  const strongTopics = topicStats
    .filter((t) => t.solved >= 3 && t.percent >= 40)
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 6);

  const weakTopics = topicStats
    .filter((t) => (t.attempted > 0 || t.needsRevision > 0) && t.percent < 50)
    .sort((a, b) => (b.needsRevision * 2 + b.attempted) - (a.needsRevision * 2 + a.attempted))
    .slice(0, 6);

  const notStartedTopics = topicStats
    .filter((t) => t.solved === 0 && t.attempted === 0)
    .sort((a, b) => (TOPIC_INTERVIEW_WEIGHT.get(b.topic) || 1) - (TOPIC_INTERVIEW_WEIGHT.get(a.topic) || 1));

  const recommendedFocusAreas = [];
  if (overdueRevisions + dueTodayRevisions > 0) {
    recommendedFocusAreas.push(`Clear ${overdueRevisions + dueTodayRevisions} due spaced-repetition problem(s) first to preserve memory.`);
  }
  for (const wt of weakTopics.slice(0, 2)) {
    recommendedFocusAreas.push(`Reinforce ${wt.topic} (${wt.solved}/${wt.total} solved, ${wt.needsRevision} due review).`);
  }
  const activeStep = A2Z_STEPS.find((s) => {
    const stepProblems = catalog.filter((p) => p.stepNumber === s.stepNumber);
    const done = stepProblems.filter((p) => SOLVED_SET.has(progressById.get(p.id)?.status || 'TODO')).length;
    return done < stepProblems.length;
  });
  if (activeStep) {
    recommendedFocusAreas.push(`Continue sequentially with Step ${activeStep.stepNumber}: ${activeStep.title}.`);
  }

  return {
    overallScore,
    tier,
    disclaimer:
      'Preparation readiness is an explainable signal of curriculum completion, topic breadth, independent problem solving, and revision hygiene. It does not guarantee hiring or interview outcomes.',
    factors,
    strongTopics,
    weakTopics,
    notStartedTopics,
    recommendedFocusAreas,
    avgMinutesPerSolved: solvedMinutesCount > 0 ? Math.round(solvedMinutesSum / solvedMinutesCount) : null,
    estimatedRemainingHours: Math.round(remainingMinutes / 60),
    summaryCounts: {
      solvedCount,
      independentSolvedCount,
      mediumHardSolved,
      totalCurated,
    },
  };
}

const PLATFORM_PREFIX = {
  LEETCODE: 'https://leetcode.com/problems/',
  GEEKSFORGEEKS: 'https://www.geeksforgeeks.org/problems/',
  CODEFORCES: 'https://codeforces.com/problemset/problem/',
};

function sanitizeSlugUrl(platform, slugOrUrl) {
  if (/^https?:\/\//i.test(slugOrUrl)) return slugOrUrl;
  const base = PLATFORM_PREFIX[platform] || PLATFORM_PREFIX.LEETCODE;
  const cleaned = String(slugOrUrl || '').replace(/^\/+/, '');
  if (platform === 'LEETCODE' && !cleaned.endsWith('/')) {
    return `${base}${cleaned}/`;
  }
  return `${base}${cleaned}`;
}

/**
 * Compact builder ensuring every curriculum entry carries full structured
 * complexity, 4-level progressive hints, approach notes, and metadata.
 */
export function buildCatalogEntries(rawEntries) {
  return rawEntries.map((row, idx) => {
    const [
      id,
      stepNumber,
      subtopic,
      orderIndex,
      title,
      topic,
      difficulty,
      platform,
      slugOrUrl,
      pattern,
      expectedTimeComplexity,
      expectedSpaceComplexity,
      estimatedMinutes,
      prerequisites,
      hints,
      recommendedApproach,
      interviewRelevance = 'Core Curriculum Pattern',
      isCoreMilestone = false,
    ] = row;

    const hintList = Array.isArray(hints) ? hints : [];
    const progressiveHints = {
      observation: hintList[0] || `Examine the input constraint and invariant for ${title}.`,
      pattern: hintList[1] || `Apply ${pattern} (${topic}).`,
      approach: hintList[2] || recommendedApproach || `Break ${title} into brute force then optimize repeated work.`,
      optimization:
        hintList[3] ||
        `Achieve ${expectedTimeComplexity} time and ${expectedSpaceComplexity} space using ${pattern}.`,
    };

    return {
      id,
      stepNumber,
      subtopic,
      lectureTitle: subtopic,
      orderIndex: orderIndex ?? idx + 1,
      title,
      topic,
      difficulty,
      platform,
      problemUrl: sanitizeSlugUrl(platform, slugOrUrl),
      pattern,
      prerequisites: prerequisites || [],
      expectedTimeComplexity,
      expectedSpaceComplexity,
      expectedComplexity: `${expectedTimeComplexity} · ${expectedSpaceComplexity}`,
      estimatedMinutes: estimatedMinutes || (difficulty === 'EASY' ? 15 : difficulty === 'HARD' ? 40 : 25),
      hints: progressiveHints,
      hint: progressiveHints.observation,
      recommendedApproach: recommendedApproach || progressiveHints.approach,
      interviewRelevance,
      revisionPriority: isCoreMilestone ? 'HIGH' : difficulty === 'HARD' ? 'HIGH' : 'MEDIUM',
      isCoreMilestone: Boolean(isCoreMilestone),
    };
  });
}

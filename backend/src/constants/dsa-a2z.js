import {
  DSA_STATUS_LIST,
  DSA_STATUS_META,
  DSA_SOLVED_STATUSES,
  DSA_INDEPENDENT_STATUSES,
  DEFAULT_REVISION_INTERVALS,
  REVISION_RATING_META,
  DSA_BEGINNER_FOUNDATIONS,
  A2Z_STEPS,
} from './dsa-a2z-guides.js';
import { A2Z_CATALOG_PART_1 } from './dsa-a2z-catalog-part1.js';
import { A2Z_CATALOG_PART_2 } from './dsa-a2z-catalog-part2.js';

export {
  DSA_STATUS_LIST,
  DSA_STATUS_META,
  DSA_SOLVED_STATUSES,
  DSA_INDEPENDENT_STATUSES,
  DEFAULT_REVISION_INTERVALS,
  REVISION_RATING_META,
  DSA_BEGINNER_FOUNDATIONS,
  A2Z_STEPS,
};

export const A2Z_CURATED_PROBLEMS = [
  ...A2Z_CATALOG_PART_1,
  ...A2Z_CATALOG_PART_2,
].sort((a, b) => (a.stepNumber - b.stepNumber) || (a.orderIndex - b.orderIndex));

export const A2Z_META_BY_ID = new Map(A2Z_CURATED_PROBLEMS.map((p) => [p.id, p]));
export const A2Z_STEP_BY_NUMBER = new Map(A2Z_STEPS.map((s) => [s.stepNumber, s]));

/**
 * Normalizes an external problem URL into a platform+slug identifier
 * so submission-URL or API sync matching never relies on fragile page scraping.
 */
export function extractProblemSlug(url, platform = null) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (host.includes('leetcode.com')) {
      const idx = parts.indexOf('problems');
      if (idx !== -1 && parts[idx + 1]) return `LEETCODE:${parts[idx + 1].toLowerCase()}`;
    }
    if (host.includes('geeksforgeeks.org')) {
      const idx = parts.indexOf('problems');
      if (idx !== -1 && parts[idx + 1]) return `GEEKSFORGEEKS:${parts[idx + 1].toLowerCase()}`;
    }
    if (host.includes('codeforces.com')) {
      const pIdx = parts.indexOf('problem');
      const cIdx = parts.indexOf('contest');
      if (pIdx !== -1 && parts[pIdx + 1] && parts[pIdx + 2]) {
        return `CODEFORCES:${parts[pIdx + 1].toUpperCase()}-${parts[pIdx + 2].toUpperCase()}`;
      }
      if (cIdx !== -1 && parts[cIdx + 1] && parts[cIdx + 3]) {
        return `CODEFORCES:${parts[cIdx + 1].toUpperCase()}-${parts[cIdx + 3].toUpperCase()}`;
      }
    }
    return platform ? `${String(platform).toUpperCase()}:${parsed.pathname.toLowerCase()}` : null;
  } catch {
    return null;
  }
}

export const A2Z_SLUG_TO_PROBLEM_ID = new Map(
  A2Z_CURATED_PROBLEMS.map((p) => [extractProblemSlug(p.problemUrl, p.platform), p.id]).filter(([k]) => Boolean(k)),
);

export const A2Z_URL_TO_PROBLEM_ID = new Map(
  A2Z_CURATED_PROBLEMS.map((p) => [p.problemUrl.toLowerCase(), p.id]),
);

import { z } from 'zod';
import { setTimeout as wait } from 'node:timers/promises';
import { AppError } from '@placepilot/backend/lib/errors';
import { cacheGet, cacheSet } from '@placepilot/backend/lib/redis';

const boards = [
  { token: 'stripe', companyName: 'Stripe' },
  { token: 'mongodb', companyName: 'MongoDB' },
  { token: 'gitlab', companyName: 'GitLab' },
  { token: 'cloudflare', companyName: 'Cloudflare' },
];
const postSchema = z.object({
  id: z.number().int(),
  internal_job_id: z.number().int(),
  title: z.string().trim().min(1),
  location: z.object({ name: z.string().trim() }),
  absolute_url: z.url({ protocol: /^https$/ }).max(2048),
  updated_at: z.iso.datetime({ offset: true }),
});
const earlyCareerTitle = /\b(?:intern(?:ship|s)?|apprentice(?:ship)?|new grad(?:uate)?|early career|university grad(?:uate)?|junior|entry.level)\b/i;
const refreshes = new Map();
const retryAt = new Map();

async function fetchBoard({ token, companyName }, cacheKey) {
  const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs`, {
    signal: AbortSignal.timeout(7000),
    redirect: 'error',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Job board returned HTTP ${response.status}`);
  const { jobs } = await response.json();
  if (!Array.isArray(jobs)) throw new Error('Invalid job board response');

  const posts = jobs.flatMap((raw) => {
    const parsed = postSchema.safeParse(raw);
    if (!parsed.success) return [];
    const job = parsed.data;
    return [{
      id: `${token}:${job.id}`,
      companyName,
      title: job.title.slice(0, 160),
      location: job.location.name.slice(0, 120),
      url: job.absolute_url,
      updatedAt: job.updated_at,
      isInternship: /\bintern(?:ship|s)?\b/i.test(job.title),
    }];
  });
  const board = { posts, checkedAt: new Date().toISOString() };
  await cacheSet(cacheKey, board, 900);
  return board;
}

async function loadBoard(board) {
  const { token } = board;
  const cacheKey = `job-board:greenhouse:${token}`;
  const snapshot = await cacheGet(cacheKey);
  const state = { name: board.companyName, snapshot, pending: false, failed: false };
  if (snapshot && Date.now() - Date.parse(snapshot.checkedAt) < 120000) return state;
  if (Date.now() < (retryAt.get(token) ?? 0)) return { ...state, failed: true };

  if (!refreshes.has(token)) {
    refreshes.set(token, fetchBoard(board, cacheKey).catch((error) => {
      retryAt.set(token, Date.now() + 30000);
      throw error;
    }).finally(() => refreshes.delete(token)));
  }

  state.pending = true;
  state.refresh = refreshes.get(token)
    .then((latest) => { state.snapshot = latest; })
    .catch(() => { state.failed = true; })
    .finally(() => { state.pending = false; });
  return state;
}

export async function searchLiveJobs({ search = '', location = '', earlyCareer = false } = {}, keepAlive) {
  const states = await Promise.all(boards.map(loadBoard));
  const refresh = Promise.all(states.map((state) => state.refresh));

  // Return available results promptly, even when one of the employer feeds is slow.
  if (!states.some((state) => state.snapshot)) {
    await Promise.race([refresh, wait(1200, undefined, { ref: false })]);
    if (!states.some((state) => state.snapshot)) {
      await Promise.any(states.map(async (state) => {
        await state.refresh;
        if (!state.snapshot) throw new Error('Job board unavailable');
      })).catch(() => {});
    }
  }
  if (states.some((state) => state.pending)) keepAlive?.(refresh);

  const available = states.flatMap((state) => state.snapshot ? [state.snapshot] : []);
  if (!available.length) {
    throw new AppError('Employer job boards are temporarily unavailable. Please try again.', 502, 'JOB_BOARDS_UNAVAILABLE');
  }

  const keywords = search.toLowerCase().split(/\s+/).filter(Boolean);
  const place = location.toLowerCase();
  const matching = available.flatMap(({ posts }) => posts).filter((job) => {
    const label = `${job.title} ${job.companyName}`.toLowerCase();
    return keywords.every((term) => label.includes(term)) &&
      job.location.toLowerCase().includes(place) &&
      (!earlyCareer || earlyCareerTitle.test(job.title));
  });
  matching.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  return {
    jobs: matching.slice(0, 30),
    total: matching.length,
    checkedAt: available.map(({ checkedAt }) => checkedAt).sort()[0],
    pendingSources: states.filter((state) => state.pending).map(({ name }) => name),
    unavailableSources: states.filter((state) => state.failed && !state.snapshot).map(({ name }) => name),
    staleSources: states.filter((state) => state.failed && state.snapshot).map(({ name }) => name),
  };
}

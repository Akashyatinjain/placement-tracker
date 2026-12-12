import { setTimeout as wait } from 'node:timers/promises';
import { prisma } from '@placepilot/backend/lib/prisma';
import { getProviderCapabilities } from '@placepilot/backend/config/env';
import { decryptSecret } from '@placepilot/backend/lib/encryption';
import { cacheGet, cacheSet, cacheDel } from '@placepilot/backend/lib/redis';
import { AppError } from '@placepilot/backend/lib/errors';
import { INTEGRATION_STATES } from '@placepilot/backend/constants';
import {
  resolveGitHubAccessToken,
  revokeGitHubAuthorization,
} from '@placepilot/backend/server/integrations/oauth';

const integrationResultFields = {
  id: true, provider: true, status: true, externalUsername: true, profileUrl: true,
  lastSyncedAt: true, lastError: true, cachedSnapshot: true, privateAccessOptIn: true,
};

export const INTEGRATION_REGISTRY = [
  {
    provider: 'github',
    name: 'GitHub',
    category: 'Developer Profile',
    description: 'Sync public repositories, language breakdown, stars/forks, and README summaries.',
    oauthSupported: true,
    manualSupported: true,
    minimalScopes: ['read:user'],
  },
  {
    provider: 'linkedin',
    name: 'LinkedIn',
    category: 'Professional Identity',
    description: 'Save a public LinkedIn profile URL. LinkedIn profile data is not synchronized.',
    oauthSupported: false,
    manualSupported: true,
    minimalScopes: [],
  },
  {
    provider: 'leetcode',
    name: 'LeetCode',
    category: 'Developer Profile',
    description: 'Save your public profile link. LeetCode does not provide an authorized public stats API.',
    oauthSupported: false,
    manualSupported: true,
    minimalScopes: [],
  },
  {
    provider: 'codeforces',
    name: 'Codeforces',
    category: 'Developer Profile',
    description: 'Sync your public profile, rating, and recent problem-solving stats using the official API.',
    oauthSupported: false,
    manualSupported: true,
    minimalScopes: [],
  },
  {
    provider: 'google_calendar',
    name: 'Google Calendar',
    category: 'Calendar & Reminders',
    description: 'Export your interviews and application deadlines as an ICS file to import into Google Calendar.',
    oauthSupported: false,
    manualSupported: true,
    minimalScopes: [],
  },
  {
    provider: 'microsoft_calendar',
    name: 'Microsoft Outlook Calendar',
    category: 'Calendar & Reminders',
    description: 'Export your interviews and application deadlines as an ICS file to import into Outlook Calendar.',
    oauthSupported: false,
    manualSupported: true,
    minimalScopes: [],
  },
  {
    provider: 'gmail',
    name: 'Gmail Import',
    category: 'Email Intelligence',
    description: 'Import interview and assessment details by pasting email content into the private email parser.',
    oauthSupported: false,
    manualSupported: true,
    minimalScopes: [],
  },
  {
    provider: 'outlook',
    name: 'Microsoft Outlook Mail',
    category: 'Email Intelligence',
    description: 'Import interview and assessment details by pasting email content into the private email parser.',
    oauthSupported: false,
    manualSupported: true,
    minimalScopes: [],
  },
];

function isProviderEnvConfigured(provider) {
  const caps = getProviderCapabilities();
  return (provider === 'github' && caps.githubIntegrationOAuth) || provider === 'codeforces';
}

export async function listUserIntegrations(userId) {
  const records = await prisma.connectedIntegration.findMany({
    where: { userId },
    include: {
      syncLogs: { orderBy: { createdAt: 'desc' }, take: 3 },
    },
  });
  const byProvider = new Map(records.map((r) => [r.provider, r]));

  return INTEGRATION_REGISTRY.map((meta) => {
    const rec = byProvider.get(meta.provider);
    const configured = isProviderEnvConfigured(meta.provider);
    let status = INTEGRATION_STATES.DISCONNECTED;
    if (rec) {
      status = rec.status;
    } else if (!configured) {
      status = INTEGRATION_STATES.NOT_CONFIGURED;
    }

    return {
      ...meta,
      configured,
      status,
      externalUsername: rec?.externalUsername || null,
      profileUrl: rec?.profileUrl || null,
      privateAccessOptIn: rec?.privateAccessOptIn || false,
      lastSyncedAt: rec?.provider === 'linkedin' && rec.status === INTEGRATION_STATES.MANUAL_PROFILE
        ? null
        : rec?.lastSyncedAt || null,
      lastError: rec?.lastError || null,
      cachedSnapshot: rec?.cachedSnapshot || null,
      recentLogs: rec?.syncLogs || [],
    };
  });
}

export async function fetchGitHubPublicProfile(username, accessToken = null) {
  const cleanUsername = String(username || '').trim().replace(/^@/, '');
  if (!cleanUsername || !/^[a-zA-Z0-9-]{1,39}$/.test(cleanUsername)) {
    throw new AppError('Valid GitHub username is required', 400, 'INVALID_GITHUB_USERNAME');
  }

  const cacheKey = `gh:public:${cleanUsername}`;
  const cached = accessToken ? null : await cacheGet(cacheKey);
  if (cached) return { ...cached, fromCache: true };

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'PlacePilot-AI/1.0',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };

  const [userRes, reposRes] = await Promise.all([
    fetch(`https://api.github.com/users/${encodeURIComponent(cleanUsername)}`, { headers, signal: AbortSignal.timeout(8000) }),
    fetch(`https://api.github.com/users/${encodeURIComponent(cleanUsername)}/repos?sort=updated&per_page=30`, { headers, signal: AbortSignal.timeout(8000) }),
  ]);

  if ([userRes.status, reposRes.status].includes(401)) {
    throw new AppError('GitHub authorization has expired or was revoked. Reconnect GitHub to continue syncing.', 401, 'GITHUB_AUTH_EXPIRED');
  }
  if (userRes.status === 404) {
    throw new AppError(`GitHub user "${cleanUsername}" was not found`, 404, 'GITHUB_USER_NOT_FOUND');
  }
  if ([userRes.status, reposRes.status].some((status) => status === 403 || status === 429)) {
    throw new AppError('GitHub API rate limit exceeded. Try again shortly or connect OAuth.', 429, 'GITHUB_RATE_LIMITED');
  }
  if (!userRes.ok) {
    throw new AppError(`GitHub API error (${userRes.status})`, 502, 'GITHUB_PROVIDER_ERROR');
  }
  if (!reposRes.ok) {
    throw new AppError(`Could not synchronize GitHub repositories (${reposRes.status})`, 502, 'GITHUB_PROVIDER_ERROR');
  }

  const userJson = await userRes.json();
  const reposJson = await reposRes.json();
  if (!Array.isArray(reposJson)) {
    throw new AppError('GitHub returned an invalid repository listing', 502, 'GITHUB_PROVIDER_ERROR');
  }

  const languageCounts = {};
  let totalStars = 0;
  let totalForks = 0;
  const repositories = reposJson.map((repo) => {
    totalStars += repo.stargazers_count || 0;
    totalForks += repo.forks_count || 0;
    if (repo.language) {
      languageCounts[repo.language] = (languageCounts[repo.language] || 0) + 1;
    }
    return {
      id: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      description: repo.description || '',
      htmlUrl: repo.html_url,
      language: repo.language || 'Unknown',
      stars: repo.stargazers_count || 0,
      forks: repo.forks_count || 0,
      openIssues: repo.open_issues_count || 0,
      updatedAt: repo.pushed_at || repo.updated_at,
      topics: repo.topics || [],
      isFork: Boolean(repo.fork),
    };
  });

  const snapshot = {
    username: userJson.login,
    name: userJson.name || userJson.login,
    avatarUrl: userJson.avatar_url,
    bio: userJson.bio || '',
    profileUrl: userJson.html_url,
    publicRepos: userJson.public_repos || repositories.length,
    followers: userJson.followers || 0,
    following: userJson.following || 0,
    totalStars,
    totalForks,
    languageDistribution: Object.entries(languageCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([language, count]) => ({ language, count })),
    repositories,
    syncedAt: new Date().toISOString(),
  };

  await cacheSet(cacheKey, snapshot, 600);
  return snapshot;
}

export async function fetchGitHubRepoReadme(fullName, accessToken = null) {
  if (!fullName || !/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(fullName)) {
    throw new AppError('Invalid repository name format (expected owner/repo)', 400, 'INVALID_REPO');
  }
  const headers = {
    Accept: 'application/vnd.github.raw+json',
    'User-Agent': 'PlacePilot-AI/1.0',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
  const res = await fetch(`https://api.github.com/repos/${fullName}/readme`, { headers, signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return { content: 'No README found in this repository.' };
  if (!res.ok) {
    throw new AppError('Unable to retrieve repository README from GitHub', 502, 'GITHUB_PROVIDER_ERROR');
  }
  const text = await res.text();
  return { content: text.slice(0, 20000) };
}

export async function connectOrSyncIntegration(userId, provider, payload = {}) {
  if (!INTEGRATION_REGISTRY.some((item) => item.provider === provider)) {
    throw new AppError('This integration provider is not available.', 404, 'PROVIDER_NOT_FOUND');
  }
  if (!['github', 'linkedin', 'leetcode', 'codeforces'].includes(provider)) {
    throw new AppError('This provider does not currently support a direct connection.', 501, 'PROVIDER_UNSUPPORTED');
  }

  if (provider === 'github') {
    const username = payload.username?.trim();
    if (!username) {
      throw new AppError('GitHub username is required to sync public developer profile', 400, 'VALIDATION_ERROR');
    }

    const existing = await prisma.connectedIntegration.findUnique({
      where: { userId_provider: { userId, provider: 'github' } },
      select: {
        id: true,
        encryptedAccessToken: true,
        encryptedRefreshToken: true,
        tokenExpiresAt: true,
      },
    });
    const token = await resolveGitHubAccessToken(userId, existing);

    await prisma.connectedIntegration.upsert({
      where: { userId_provider: { userId, provider: 'github' } },
      update: { status: INTEGRATION_STATES.SYNCING, lastError: null },
      create: {
        userId,
        provider: 'github',
        status: INTEGRATION_STATES.SYNCING,
        externalUsername: username,
      },
    });

    try {
      const snapshot = await fetchGitHubPublicProfile(username, token);
      const updated = await prisma.connectedIntegration.update({
        where: { userId_provider: { userId, provider: 'github' } },
        select: integrationResultFields,
        data: {
          status: token ? INTEGRATION_STATES.CONNECTED : INTEGRATION_STATES.MANUAL_PROFILE,
          externalUsername: snapshot.username,
          profileUrl: snapshot.profileUrl,
          privateAccessOptIn: false,
          cachedSnapshot: snapshot,
          lastSyncedAt: new Date(),
          lastError: null,
        },
      });
      await prisma.integrationSyncLog.create({
        data: {
          userId,
          integrationId: updated.id,
          status: 'SUCCESS',
          message: `Synced ${snapshot.repositories.length} public repositories for @${snapshot.username}`,
          itemsSynced: snapshot.repositories.length,
        },
      });
      return updated;
    } catch (err) {
      const failed = await prisma.connectedIntegration.update({
        where: { userId_provider: { userId, provider: 'github' } },
        data: {
          status: err.code === 'GITHUB_AUTH_EXPIRED' ? INTEGRATION_STATES.AUTH_EXPIRED : INTEGRATION_STATES.SYNC_FAILED,
          lastError: err.message,
        },
      });
      await prisma.integrationSyncLog.create({
        data: {
          userId,
          integrationId: failed.id,
          status: err.statusCode === 429 ? 'RATE_LIMITED' : 'FAILED',
          message: err.message,
        },
      });
      throw err;
    }
  }

  if (provider === 'linkedin') {
    const profileUrl = payload.profileUrl?.trim();
    const externalUsername = payload.username?.trim() || null;
    if (!profileUrl || !/^https:\/\/(www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+\/?(?:[?#][^\s]*)?$/.test(profileUrl)) {
      throw new AppError('Provide a valid https://linkedin.com/in/<username> profile URL', 400, 'INVALID_LINKEDIN_URL');
    }
    const existing = await prisma.connectedIntegration.findUnique({
      where: { userId_provider: { userId, provider: 'linkedin' } },
    });
    const status = existing?.encryptedAccessToken ? INTEGRATION_STATES.CONNECTED : INTEGRATION_STATES.MANUAL_PROFILE;
    return prisma.connectedIntegration.upsert({
      where: { userId_provider: { userId, provider: 'linkedin' } },
      select: integrationResultFields,
      update: {
        profileUrl,
        externalUsername,
        status,
        lastSyncedAt: null,
        lastError: null,
      },
      create: {
        userId,
        provider: 'linkedin',
        profileUrl,
        externalUsername,
        status,
        lastSyncedAt: null,
      },
    });
  }

  if (provider === 'leetcode') {
    const profileUrl = payload.profileUrl?.trim();
    const match = profileUrl?.match(/^https:\/\/(?:www\.)?leetcode\.com\/u\/([a-zA-Z0-9_-]{1,30})\/?(?:[?#][^\s]*)?$/);
    if (!match) {
      throw new AppError('Provide a valid https://leetcode.com/u/<username> profile URL', 400, 'INVALID_LEETCODE_URL');
    }
    const externalUsername = match[1];
    const canonicalProfileUrl = `https://leetcode.com/u/${encodeURIComponent(externalUsername)}/`;
    return prisma.connectedIntegration.upsert({
      where: { userId_provider: { userId, provider: 'leetcode' } },
      select: integrationResultFields,
      update: {
        profileUrl: canonicalProfileUrl,
        externalUsername,
        status: INTEGRATION_STATES.MANUAL_PROFILE,
        lastSyncedAt: null,
        lastError: null,
        cachedSnapshot: null,
      },
      create: {
        userId,
        provider: 'leetcode',
        profileUrl: canonicalProfileUrl,
        externalUsername,
        status: INTEGRATION_STATES.MANUAL_PROFILE,
        lastSyncedAt: null,
      },
    });
  }

  if (provider === 'codeforces') {
    const username = payload.username?.trim();
    if (!username || !/^[a-zA-Z0-9._-]{2,40}$/.test(username)) {
      throw new AppError('Valid Codeforces handle is required to sync the public profile', 400, 'INVALID_HANDLE');
    }

    await prisma.connectedIntegration.upsert({
      where: { userId_provider: { userId, provider: 'codeforces' } },
      update: { status: INTEGRATION_STATES.SYNCING, externalUsername: username, lastError: null },
      create: {
        userId,
        provider: 'codeforces',
        status: INTEGRATION_STATES.SYNCING,
        externalUsername: username,
      },
    });

    try {
      const snapshot = await syncCodeforcesProfile(username);
      const updated = await prisma.connectedIntegration.update({
        where: { userId_provider: { userId, provider: 'codeforces' } },
        select: integrationResultFields,
        data: {
          status: INTEGRATION_STATES.CONNECTED,
          externalUsername: snapshot.username,
          profileUrl: snapshot.profileUrl,
          privateAccessOptIn: false,
          cachedSnapshot: snapshot,
          lastSyncedAt: new Date(),
          lastError: null,
        },
      });
      await prisma.integrationSyncLog.create({
        data: {
          userId,
          integrationId: updated.id,
          status: 'SUCCESS',
          message: `Synced public Codeforces stats for ${snapshot.username}`,
          itemsSynced: snapshot.totalSolved,
        },
      });
      return updated;
    } catch (err) {
      const failed = await prisma.connectedIntegration.update({
        where: { userId_provider: { userId, provider: 'codeforces' } },
        data: {
          status: INTEGRATION_STATES.SYNC_FAILED,
          lastError: err.message,
        },
      });
      await prisma.integrationSyncLog.create({
        data: {
          userId,
          integrationId: failed.id,
          status: err.statusCode === 429 ? 'RATE_LIMITED' : 'FAILED',
          message: err.message,
        },
      });
      throw err;
    }
  }

  throw new AppError('This provider does not currently support a direct connection.', 501, 'PROVIDER_UNSUPPORTED');
}

export async function refreshGitHubSnapshot(userId, integrationId, version) {
  const where = { id: integrationId, userId, provider: 'github' };
  const integration = await prisma.connectedIntegration.findFirst({
    where: { ...where, updatedAt: new Date(version) },
    select: {
      id: true,
      externalUsername: true,
      encryptedAccessToken: true,
      encryptedRefreshToken: true,
      tokenExpiresAt: true,
      status: true,
    },
  });
  if (!integration?.externalUsername || integration.status === INTEGRATION_STATES.DISCONNECTED) return { skipped: true };

  const token = await resolveGitHubAccessToken(userId, integration);
  const current = await prisma.connectedIntegration.findFirst({
    where,
    select: { externalUsername: true, status: true, updatedAt: true },
  });
  if (!current || current.status === INTEGRATION_STATES.DISCONNECTED ||
      current.externalUsername !== integration.externalUsername) {
    return { skipped: true };
  }
  const snapshot = await fetchGitHubPublicProfile(current.externalUsername, token);
  const { count } = await prisma.connectedIntegration.updateMany({
    where: { ...where, updatedAt: current.updatedAt },
    data: {
      status: token ? INTEGRATION_STATES.CONNECTED : INTEGRATION_STATES.MANUAL_PROFILE,
      cachedSnapshot: snapshot,
      lastSyncedAt: new Date(),
      lastError: null,
    },
  });
  return { skipped: count === 0 };
}

export async function disconnectIntegration(userId, provider) {
  if (!INTEGRATION_REGISTRY.some((item) => item.provider === provider)) {
    throw new AppError('This integration provider is not available.', 404, 'PROVIDER_NOT_FOUND');
  }
  const existing = await prisma.connectedIntegration.findUnique({
    where: { userId_provider: { userId, provider } },
  });
  if (!existing) return { disconnected: true };

  let providerRevoked = true;
  if (provider === 'github' && existing.encryptedAccessToken) {
    try {
      providerRevoked = await revokeGitHubAuthorization(decryptSecret(existing.encryptedAccessToken)) === true;
    } catch (error) {
      providerRevoked = false;
      console.warn('[integrations] GitHub token revocation could not be confirmed:', error.message);
    }
  }

  if (existing.externalUsername && provider === 'github') {
    await cacheDel(`gh:public:${existing.externalUsername}`);
  } else if (existing.externalUsername && provider === 'codeforces') {
    await cacheDel(`cf:public:${existing.externalUsername.toLowerCase()}`);
  }

  await prisma.$transaction([
    prisma.connectedIntegration.update({
      where: { id: existing.id },
      data: {
        status: INTEGRATION_STATES.DISCONNECTED,
        externalUserId: null,
        externalUsername: null,
        profileUrl: null,
        scopes: [],
        encryptedAccessToken: null,
        encryptedRefreshToken: null,
        tokenExpiresAt: null,
        privateAccessOptIn: false,
        cachedSnapshot: null,
        lastSyncedAt: null,
        lastError: null,
      },
    }),
    prisma.securityEvent.create({
      data: {
        userId,
        eventType: 'INTEGRATION_DISCONNECTED',
        severity: 'INFO',
        metadata: { provider, providerRevoked },
      },
    }),
  ]);
  return { disconnected: true, provider, providerRevoked };
}

/**
 * Syncs Codeforces coding profile using the official Codeforces public API.
 * Never fabricates statistics on error or unsupported platforms.
 */
export async function syncCodeforcesProfile(username) {
  const cleanHandle = String(username || '').trim();
  if (!cleanHandle || !/^[a-zA-Z0-9._-]{2,40}$/.test(cleanHandle)) {
    throw new AppError('Valid Codeforces handle is required', 400, 'INVALID_HANDLE');
  }

  const queryHandle = encodeURIComponent(cleanHandle);
  const cacheKey = `cf:public:${cleanHandle.toLowerCase()}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return cached;

  const infoRes = await fetch(`https://codeforces.com/api/user.info?handles=${queryHandle}`, {
    signal: AbortSignal.timeout(7000),
  });

  if (!infoRes.ok) {
    throw new AppError('Codeforces API is temporarily unreachable', 502, 'CODEFORCES_API_ERROR');
  }
  const infoJson = await infoRes.json();
  if (infoJson.status !== 'OK' || !infoJson.result?.[0]) {
    if (/limit/i.test(infoJson.comment || '')) {
      throw new AppError('Codeforces API rate limit reached. Try again shortly.', 429, 'CODEFORCES_RATE_LIMITED');
    }
    throw new AppError(infoJson.comment || `Codeforces user "${cleanHandle}" not found`, 404, 'CODEFORCES_NOT_FOUND');
  }

  // The public Codeforces API allows one request per two seconds.
  await wait(2100);
  const statusRes = await fetch(`https://codeforces.com/api/user.status?handle=${queryHandle}&from=1&count=500`, {
    signal: AbortSignal.timeout(7000),
  });
  if (!statusRes.ok) throw new AppError('Codeforces submissions are temporarily unavailable', 502, 'CODEFORCES_API_ERROR');
  const submissions = await statusRes.json();
  if (submissions.status !== 'OK' || !Array.isArray(submissions.result)) {
    throw new AppError('Codeforces submissions could not be synchronized. Try again shortly.', 502, 'CODEFORCES_API_ERROR');
  }

  const cfUser = infoJson.result[0];
  const solvedKeys = new Set();
  let easy = 0;
  let medium = 0;
  let hard = 0;

  for (const { verdict, problem } of submissions.result) {
    if (verdict !== 'OK' || !problem) continue;
    const key = JSON.stringify([problem.contestId ?? problem.problemsetName, problem.index, problem.name]);
    if (solvedKeys.has(key)) continue;
    solvedKeys.add(key);
    if (typeof problem.rating !== 'number') continue;
    if (problem.rating <= 1100) easy += 1;
    else if (problem.rating <= 1600) medium += 1;
    else hard += 1;
  }

  const snapshot = {
    username: cfUser.handle,
    profileUrl: `https://codeforces.com/profile/${encodeURIComponent(cfUser.handle)}`,
    contestRating: cfUser.rating || cfUser.maxRating || null,
    totalSolved: solvedKeys.size,
    easySolved: easy,
    mediumSolved: medium,
    hardSolved: hard,
    dataOrigin: 'SYNCED',
  };
  await cacheSet(cacheKey, snapshot, 120);
  return snapshot;
}

/**
 * Matches a canonical external problem URL against the curated curriculum catalog
 * so verified problem links reconcile cleanly without scraping private pages.
 */
export async function matchExternalSubmissionToCatalog(problemUrl, platform = null) {
  const { extractProblemSlug, A2Z_SLUG_TO_PROBLEM_ID, A2Z_META_BY_ID } = await import(
    '@placepilot/backend/constants/dsa-a2z'
  );
  const slugKey = extractProblemSlug(problemUrl, platform);
  if (!slugKey) return null;
  const matchedId = A2Z_SLUG_TO_PROBLEM_ID.get(slugKey);
  if (!matchedId) return null;
  const meta = A2Z_META_BY_ID.get(matchedId);
  return meta ? { problemId: matchedId, title: meta.title, stepNumber: meta.stepNumber } : null;
}

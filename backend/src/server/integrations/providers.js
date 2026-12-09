import { setTimeout as wait } from 'node:timers/promises';
import { prisma } from '@placepilot/backend/lib/prisma';
import { getProviderCapabilities } from '@placepilot/backend/config/env';
import { encryptSecret, decryptSecret } from '@placepilot/backend/lib/encryption';
import { cacheGet, cacheSet, cacheDel } from '@placepilot/backend/lib/redis';
import { AppError } from '@placepilot/backend/lib/errors';
import { INTEGRATION_STATES } from '@placepilot/backend/constants';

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
    minimalScopes: ['read:user', 'user:email'],
  },
  {
    provider: 'linkedin',
    name: 'LinkedIn',
    category: 'Professional Identity',
    description: 'OpenID Connect identity linking and profile URL integration.',
    oauthSupported: true,
    manualSupported: true,
    minimalScopes: ['openid', 'profile', 'email'],
  },
  {
    provider: 'google_calendar',
    name: 'Google Calendar',
    category: 'Calendar & Reminders',
    description: 'Sync interviews and application deadlines to Google Calendar (ICS fallback always available).',
    oauthSupported: true,
    manualSupported: true,
    minimalScopes: ['https://www.googleapis.com/auth/calendar.events'],
  },
  {
    provider: 'microsoft_calendar',
    name: 'Microsoft Outlook Calendar',
    category: 'Calendar & Reminders',
    description: 'Sync placement interviews and assessments with Microsoft Outlook Calendar.',
    oauthSupported: true,
    manualSupported: true,
    minimalScopes: ['Calendars.ReadWrite'],
  },
  {
    provider: 'gmail',
    name: 'Gmail Import',
    category: 'Email Intelligence',
    description: 'Optional read-only detection of interview/OA invitations (manual paste always supported).',
    oauthSupported: true,
    manualSupported: true,
    minimalScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
  },
  {
    provider: 'outlook',
    name: 'Microsoft Outlook Mail',
    category: 'Email Intelligence',
    description: 'Optional read-only mail scan for placement status updates.',
    oauthSupported: true,
    manualSupported: true,
    minimalScopes: ['Mail.Read'],
  },
];

function isProviderEnvConfigured(provider) {
  const caps = getProviderCapabilities();
  switch (provider) {
    case 'github':
      return caps.githubOAuth;
    case 'linkedin':
      return caps.linkedinOAuth;
    case 'google_calendar':
      return caps.googleOAuth;
    case 'gmail':
      return caps.googleOAuth && caps.emailSyncEnabled;
    case 'microsoft_calendar':
      return caps.microsoftOAuth;
    case 'outlook':
      return caps.microsoftOAuth && caps.emailSyncEnabled;
    default:
      return false;
  }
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
      lastSyncedAt: rec?.lastSyncedAt || null,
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
  const cached = await cacheGet(cacheKey);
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
  const res = await fetch(`https://api.github.com/repos/${fullName}/readme`, { headers });
  if (res.status === 404) return { content: 'No README found in this repository.' };
  if (!res.ok) {
    throw new AppError('Unable to retrieve repository README from GitHub', 502, 'GITHUB_PROVIDER_ERROR');
  }
  const text = await res.text();
  return { content: text.slice(0, 20000) };
}

export async function connectOrSyncIntegration(userId, provider, payload = {}) {
  if (provider === 'github') {
    const username = payload.username?.trim();
    if (!username) {
      throw new AppError('GitHub username is required to sync public developer profile', 400, 'VALIDATION_ERROR');
    }

    const existing = await prisma.connectedIntegration.findUnique({
      where: { userId_provider: { userId, provider: 'github' } },
    });
    const token = existing?.encryptedAccessToken ? decryptSecret(existing.encryptedAccessToken) : null;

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
          privateAccessOptIn: Boolean(payload.privateAccessOptIn && token),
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
        lastSyncedAt: new Date(),
        lastError: null,
      },
      create: {
        userId,
        provider: 'linkedin',
        profileUrl,
        externalUsername,
        status,
        lastSyncedAt: new Date(),
      },
    });
  }

  // Other OAuth providers cannot be faked if credentials are absent
  if (!isProviderEnvConfigured(provider)) {
    throw new AppError(
      `Provider "${provider}" requires OAuth credentials in environment configuration before connecting.`,
      400,
      'PROVIDER_NOT_CONFIGURED'
    );
  }

  const existing = await prisma.connectedIntegration.findUnique({
    where: { userId_provider: { userId, provider } },
    select: { encryptedAccessToken: true, tokenExpiresAt: true },
  });
  if (!payload.accessToken && (!existing?.encryptedAccessToken || (existing.tokenExpiresAt && existing.tokenExpiresAt <= new Date()))) {
    throw new AppError('This integration requires a valid provider access token', 400, 'OAUTH_REQUIRED');
  }
  const encryptedAccessToken = payload.accessToken ? encryptSecret(payload.accessToken) : undefined;
  return prisma.connectedIntegration.upsert({
    where: { userId_provider: { userId, provider } },
    select: integrationResultFields,
    update: {
      status: INTEGRATION_STATES.CONNECTED,
      ...(encryptedAccessToken ? { encryptedAccessToken } : {}),
      lastSyncedAt: new Date(),
      lastError: null,
    },
    create: {
      userId,
      provider,
      status: INTEGRATION_STATES.CONNECTED,
      ...(encryptedAccessToken ? { encryptedAccessToken } : {}),
      lastSyncedAt: new Date(),
    },
  });
}

export async function disconnectIntegration(userId, provider) {
  const existing = await prisma.connectedIntegration.findUnique({
    where: { userId_provider: { userId, provider } },
  });
  if (!existing) return { disconnected: true };

  if (existing.externalUsername && provider === 'github') {
    await cacheDel(`gh:public:${existing.externalUsername}`);
  }

  await prisma.connectedIntegration.update({
    where: { id: existing.id },
    data: {
      status: INTEGRATION_STATES.DISCONNECTED,
      encryptedAccessToken: null,
      encryptedRefreshToken: null,
      tokenExpiresAt: null,
      privateAccessOptIn: false,
    },
  });
  return { disconnected: true, provider };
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

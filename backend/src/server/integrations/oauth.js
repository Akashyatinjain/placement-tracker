import crypto from 'node:crypto';
import { getEnv, getProviderCapabilities } from '@placepilot/backend/config/env';
import { prisma } from '@placepilot/backend/lib/prisma';
import { AppError } from '@placepilot/backend/lib/errors';
import { decryptSecret, encryptSecret } from '@placepilot/backend/lib/encryption';
import { INTEGRATION_STATES } from '@placepilot/backend/constants';

export const GITHUB_OAUTH_COOKIE = 'placepilot.github_oauth';
const GITHUB_OAUTH_COOKIE_PATH = '/api/v1/integrations/github';
const OAUTH_STATE_TTL_SECONDS = 600;
const GITHUB_SCOPES = ['read:user'];

function getCallbackUrl() {
  const { BETTER_AUTH_URL } = getEnv();
  return new URL('/api/v1/integrations/github/callback', BETTER_AUTH_URL).toString();
}

function signState(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getEnv().BETTER_AUTH_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyStateCookie(cookieValue, userId, state) {
  if (!cookieValue || typeof state !== 'string' || state.length === 0 || state.length > 256) {
    throw new AppError('GitHub authorization could not be verified. Please try again.', 400, 'GITHUB_OAUTH_STATE_INVALID');
  }

  const [encoded, suppliedSignature, extra] = cookieValue.split('.');
  if (!encoded || !suppliedSignature || extra) {
    throw new AppError('GitHub authorization could not be verified. Please try again.', 400, 'GITHUB_OAUTH_STATE_INVALID');
  }

  const expectedSignature = crypto
    .createHmac('sha256', getEnv().BETTER_AUTH_SECRET)
    .update(encoded)
    .digest();
  let actualSignature;
  try {
    actualSignature = Buffer.from(suppliedSignature, 'base64url');
  } catch {
    throw new AppError('GitHub authorization could not be verified. Please try again.', 400, 'GITHUB_OAUTH_STATE_INVALID');
  }
  if (actualSignature.toString('base64url') !== suppliedSignature ||
      actualSignature.length !== expectedSignature.length ||
      !crypto.timingSafeEqual(actualSignature, expectedSignature)) {
    throw new AppError('GitHub authorization could not be verified. Please try again.', 400, 'GITHUB_OAUTH_STATE_INVALID');
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new AppError('GitHub authorization could not be verified. Please try again.', 400, 'GITHUB_OAUTH_STATE_INVALID');
  }

  const ageSeconds = Math.floor(Date.now() / 1000) - payload.issuedAt;
  const expectedState = Buffer.from(typeof payload.state === 'string' ? payload.state : '');
  const actualState = Buffer.from(state);
  const stateMatches = expectedState.length === actualState.length &&
    crypto.timingSafeEqual(expectedState, actualState);
  if (payload.userId !== userId || !stateMatches ||
      !Number.isInteger(payload.issuedAt) || ageSeconds < 0 || ageSeconds > OAUTH_STATE_TTL_SECONDS ||
      typeof payload.codeVerifier !== 'string') {
    throw new AppError('GitHub authorization expired or did not match this account. Please try again.', 400, 'GITHUB_OAUTH_STATE_INVALID');
  }

  return payload;
}

function cookieAttributes(maxAge, secure) {
  return [
    `${GITHUB_OAUTH_COOKIE}=`,
    `Path=${GITHUB_OAUTH_COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

export function getGitHubOAuthCookie(request) {
  const cookies = request.headers.get('cookie') || '';
  const cookie = cookies.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${GITHUB_OAUTH_COOKIE}=`));
  return cookie ? cookie.slice(GITHUB_OAUTH_COOKIE.length + 1) : null;
}

export function clearGitHubOAuthCookie() {
  const { BETTER_AUTH_URL } = getEnv();
  return cookieAttributes(0, new URL(BETTER_AUTH_URL).protocol === 'https:');
}

export function createGitHubOAuthCookieHeader(userId, state, codeVerifier) {
  const { BETTER_AUTH_URL } = getEnv();
  const value = signState({ userId, state, codeVerifier, issuedAt: Math.floor(Date.now() / 1000) });
  return [
    `${GITHUB_OAUTH_COOKIE}=${value}`,
    `Path=${GITHUB_OAUTH_COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${OAUTH_STATE_TTL_SECONDS}`,
    ...(new URL(BETTER_AUTH_URL).protocol === 'https:' ? ['Secure'] : []),
  ].join('; ');
}

export function verifyGitHubOAuthCallback({ cookieValue, userId, state }) {
  return verifyStateCookie(cookieValue, userId, state);
}

export function createGitHubAuthorization(userId) {
  if (!getProviderCapabilities().githubIntegrationOAuth) {
    throw new AppError(
      'GitHub OAuth is not configured on this server. You can still sync a public profile manually.',
      503,
      'PROVIDER_NOT_CONFIGURED',
    );
  }

  const env = getEnv();
  if (env.NODE_ENV === 'production' && !env.DATA_ENCRYPTION_KEY) {
    throw new AppError('Integration credential encryption is not configured on this server.', 503, 'PROVIDER_NOT_CONFIGURED');
  }

  const state = crypto.randomBytes(32).toString('base64url');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const authorizeUrl = new URL('https://github.com/login/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', env.GITHUB_INTEGRATION_CLIENT_ID);
  authorizeUrl.searchParams.set('redirect_uri', getCallbackUrl());
  authorizeUrl.searchParams.set('scope', GITHUB_SCOPES.join(' '));
  authorizeUrl.searchParams.set('state', state);
  authorizeUrl.searchParams.set('code_challenge', codeChallenge);
  authorizeUrl.searchParams.set('code_challenge_method', 'S256');

  return {
    authorizationUrl: authorizeUrl.toString(),
    cookie: createGitHubOAuthCookieHeader(userId, state, codeVerifier),
  };
}

async function exchangeGitHubCode({ code, codeVerifier }) {
  const env = getEnv();
  let response;
  try {
    response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'PlacePilot-AI/1.0',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_INTEGRATION_CLIENT_ID,
        client_secret: env.GITHUB_INTEGRATION_CLIENT_SECRET,
        code,
        redirect_uri: getCallbackUrl(),
        code_verifier: codeVerifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AppError('GitHub is temporarily unavailable. Please try connecting again.', 502, 'GITHUB_OAUTH_PROVIDER_ERROR');
  }

  if (!response.ok) {
    throw new AppError('GitHub could not complete authorization. Please try again.', 502, 'GITHUB_OAUTH_PROVIDER_ERROR');
  }
  const result = await response.json();
  if (result.error || typeof result.access_token !== 'string' || !result.access_token) {
    throw new AppError('GitHub authorization was not completed. Please reconnect and try again.', 502, 'GITHUB_OAUTH_PROVIDER_ERROR');
  }
  return result;
}

async function fetchGitHubIdentity(accessToken) {
  let response;
  try {
    response = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': 'PlacePilot-AI/1.0',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new AppError('GitHub is temporarily unavailable. Please try connecting again.', 502, 'GITHUB_OAUTH_PROVIDER_ERROR');
  }
  if (!response.ok) {
    throw new AppError('GitHub account details could not be loaded. Please reconnect and try again.', 502, 'GITHUB_OAUTH_PROVIDER_ERROR');
  }
  const user = await response.json();
  if (!Number.isSafeInteger(user.id) || typeof user.login !== 'string' ||
      !/^[a-zA-Z0-9-]{1,39}$/.test(user.login)) {
    throw new AppError('GitHub returned an invalid account response. Please try again.', 502, 'GITHUB_OAUTH_PROVIDER_ERROR');
  }
  return user;
}

export async function completeGitHubAuthorization({ userId, state, code, cookieValue }) {
  const statePayload = verifyStateCookie(cookieValue, userId, state);
  if (!code || code.length > 2048) {
    throw new AppError('GitHub did not return a valid authorization code. Please reconnect.', 400, 'GITHUB_OAUTH_CODE_INVALID');
  }

  const tokenResult = await exchangeGitHubCode({ code, codeVerifier: statePayload.codeVerifier });
  const identity = await fetchGitHubIdentity(tokenResult.access_token);
  const scopes = typeof tokenResult.scope === 'string'
    ? tokenResult.scope.split(/[,\s]+/).filter(Boolean)
    : GITHUB_SCOPES;
  const expiresAt = Number.isFinite(tokenResult.expires_in) && tokenResult.expires_in > 0
    ? new Date(Date.now() + tokenResult.expires_in * 1000)
    : null;
  const username = identity.login;

  return prisma.$transaction(async (transaction) => {
    const integration = await transaction.connectedIntegration.upsert({
      where: { userId_provider: { userId, provider: 'github' } },
      update: {
        status: INTEGRATION_STATES.CONNECTED,
        externalUserId: String(identity.id),
        externalUsername: username,
        profileUrl: `https://github.com/${encodeURIComponent(username)}`,
        scopes,
        encryptedAccessToken: encryptSecret(tokenResult.access_token),
        encryptedRefreshToken: tokenResult.refresh_token ? encryptSecret(tokenResult.refresh_token) : null,
        tokenExpiresAt: expiresAt,
        lastError: null,
        cachedSnapshot: null,
        lastSyncedAt: null,
        privateAccessOptIn: false,
      },
      create: {
        userId,
        provider: 'github',
        status: INTEGRATION_STATES.CONNECTED,
        externalUserId: String(identity.id),
        externalUsername: username,
        profileUrl: `https://github.com/${encodeURIComponent(username)}`,
        scopes,
        encryptedAccessToken: encryptSecret(tokenResult.access_token),
        encryptedRefreshToken: tokenResult.refresh_token ? encryptSecret(tokenResult.refresh_token) : null,
        tokenExpiresAt: expiresAt,
      },
      select: {
        id: true,
        provider: true,
        status: true,
        externalUsername: true,
        profileUrl: true,
        lastSyncedAt: true,
      },
    });

    await transaction.securityEvent.create({
      data: {
        userId,
        eventType: 'INTEGRATION_CONNECTED',
        severity: 'INFO',
        metadata: { provider: 'github', method: 'oauth' },
      },
    });
    return integration;
  });
}

async function exchangeGitHubRefreshToken(refreshToken) {
  const env = getEnv();
  let response;
  try {
    response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'PlacePilot-AI/1.0',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_INTEGRATION_CLIENT_ID,
        client_secret: env.GITHUB_INTEGRATION_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AppError('GitHub is temporarily unavailable while refreshing authorization.', 502, 'GITHUB_OAUTH_REFRESH_FAILED');
  }
  if (!response.ok) {
    throw new AppError('GitHub authorization could not be refreshed. Reconnect GitHub and try again.', 401, 'GITHUB_AUTH_EXPIRED');
  }
  const result = await response.json();
  if (result.error === 'invalid_grant' || !result.access_token) {
    throw new AppError('GitHub authorization has expired. Reconnect GitHub to continue syncing.', 401, 'GITHUB_AUTH_EXPIRED');
  }
  if (result.error) {
    throw new AppError('GitHub authorization could not be refreshed. Reconnect GitHub and try again.', 401, 'GITHUB_AUTH_EXPIRED');
  }
  return result;
}

export async function resolveGitHubAccessToken(userId, integration) {
  if (!integration?.encryptedAccessToken) return null;
  if (!integration.tokenExpiresAt || integration.tokenExpiresAt > new Date()) {
    return decryptSecret(integration.encryptedAccessToken);
  }
  if (!getProviderCapabilities().githubIntegrationOAuth) {
    await prisma.connectedIntegration.updateMany({
      where: { id: integration.id, userId, provider: 'github' },
      data: {
        status: INTEGRATION_STATES.REAUTH_REQUIRED,
        lastError: 'GitHub authorization needs renewal. Configure OAuth and reconnect to continue syncing.',
      },
    });
    throw new AppError('GitHub authorization needs renewal. Configure OAuth and reconnect to continue syncing.', 503, 'PROVIDER_NOT_CONFIGURED');
  }
  if (!integration.encryptedRefreshToken) {
    await prisma.connectedIntegration.updateMany({
      where: { id: integration.id, userId, provider: 'github' },
      data: {
        status: INTEGRATION_STATES.AUTH_EXPIRED,
        lastError: 'GitHub authorization has expired. Reconnect to continue syncing.',
      },
    });
    throw new AppError('GitHub authorization has expired. Reconnect to continue syncing.', 401, 'GITHUB_AUTH_EXPIRED');
  }

  const oldRefreshToken = decryptSecret(integration.encryptedRefreshToken);
  let refreshed;
  try {
    refreshed = await exchangeGitHubRefreshToken(oldRefreshToken);
  } catch (error) {
    await prisma.connectedIntegration.updateMany({
      where: { id: integration.id, userId, provider: 'github' },
      data: {
        status: error.code === 'GITHUB_AUTH_EXPIRED'
          ? INTEGRATION_STATES.AUTH_EXPIRED
          : INTEGRATION_STATES.SYNC_FAILED,
        lastError: error.message,
      },
    });
    throw error;
  }
  const nextRefreshToken = refreshed.refresh_token || oldRefreshToken;
  const expiresAt = Number.isFinite(refreshed.expires_in) && refreshed.expires_in > 0
    ? new Date(Date.now() + refreshed.expires_in * 1000)
    : null;
  const update = await prisma.connectedIntegration.updateMany({
    where: {
      id: integration.id,
      userId,
      provider: 'github',
      encryptedRefreshToken: integration.encryptedRefreshToken,
    },
    data: {
      encryptedAccessToken: encryptSecret(refreshed.access_token),
      encryptedRefreshToken: encryptSecret(nextRefreshToken),
      tokenExpiresAt: expiresAt,
      status: INTEGRATION_STATES.CONNECTED,
      lastError: null,
    },
  });

  if (update.count === 1) return refreshed.access_token;

  const latest = await prisma.connectedIntegration.findFirst({
    where: { id: integration.id, userId, provider: 'github' },
    select: { encryptedAccessToken: true, tokenExpiresAt: true },
  });
  if (latest?.encryptedAccessToken &&
      (!latest.tokenExpiresAt || latest.tokenExpiresAt > new Date())) {
    return decryptSecret(latest.encryptedAccessToken);
  }
  throw new AppError('GitHub authorization changed during refresh. Please reconnect and retry.', 409, 'GITHUB_OAUTH_REFRESH_CONFLICT');
}

export async function revokeGitHubAuthorization(accessToken) {
  if (!accessToken) return true;
  if (!getProviderCapabilities().githubIntegrationOAuth) return null;
  const { GITHUB_INTEGRATION_CLIENT_ID, GITHUB_INTEGRATION_CLIENT_SECRET } = getEnv();
  const credentials = Buffer.from(`${GITHUB_INTEGRATION_CLIENT_ID}:${GITHUB_INTEGRATION_CLIENT_SECRET}`).toString('base64');
  let response;
  try {
    response = await fetch(
      `https://api.github.com/applications/${encodeURIComponent(GITHUB_INTEGRATION_CLIENT_ID)}/grant`,
      {
        method: 'DELETE',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/json',
          'User-Agent': 'PlacePilot-AI/1.0',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify({ access_token: accessToken }),
        signal: AbortSignal.timeout(8000),
      },
    );
  } catch {
    return false;
  }
  return response.ok || response.status === 404;
}

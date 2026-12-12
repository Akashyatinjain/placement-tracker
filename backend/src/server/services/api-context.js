import { getSessionContext } from '@placepilot/backend/lib/session';
import { assertAuthenticated, assertRecentAuth, assertRole } from '@placepilot/backend/server/policies/access';
import { enforceRateLimit } from '@placepilot/backend/lib/rate-limit';
import { ForbiddenError } from '@placepilot/backend/lib/errors';
import { getEnv } from '@placepilot/backend/config/env';

/**
 * Validates Origin/Referer on mutating API calls to defend against CSRF.
 */
export function assertSameOriginIfMutating(request) {
  const method = request.method?.toUpperCase() || 'GET';
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return;

  let origin = request.headers.get('origin');
  if (origin === null) {
    const referer = request.headers.get('referer');
    try {
      if (referer) origin = new URL(referer).origin;
    } catch {
      throw new ForbiddenError('Invalid request origin');
    }
    if (origin === null) {
      const fetchSite = request.headers.get('sec-fetch-site');
      if (!fetchSite || fetchSite === 'same-origin') return;
    }
  }

  const env = getEnv();
  const allowedOrigins = new Set([
    new URL(env.BETTER_AUTH_URL).origin,
    new URL(env.NEXT_PUBLIC_APP_URL).origin,
    ...(env.NODE_ENV !== 'production' ? [new URL(request.url).origin] : []),
  ]);
  if (!allowedOrigins.has(origin)) {
    throw new ForbiddenError('Cross-origin mutation rejected');
  }
}

export async function requireApiSession(
  request,
  { roles = null, ratePrefix = 'api', rateLimit = 120, rateWindow = 60, recentAuthMinutes = null, includeWorkspace = true } = {}
) {
  assertSameOriginIfMutating(request);

  const ctx = await getSessionContext(request.headers, { includeWorkspace });
  if (roles) {
    assertRole(ctx, roles);
  } else {
    assertAuthenticated(ctx);
  }

  if (recentAuthMinutes) {
    assertRecentAuth(ctx, recentAuthMinutes);
  }

  await enforceRateLimit({
    prefix: ratePrefix,
    identifier: ctx.user.id,
    limit: rateLimit,
    windowSeconds: rateWindow,
  });

  return ctx;
}

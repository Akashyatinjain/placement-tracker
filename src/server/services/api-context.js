import { getSessionContext } from '@/lib/session';
import { assertAuthenticated, assertRecentAuth, assertRole } from '@/server/policies/access';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { ForbiddenError } from '@/lib/errors';
import { getEnv } from '@/config/env';

/**
 * Validates Origin/Referer on mutating API calls to defend against CSRF.
 */
export function assertSameOriginIfMutating(request) {
  const method = request.method?.toUpperCase() || 'GET';
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return;

  const origin = request.headers.get('origin');
  if (!origin) return; // Same-origin non-browser / server calls

  const env = getEnv();
  const allowedOrigins = new Set([
    new URL(env.BETTER_AUTH_URL).origin,
    new URL(env.NEXT_PUBLIC_APP_URL).origin,
    new URL(request.url).origin,
  ]);
  if (!allowedOrigins.has(origin)) {
    throw new ForbiddenError('Cross-origin mutation rejected');
  }
}

export async function requireApiSession(
  request,
  { roles = null, ratePrefix = 'api', rateLimit = 120, rateWindow = 60, recentAuthMinutes = null } = {}
) {
  assertSameOriginIfMutating(request);
  const ip = getClientIp(request);

  const ctx = await getSessionContext(request.headers);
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
    identifier: `${ctx.user.id}:${ip}`,
    limit: rateLimit,
    windowSeconds: rateWindow,
  });

  return ctx;
}

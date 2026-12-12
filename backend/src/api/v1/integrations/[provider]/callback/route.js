import { AppError, handleApiError } from '@placepilot/backend/lib/errors';
import { getEnv } from '@placepilot/backend/config/env';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import {
  clearGitHubOAuthCookie,
  completeGitHubAuthorization,
  getGitHubOAuthCookie,
  verifyGitHubOAuthCallback,
} from '@placepilot/backend/server/integrations/oauth';

function redirectToIntegrations(outcome, reason = null) {
  const destination = new URL('/integrations', getEnv().NEXT_PUBLIC_APP_URL);
  destination.searchParams.set('oauth', outcome);
  if (reason) destination.searchParams.set('reason', reason);
  return new Response(null, {
    status: 303,
    headers: {
      Location: destination.toString(),
      'Set-Cookie': clearGitHubOAuthCookie(),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

export async function GET(request, { params }) {
  try {
    const { provider } = await params;
    if (provider !== 'github') {
      throw new AppError('OAuth callback is not supported for this provider.', 404, 'PROVIDER_NOT_FOUND');
    }

    const ctx = await requireApiSession(request, { ratePrefix: 'integrations-oauth-callback', rateLimit: 10 });
    const url = new URL(request.url);
    const state = url.searchParams.get('state');
    const cookieValue = getGitHubOAuthCookie(request);

    if (url.searchParams.has('error')) {
      verifyGitHubOAuthCallback({ cookieValue, userId: ctx.user.id, state });
      return redirectToIntegrations('error', 'denied');
    }

    await completeGitHubAuthorization({
      userId: ctx.user.id,
      state,
      code: url.searchParams.get('code'),
      cookieValue,
    });
    return redirectToIntegrations('connected');
  } catch (error) {
    if (error instanceof AppError) {
      if (error.code === 'UNAUTHORIZED' || error.code === 'MFA_VERIFICATION_REQUIRED') {
        const destination = new URL(
          error.code === 'MFA_VERIFICATION_REQUIRED' ? '/two-factor' : '/sign-in',
          getEnv().NEXT_PUBLIC_APP_URL,
        );
        if (error.code === 'MFA_VERIFICATION_REQUIRED') {
          destination.searchParams.set('stepup', '1');
        } else {
          destination.searchParams.set('next', '/integrations');
        }
        return new Response(null, {
          status: 303,
          headers: {
            Location: destination.toString(),
            'Set-Cookie': clearGitHubOAuthCookie(),
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
          },
        });
      }
      if (error.code.startsWith('GITHUB_OAUTH')) {
        return redirectToIntegrations('error', error.code === 'GITHUB_OAUTH_STATE_INVALID' ? 'state' : 'provider');
      }
    }
    return handleApiError(error);
  }
}

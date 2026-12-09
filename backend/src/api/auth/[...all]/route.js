import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@placepilot/backend/lib/auth';
import { getEnv, getProviderCapabilities } from '@placepilot/backend/config/env';
import { getSessionContext } from '@placepilot/backend/lib/session';
import { handleApiError, StepUpMfaRequiredError, UnauthorizedError } from '@placepilot/backend/lib/errors';

const handler = toNextJsHandler(auth);

const TURNSTILE_PROTECTED_PATHS = [
  '/api/auth/sign-in/email',
  '/api/auth/sign-up/email',
  '/api/auth/request-password-reset',
  '/api/auth/sign-in/magic-link',
];

const EMAIL_DELIVERY_PATHS = new Set([
  '/api/auth/request-password-reset',
  '/api/auth/send-verification-email',
  '/api/auth/sign-in/magic-link',
]);

const ACCOUNT_SESSION_PATHS = new Set([
  'account-info', 'change-email', 'change-password', 'delete-user', 'delete-user/callback',
  'get-access-token', 'link-social', 'list-accounts', 'list-sessions', 'refresh-token',
  'revoke-other-sessions', 'revoke-session', 'revoke-sessions', 'set-password', 'unlink-account', 'update-session', 'update-user', 'verify-password',
]);

async function requireVerifiedMfaForAccountActions(request) {
  const path = new URL(request.url).pathname.replace(/^\/api\/auth\//, '').replace(/\/$/, '');
  const isMfaSignIn = /^two-factor\/verify-(totp|backup-code|otp)$/.test(path);
  const isPasskeySignIn = ['passkey/generate-authenticate-options', 'passkey/verify-authentication'].includes(path);
  const protectedPath = ACCOUNT_SESSION_PATHS.has(path) ||
    (path.startsWith('two-factor/') && !isMfaSignIn) || (path.startsWith('passkey/') && !isPasskeySignIn);
  if (!protectedPath) return;
  const ctx = await getSessionContext(request.headers);
  if (!ctx) throw new UnauthorizedError();
  if (!ctx.mfaVerified) throw new StepUpMfaRequiredError();
}

async function verifyTurnstileIfEnabled(request) {
  const caps = getProviderCapabilities();
  if (!caps.turnstile) return true;

  const pathname = new URL(request.url).pathname.replace(/\/$/, '');
  if (!TURNSTILE_PROTECTED_PATHS.some((p) => pathname.endsWith(p))) {
    return true;
  }

  const token = request.headers.get('x-turnstile-token');
  if (!token) return false;

  const env = getEnv();
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      secret: env.TURNSTILE_SECRET_KEY,
      response: token,
    }),
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!res?.ok) return false;
  const data = await res.json().catch(() => null);
  return Boolean(data?.success);
}

export async function GET(request) {
  try {
    await requireVerifiedMfaForAccountActions(request);
    return handler.GET(request);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  const path = new URL(request.url).pathname.replace(/\/$/, '');
  if (EMAIL_DELIVERY_PATHS.has(path) && !getProviderCapabilities().resend) {
    return Response.json(
      { code: 'EMAIL_DELIVERY_UNAVAILABLE', message: 'Email delivery is unavailable in this workspace.' },
      { status: 503 }
    );
  }
  try {
    await requireVerifiedMfaForAccountActions(request);
  } catch (error) {
    return handleApiError(error);
  }
  const passedBotCheck = await verifyTurnstileIfEnabled(request);
  if (!passedBotCheck) {
    return Response.json(
      { code: 'BOT_VERIFICATION_FAILED', message: 'Please complete human verification and try again.' },
      { status: 400 }
    );
  }
  return handler.POST(request);
}

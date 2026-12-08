import { toNextJsHandler } from 'better-auth/next-js';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getEnv, getProviderCapabilities } from '@/config/env';

const handler = toNextJsHandler(auth);

const TURNSTILE_PROTECTED_PATHS = [
  '/api/auth/sign-in/email',
  '/api/auth/sign-up/email',
  '/api/auth/forget-password',
  '/api/auth/sign-in/magic-link',
];

async function verifyTurnstileIfEnabled(request) {
  const caps = getProviderCapabilities();
  if (!caps.turnstile) return true;

  const pathname = new URL(request.url).pathname;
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
  });
  if (!res.ok) return false;
  const data = await res.json();
  return Boolean(data?.success);
}

export const GET = handler.GET;

export async function POST(request) {
  const passedBotCheck = await verifyTurnstileIfEnabled(request);
  if (!passedBotCheck) {
    return NextResponse.json(
      { code: 'BOT_VERIFICATION_FAILED', message: 'Please complete human verification and try again.' },
      { status: 400 }
    );
  }
  return handler.POST(request);
}

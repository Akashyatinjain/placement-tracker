import { POST as submitAuthRequest } from '@placepilot/backend/api/auth/[...all]/route';
import { readFormData } from '@placepilot/backend/lib/request-body';
import { sanitizeRedirectPath } from '@placepilot/backend/utils/sanitize';
import { getAuthFormError, passwordLoginSchema, signUpSchema } from '@/lib/email-auth';

function redirectAfterSubmit(location, authResponse) {
  const headers = new Headers({ location, 'cache-control': 'no-store' });
  for (const cookie of authResponse?.headers.getSetCookie() ?? []) {
    headers.append('set-cookie', cookie);
  }
  return new Response(null, { status: 303, headers });
}

export async function POST(request, { params }) {
  const { operation } = await params;
  if (operation !== 'sign-in' && operation !== 'sign-up') {
    return new Response(null, { status: 404 });
  }

  const signingIn = operation === 'sign-in';
  const retry = new URL(`/${operation}`, request.url);
  function retryWithError(code) {
    retry.searchParams.set('authError', code);
    return redirectAfterSubmit(retry.pathname + retry.search);
  }

  const form = await readFormData(request, 16 * 1024).catch(() => null);
  if (!form) return retryWithError('invalid-input');

  const nextUrl = sanitizeRedirectPath(form.get('next'));
  if (signingIn && nextUrl !== '/dashboard') retry.searchParams.set('next', nextUrl);

  const credentials = { email: form.get('email'), password: form.get('password') };
  const parsed = signingIn
    ? passwordLoginSchema.safeParse({ ...credentials, rememberMe: form.has('rememberMe') })
    : signUpSchema.safeParse({
      ...credentials,
      name: form.get('name'),
      confirmPassword: form.get('confirmPassword'),
    });
  if (!parsed.success) {
    const mismatch = parsed.error.issues.some((issue) => issue.code === 'custom' && issue.path[0] === 'confirmPassword');
    return retryWithError(mismatch ? 'password-mismatch' : 'invalid-input');
  }

  const { email, password, rememberMe, name } = parsed.data;
  const body = signingIn ? { email, password, rememberMe } : { email, password, name, callbackURL: '/onboarding' };
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');
  const turnstileToken = form.get('cf-turnstile-response');
  if (typeof turnstileToken === 'string' && turnstileToken) {
    headers.set('x-turnstile-token', turnstileToken);
  }

  // Retain the original origin, fetch metadata and cookies for Better Auth's checks.
  const authRequest = new Request(new URL(`/api/auth/${operation}/email`, request.url), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const authResponse = await submitAuthRequest(authRequest);
  const result = await authResponse.json().catch(() => null);
  if (!authResponse.ok || !result) {
    const code = authResponse.status === 429 ? 'rate-limited' : result?.code;
    return retryWithError(getAuthFormError(code) ? code : 'unavailable');
  }

  if (signingIn) {
    const location = result.twoFactorRedirect ? `/two-factor?next=${encodeURIComponent(nextUrl)}` : nextUrl;
    return redirectAfterSubmit(location, authResponse);
  }
  return redirectAfterSubmit(result.token ? '/onboarding' : '/verify-email', authResponse);
}

import { redirect } from 'next/navigation';
import { getProviderCapabilities } from '@placepilot/backend/config/env';
import { sanitizeRedirectPath } from '@placepilot/backend/utils/sanitize';
import { getAuthFormError } from '@/lib/email-auth';
import SignInForm from './sign-in-form';

export default async function SignInPage({ searchParams }) {
  const params = await searchParams;
  const nextUrl = sanitizeRedirectPath(params.next);
  if (Object.hasOwn(params, 'password')) {
    redirect(nextUrl === '/dashboard' ? '/sign-in' : `/sign-in?next=${encodeURIComponent(nextUrl)}`);
  }
  const capabilities = getProviderCapabilities();
  const socialProviders = [
    ['google', capabilities.googleOAuth],
    ['github', capabilities.githubOAuth],
    ['linkedin', capabilities.linkedinOAuth],
    ['microsoft', capabilities.microsoftOAuth],
  ].filter(([, enabled]) => enabled).map(([provider]) => provider);
  return (
    <SignInForm
      nextUrl={nextUrl}
      submitError={getAuthFormError(params.authError)}
      emailDelivery={capabilities.resend}
      socialProviders={socialProviders}
    />
  );
}

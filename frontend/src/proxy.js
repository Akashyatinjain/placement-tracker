import { NextResponse } from 'next/server';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/onboarding',
  '/applications',
  '/opportunities',
  '/placements',
  '/interviews',
  '/offers',
  '/coding',
  '/dsa',
  '/resumes',
  '/roadmap',
  '/networking',
  '/calendar',
  '/tasks',
  '/analytics',
  '/assistant',
  '/integrations',
  '/notifications',
  '/settings',
  '/help',
  '/coordinator',
  '/admin',
];

function hasBetterAuthSessionCookie(request) {
  return Boolean(
    request.cookies.get('better-auth.session_token')?.value ||
      request.cookies.get('__Secure-better-auth.session_token')?.value
  );
}

export function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  if (!hasBetterAuthSessionCookie(request)) {
    const signInUrl = new URL('/sign-in', request.url);
    signInUrl.searchParams.set('next', `${pathname}${search || ''}`);
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/onboarding/:path*',
    '/applications/:path*',
    '/opportunities/:path*',
    '/placements/:path*',
    '/interviews/:path*',
    '/offers/:path*',
    '/coding/:path*',
    '/dsa/:path*',
    '/resumes/:path*',
    '/roadmap/:path*',
    '/networking/:path*',
    '/calendar/:path*',
    '/tasks/:path*',
    '/analytics/:path*',
    '/assistant/:path*',
    '/integrations/:path*',
    '/notifications/:path*',
    '/settings/:path*',
    '/help/:path*',
    '/coordinator/:path*',
    '/admin/:path*',
  ],
};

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

  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'no-store, private');
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/|profile/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};

import { auth } from '@placepilot/backend/lib/auth';
import { prisma } from '@placepilot/backend/lib/prisma';
import { DEFAULT_CURRENCY, DEFAULT_LOCALE, DEFAULT_TIMEZONE } from '@placepilot/backend/constants';

export async function getSessionContext(requestHeaders = null) {
  let hdrs = requestHeaders;
  if (!hdrs) {
    const { headers } = await import('next/headers.js');
    hdrs = await headers();
  }
  const sessionData = await auth.api.getSession({ headers: hdrs }).catch(() => null);
  if (!sessionData?.user || !sessionData?.session) {
    return null;
  }

  const userQuery = prisma.user.findUnique({
    where: { id: sessionData.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      image: true,
      role: true,
      twoFactorEnabled: true,
      onboardingCompleted: true,
      isSuspended: true,
      deletedAt: true,
      userPreference: {
        select: {
          timezone: true,
          locale: true,
          currency: true,
          theme: true,
          aiDataConsent: true,
          dashboardWidgets: true,
        },
      },
      institutionMemberships: {
        where: { isAuthorized: true },
        select: {
          institutionId: true,
          role: true,
          institution: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });

  const sessionQuery = prisma.session.findUnique({
    where: { id: sessionData.session.id, userId: sessionData.user.id },
    select: {
      id: true,
      expiresAt: true,
      twoFactorVerified: true,
      createdAt: true,
      updatedAt: true,
      ipAddress: true,
      userAgent: true,
    },
  });

  const [dbUser, dbSession] = await Promise.all([userQuery, sessionQuery]);
  if (!dbUser || dbUser.isSuspended || dbUser.deletedAt ||
      !dbSession || new Date(dbSession.expiresAt) <= new Date()) {
    return null;
  }

  const mfaVerified = !dbUser.twoFactorEnabled || Boolean(dbSession.twoFactorVerified);

  return {
    user: {
      ...dbUser,
      preferences: dbUser.userPreference || {
        timezone: DEFAULT_TIMEZONE,
        locale: DEFAULT_LOCALE,
        currency: DEFAULT_CURRENCY,
        theme: 'system',
        aiDataConsent: false,
      },
    },
    session: dbSession,
    mfaVerified,
  };
}

export async function requirePageSession({ allowedRoles = null, allowIncompleteOnboarding = true } = {}) {
  const { redirect } = await import('next/navigation.js');
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect('/sign-in');
  }
  if (!ctx.mfaVerified) {
    redirect('/two-factor?stepup=1');
  }
  if (allowedRoles && !allowedRoles.includes(ctx.user.role)) {
    redirect('/dashboard');
  }
  if (!allowIncompleteOnboarding && ctx.user.role === 'STUDENT' && !ctx.user.onboardingCompleted) {
    redirect('/onboarding');
  }
  return ctx;
}

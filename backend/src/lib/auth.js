import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { magicLink, twoFactor } from 'better-auth/plugins';
import { nextCookies } from 'better-auth/next-js';
import { passkey } from '@better-auth/passkey';
import { prisma } from '@placepilot/backend/lib/prisma';
import { getEnv, getProviderCapabilities } from '@placepilot/backend/config/env';
import { sendTransactionalEmail } from '@placepilot/backend/lib/email';
import { escapeHtml } from '@placepilot/backend/utils/sanitize';
import { DEFAULT_CURRENCY, DEFAULT_LOCALE, DEFAULT_TIMEZONE, NOTIFICATION_CATEGORIES_LIST } from '@placepilot/backend/constants/notifications';

const env = getEnv();
const caps = getProviderCapabilities();
const MFA_VERIFICATION_PATHS = new Set(['/two-factor/verify-totp', '/two-factor/verify-backup-code', '/two-factor/verify-otp']);

function buildSocialProviders() {
  const providers = {};
  if (caps.googleOAuth) {
    providers.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      prompt: 'select_account',
    };
  }
  if (caps.githubOAuth) {
    providers.github = {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
      scope: ['read:user', 'user:email'],
    };
  }
  if (caps.linkedinOAuth) {
    providers.linkedin = {
      clientId: env.LINKEDIN_CLIENT_ID,
      clientSecret: env.LINKEDIN_CLIENT_SECRET,
    };
  }
  if (caps.microsoftOAuth) {
    providers.microsoft = {
      clientId: env.MICROSOFT_CLIENT_ID,
      clientSecret: env.MICROSOFT_CLIENT_SECRET,
      tenantId: env.MICROSOFT_TENANT_ID || 'common',
    };
  }
  return providers;
}

const appUrl = new URL(env.BETTER_AUTH_URL);

export const auth = betterAuth({
  appName: 'PlacePilot AI',
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  trustedOrigins: [
    env.BETTER_AUTH_URL,
    env.NEXT_PUBLIC_APP_URL,
    ...(env.NODE_ENV !== 'production' ? ['http://127.0.0.1:3000', 'http://localhost:3000'] : []),
  ].filter(Boolean),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: env.NODE_ENV === 'production' && caps.resend,
    autoSignIn: true,
    revokeSessionsOnPasswordReset: true,
    async sendResetPassword({ user, url }) {
      await sendTransactionalEmail({
        to: user.email,
        subject: 'Reset your PlacePilot AI password',
        text: `Reset your password using this single-use link (expires in 1 hour): ${url}`,
        html: `<p>Hello ${escapeHtml(user.name || 'there')},</p><p>We received a request to reset your PlacePilot AI password.</p><p><a href="${escapeHtml(url)}">Reset Password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
      });
    },
    async onPasswordReset({ user }) {
      await prisma.securityEvent.create({
        data: {
          userId: user.id,
          eventType: 'PASSWORD_RESET',
          severity: 'INFO',
          metadata: { source: 'email-reset' },
        },
      }).catch(() => {});
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 3600,
    async sendVerificationEmail({ user, url }) {
      await sendTransactionalEmail({
        to: user.email,
        subject: 'Verify your PlacePilot AI email address',
        text: `Verify your email address: ${url}`,
        html: `<p>Welcome to PlacePilot AI, ${escapeHtml(user.name || 'there')}.</p><p><a href="${escapeHtml(url)}">Verify Email Address</a></p><p>This link expires in 1 hour.</p>`,
      });
    },
  },
  socialProviders: buildSocialProviders(),
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: false,
        defaultValue: 'STUDENT',
        input: false, // Prevents client from escalating role during sign-up
      },
      twoFactorEnabled: {
        type: 'boolean',
        required: false,
        defaultValue: false,
        input: false,
      },
      onboardingCompleted: {
        type: 'boolean',
        required: false,
        defaultValue: false,
        input: false,
      },
      isSuspended: {
        type: 'boolean',
        required: false,
        defaultValue: false,
        input: false,
      },
    },
    deleteUser: {
      enabled: false,
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 24 hours
    freshAge: 60 * 15, // 15 minutes for sensitive actions
    additionalFields: {
      twoFactorVerified: {
        type: 'boolean',
        required: false,
        defaultValue: false,
        input: false,
      },
      deviceName: {
        type: 'string',
        required: false,
        input: false,
      },
    },
  },
  account: {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      disableImplicitLinking: true, // Never blindly merge accounts by email
      requireLocalEmailVerified: true,
      allowUnlinkingAll: false, // Prevent removing user's last auth method
    },
  },
  rateLimit: {
    enabled: env.NODE_ENV !== 'test',
    window: 60,
    max: 60,
    customRules: {
      '/sign-in/email': { window: 60, max: 10 },
      '/sign-up/email': { window: 60, max: 6 },
      '/request-password-reset': { window: 60, max: 5 },
      '/sign-in/magic-link': { window: 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: env.BETTER_AUTH_URL.startsWith('https://'),
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.BETTER_AUTH_URL.startsWith('https://'),
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: {
            ...user,
            role: 'STUDENT',
            onboardingCompleted: false,
            isSuspended: false,
          },
        }),
        after: async (user) => {
          await prisma.userPreference
            .upsert({
              where: { userId: user.id },
              update: {},
              create: {
                userId: user.id,
                timezone: DEFAULT_TIMEZONE,
                locale: DEFAULT_LOCALE,
                currency: DEFAULT_CURRENCY,
                theme: 'system',
              },
            })
            .catch(() => {});

          await prisma.notificationPreference
            .createMany({
              data: NOTIFICATION_CATEGORIES_LIST.map((category) => ({
                userId: user.id,
                category,
                inAppEnabled: true,
                emailEnabled: true,
                pushEnabled: false,
              })),
              skipDuplicates: true,
            })
            .catch(() => {});

          await prisma.securityEvent
            .create({
              data: {
                userId: user.id,
                eventType: 'USER_REGISTERED',
                severity: 'INFO',
              },
            })
            .catch(() => {});
        },
      },
      update: {
        after: async (user, ctx) => {
          if (user.twoFactorEnabled && MFA_VERIFICATION_PATHS.has(ctx?.path)) {
            await prisma.session.updateMany({ where: { userId: user.id }, data: { twoFactorVerified: false } });
          }
        },
      },
    },
    session: {
      create: {
        before: async (session, ctx) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { id: true, isSuspended: true, deletedAt: true, twoFactorEnabled: true },
          });
          if (!user || user.isSuspended || user.deletedAt) {
            return false;
          }
          return {
            data: {
              ...session,
              twoFactorVerified: user.twoFactorEnabled && MFA_VERIFICATION_PATHS.has(ctx?.path),
            },
          };
        },
        after: async (session) => {
          const prevSession = await prisma.session.findFirst({
            where: { userId: session.userId, id: { not: session.id } },
            orderBy: { createdAt: 'desc' },
            select: { ipAddress: true, userAgent: true },
          });

          const isNewDevice =
            prevSession &&
            ((session.ipAddress && prevSession.ipAddress && session.ipAddress !== prevSession.ipAddress) ||
              (session.userAgent && prevSession.userAgent && session.userAgent !== prevSession.userAgent));

          await prisma.securityEvent
            .create({
              data: {
                userId: session.userId,
                eventType: isNewDevice ? 'SUSPICIOUS_OR_NEW_DEVICE_LOGIN' : 'LOGIN_SUCCESS',
                severity: isNewDevice ? 'WARNING' : 'INFO',
                ipAddress: session.ipAddress || null,
                userAgent: session.userAgent || null,
              },
            })
            .catch(() => {});

          if (isNewDevice) {
            const user = await prisma.user.findUnique({
              where: { id: session.userId },
              select: { email: true, name: true },
            });
            await prisma.notification
              .create({
                data: {
                  userId: session.userId,
                  category: 'SECURITY_ALERT',
                  title: 'New device or IP login detected',
                  body: `A new sign-in occurred from IP ${session.ipAddress || 'unknown'}. Review your active sessions if this wasn't you.`,
                  linkUrl: '/settings/security',
                },
              })
              .catch(() => {});
            if (user?.email) {
              await sendTransactionalEmail({
                to: user.email,
                subject: 'Security Alert: New sign-in to PlacePilot AI',
                text: `Hello ${user.name || ''}, a new sign-in occurred from IP ${session.ipAddress || 'unknown'}. Visit /settings/security if you did not authorize this.`,
                html: `<p>Hello ${escapeHtml(user.name || 'there')},</p><p>A new sign-in to your PlacePilot AI account was detected from IP <strong>${escapeHtml(session.ipAddress || 'unknown')}</strong>.</p><p>If this was not you, revoke your active sessions immediately from Security Settings.</p>`,
              }).catch(() => {});
            }
          }
        },
      },
    },
  },
  plugins: [
    twoFactor({
      issuer: 'PlacePilot AI',
      allowPasswordless: true,
      accountLockout: {
        enabled: true,
        maxFailedAttempts: 5,
        durationSeconds: 900,
      },
    }),
    magicLink({
      expiresIn: 300,
      async sendMagicLink({ email, url }) {
        await sendTransactionalEmail({
          to: email,
          subject: 'Your PlacePilot AI sign-in magic link',
          text: `Sign in to PlacePilot AI (single-use link, expires in 5 minutes): ${url}`,
        html: `<p>Click below to sign in to PlacePilot AI. This link is single-use and expires in 5 minutes.</p><p><a href="${escapeHtml(url)}">Sign in to PlacePilot AI</a></p>`,
        });
      },
    }),
    passkey({
      rpID: appUrl.hostname,
      rpName: 'PlacePilot AI',
      origin: env.BETTER_AUTH_URL,
    }),
    nextCookies(),
  ],
});

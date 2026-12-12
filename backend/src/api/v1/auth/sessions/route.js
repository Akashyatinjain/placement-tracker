import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, AppError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { getProviderCapabilities } from '@placepilot/backend/config/env';

const revokeSchema = z.object({
  action: z.enum(['REVOKE_SESSION', 'REVOKE_OTHER_SESSIONS', 'UNLINK_ACCOUNT']),
  sessionId: z.string().optional(),
  accountId: z.string().optional(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'auth-sessions' });
    const [sessions, accounts, securityEvents, passkeys] = await Promise.all([
      prisma.session.findMany({
        where: { userId: ctx.user.id, expiresAt: { gt: new Date() } },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          createdAt: true,
          updatedAt: true,
          expiresAt: true,
          ipAddress: true,
          userAgent: true,
          deviceName: true,
          twoFactorVerified: true,
        },
      }),
      prisma.account.findMany({
        where: { userId: ctx.user.id },
        select: {
          id: true,
          providerId: true,
          accountId: true,
          scope: true,
          createdAt: true,
        },
      }),
      prisma.securityEvent.findMany({
        where: { userId: ctx.user.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.passkey.findMany({
        where: { userId: ctx.user.id },
        select: { id: true, name: true, deviceType: true, backedUp: true, createdAt: true },
      }),
    ]);

    return apiSuccess({
      currentSessionId: ctx.session.id,
      twoFactorEnabled: Boolean(ctx.user.twoFactorEnabled),
      sessions,
      accounts,
      passkeys,
      securityEvents,
      oauthCapabilities: getProviderCapabilities(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const ctx = await requireApiSession(request, {
      ratePrefix: 'auth-sessions-mut',
      recentAuthMinutes: 15,
    });
    const body = revokeSchema.parse(await readJson(request));

    if (body.action === 'REVOKE_SESSION') {
      if (!body.sessionId) throw new AppError('sessionId is required', 400, 'VALIDATION_ERROR');
      await prisma.session.deleteMany({
        where: { id: body.sessionId, userId: ctx.user.id },
      });
      await prisma.securityEvent.create({
        data: { userId: ctx.user.id, eventType: 'SESSION_REVOKED', severity: 'INFO' },
      });
      return apiSuccess({ revoked: body.sessionId });
    }

    if (body.action === 'REVOKE_OTHER_SESSIONS') {
      const res = await prisma.session.deleteMany({
        where: { userId: ctx.user.id, id: { not: ctx.session.id } },
      });
      await prisma.securityEvent.create({
        data: {
          userId: ctx.user.id,
          eventType: 'ALL_OTHER_SESSIONS_REVOKED',
          severity: 'INFO',
          metadata: { count: res.count },
        },
      });
      return apiSuccess({ revokedCount: res.count });
    }

    if (body.action === 'UNLINK_ACCOUNT') {
      if (!body.accountId) throw new AppError('accountId is required', 400, 'VALIDATION_ERROR');
      const [accounts, passkeyCount] = await Promise.all([
        prisma.account.findMany({ where: { userId: ctx.user.id }, select: { id: true, providerId: true } }),
        prisma.passkey.count({ where: { userId: ctx.user.id } }),
      ]);
      const target = accounts.find((a) => a.id === body.accountId);
      if (!target) throw new AppError('Linked account not found', 404, 'NOT_FOUND');

      if (accounts.length + passkeyCount <= 1) {
        throw new AppError(
          'Cannot unlink your last remaining authentication method. Add another login method first.',
          400,
          'CANNOT_REMOVE_LAST_AUTH_METHOD'
        );
      }

      await prisma.account.delete({ where: { id: target.id } });
      await prisma.securityEvent.create({
        data: {
          userId: ctx.user.id,
          eventType: 'ACCOUNT_UNLINKED',
          severity: 'INFO',
          metadata: { providerId: target.providerId },
        },
      });
      return apiSuccess({ unlinked: target.providerId });
    }

    throw new AppError('Unsupported action', 400, 'BAD_REQUEST');
  } catch (error) {
    return handleApiError(error);
  }
}

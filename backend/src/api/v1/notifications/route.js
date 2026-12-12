import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { NOTIFICATION_CATEGORIES_LIST } from '@placepilot/backend/constants/notifications';
import { getProviderCapabilities } from '@placepilot/backend/config/env';
import { processDueReminders } from '@placepilot/backend/server/services/reminders';
import { requestTiming } from '@placepilot/backend/server/services/server-timing';

const patchSchema = z.object({
  action: z.enum(['MARK_READ', 'MARK_ALL_READ', 'UPDATE_PREFERENCES']),
  notificationId: z.string().optional(),
  preferences: z
    .array(
      z.object({
        category: z.enum(NOTIFICATION_CATEGORIES_LIST),
        inAppEnabled: z.boolean(),
        emailEnabled: z.boolean(),
        pushEnabled: z.boolean().optional(),
      })
    )
    .optional(),
});

export async function GET(request, { keepAlive } = {}) {
  const timing = requestTiming();
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'notifications-read', includeWorkspace: false });
    timing.mark('auth');
    const capabilities = getProviderCapabilities();
    const menu = new URL(request.url).searchParams.get('view') === 'menu';
    if (!capabilities.inngest) {
      const deliver = () => processDueReminders(new Date(), { userId: ctx.user.id });
      if (menu && keepAlive) keepAlive(deliver);
      else await deliver();
    }
    const [items, unreadCount, preferences] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: ctx.user.id },
        orderBy: { createdAt: 'desc' },
        take: menu ? 5 : 50,
        select: menu ? { id: true, title: true, body: true, linkUrl: true, isRead: true, createdAt: true } : undefined,
      }),
      prisma.notification.count({ where: { userId: ctx.user.id, isRead: false } }),
      menu ? null : prisma.notificationPreference.findMany({ where: { userId: ctx.user.id } }),
    ]);
    timing.mark('data');
    return timing.response(apiSuccess(menu ? { items, unreadCount } : {
      items,
      unreadCount,
      preferences,
      delivery: { backgroundReminders: capabilities.inngest, email: capabilities.resend },
    }));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'notifications-write' });
    const body = patchSchema.parse(await readJson(request));

    if (body.action === 'MARK_READ' && body.notificationId) {
      await prisma.notification.updateMany({
        where: { id: body.notificationId, userId: ctx.user.id },
        data: { isRead: true, readAt: new Date() },
      });
      return apiSuccess({ updated: true });
    }

    if (body.action === 'MARK_ALL_READ') {
      await prisma.notification.updateMany({
        where: { userId: ctx.user.id, isRead: false },
        data: { isRead: true, readAt: new Date() },
      });
      return apiSuccess({ updated: true });
    }

    if (body.action === 'UPDATE_PREFERENCES' && body.preferences) {
      for (const p of body.preferences) {
        await prisma.notificationPreference.upsert({
          where: { userId_category: { userId: ctx.user.id, category: p.category } },
          update: {
            inAppEnabled: p.inAppEnabled,
            emailEnabled: p.emailEnabled,
            pushEnabled: Boolean(p.pushEnabled),
          },
          create: {
            userId: ctx.user.id,
            category: p.category,
            inAppEnabled: p.inAppEnabled,
            emailEnabled: p.emailEnabled,
            pushEnabled: Boolean(p.pushEnabled),
          },
        });
      }
      return apiSuccess({ updated: true });
    }

    return apiSuccess({ updated: false });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'notifications-del' });
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (id) {
      await prisma.notification.deleteMany({ where: { id, userId: ctx.user.id } });
    }
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}

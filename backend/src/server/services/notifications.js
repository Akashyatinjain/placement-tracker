import { prisma } from '@placepilot/backend/lib/prisma';
import { sendTransactionalEmail } from '@placepilot/backend/lib/email';
import { getEnv } from '@placepilot/backend/config/env';
import { escapeHtml, sanitizeRedirectPath } from '@placepilot/backend/utils/sanitize';

export async function dispatchNotification({
  userId,
  category,
  title,
  body,
  linkUrl = null,
  dedupeKey = null,
}, { db = prisma, sendEmail = true } = {}) {
  if (!userId || !category) return null;
  const path = sanitizeRedirectPath(linkUrl, null);

  if (dedupeKey) {
    const existing = await db.notification.findUnique({ where: { dedupeKey } });
    if (existing) return existing;
  }

  const pref = await db.notificationPreference.findUnique({
    where: { userId_category: { userId, category } },
  });

  const inAppEnabled = pref ? pref.inAppEnabled : true;
  const emailEnabled = pref ? pref.emailEnabled : false;

  let notification = null;
  if (inAppEnabled) {
    notification = await db.notification.create({
      data: {
        userId,
        category,
        title,
        body,
        linkUrl: path,
        dedupeKey,
      },
    }).catch(async (error) => {
      if (dedupeKey && error.code === 'P2002') return null;
      throw error;
    });
    if (!notification) return db.notification.findUnique({ where: { dedupeKey } });
  }

  if (sendEmail && emailEnabled) {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });
    if (user?.email) {
      const url = path ? new URL(path, getEnv().BETTER_AUTH_URL).href : null;
      await sendTransactionalEmail({
        to: user.email,
        subject: `[PlacePilot AI] ${title}`,
        text: `${body}${url ? `\n\nView details: ${url}` : ''}`,
        html: `<p>Hello ${escapeHtml(user.name || 'there')},</p><p><strong>${escapeHtml(title)}</strong></p><p>${escapeHtml(body)}</p>${url ? `<p><a href="${escapeHtml(url)}">Open in PlacePilot AI</a></p>` : ''}`,
      }).catch(() => {});
    }
  }

  return notification;
}

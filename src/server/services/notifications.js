import { prisma } from '@/lib/prisma';
import { sendTransactionalEmail } from '@/lib/email';

export async function dispatchNotification({
  userId,
  category,
  title,
  body,
  linkUrl = null,
  dedupeKey = null,
}) {
  if (!userId || !category) return null;

  if (dedupeKey) {
    const existing = await prisma.notification.findUnique({ where: { dedupeKey } });
    if (existing) return existing;
  }

  const pref = await prisma.notificationPreference.findUnique({
    where: { userId_category: { userId, category } },
  });

  const inAppEnabled = pref ? pref.inAppEnabled : true;
  const emailEnabled = pref ? pref.emailEnabled : false;

  let notification = null;
  if (inAppEnabled) {
    notification = await prisma.notification.create({
      data: {
        userId,
        category,
        title,
        body,
        linkUrl,
        dedupeKey,
      },
    });
  }

  if (emailEnabled) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });
    if (user?.email) {
      await sendTransactionalEmail({
        to: user.email,
        subject: `[PlacePilot AI] ${title}`,
        text: `${body}${linkUrl ? `\n\nView details: ${linkUrl}` : ''}`,
        html: `<p>Hello ${user.name || 'there'},</p><p><strong>${title}</strong></p><p>${body}</p>${linkUrl ? `<p><a href="${linkUrl}">Open in PlacePilot AI</a></p>` : ''}`,
      }).catch(() => {});
    }
  }

  return notification;
}

import { prisma } from '@placepilot/backend/lib/prisma';
import { dispatchNotification } from '@placepilot/backend/server/services/notifications';

const OFFSET_MS = {
  '7d': 7 * 24 * 60 * 60 * 1000,
  '3d': 3 * 24 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
  '1h': 60 * 60 * 1000,
};
const reminderCategories = new Map([
  ['DEADLINE', 'APPLICATION_DEADLINE'],
  ['ASSESSMENT', 'ASSESSMENT_REMINDER'],
]);

export async function scheduleEventReminders({
  userId,
  calendarEventId,
  title,
  eventStartAt,
  offsets = ['1d'],
}, db = prisma) {
  const startMs = new Date(eventStartAt).getTime();
  if (Number.isNaN(startMs)) return [];

  // Cancel previous pending reminders for this event when rescheduling
  if (calendarEventId) {
    await db.reminder.updateMany({
      where: { calendarEventId, userId, status: 'SCHEDULED' },
      data: { status: 'CANCELLED' },
    });
  }

  const created = [];
  for (const offset of offsets) {
    const delta = OFFSET_MS[offset];
    if (!delta) continue;
    const scheduledFor = new Date(startMs - delta);
    if (scheduledFor.getTime() <= Date.now()) continue;

    const dedupeKey = `rem:${userId}:${calendarEventId || title}:${offset}:${scheduledFor.toISOString()}`;
    const reminder = await db.reminder.upsert({
      where: { dedupeKey },
      update: {},
      create: {
        userId,
        calendarEventId,
        title: `Upcoming (${offset}): ${title}`,
        message: `Reminder: "${title}" is scheduled in ${offset}.`,
        offsetLabel: offset,
        scheduledFor,
        status: 'SCHEDULED',
        dedupeKey,
      },
    });
    if (reminder.status === 'CANCELLED') {
      const data = { status: 'SCHEDULED', title: `Upcoming (${offset}): ${title}`, message: `Reminder: "${title}" is scheduled in ${offset}.` };
      const reactivated = await db.reminder.updateMany({ where: { id: reminder.id, status: 'CANCELLED' }, data });
      if (reactivated.count) created.push({ ...reminder, ...data });
    } else if (reminder.status === 'SCHEDULED') {
      created.push(reminder);
    }
  }
  return created;
}

export async function syncSourceCalendarEvent(db, { userId, sourceEntityType, sourceEntityId, ...data }, offsets) {
  const where = { userId, sourceEntityType, sourceEntityId };
  if (!data.startAt) {
    await db.calendarEvent.deleteMany({ where });
    return;
  }
  const existing = await db.calendarEvent.findFirst({ where, select: { id: true } });
  const event = existing
    ? await db.calendarEvent.update({ where: { id: existing.id }, data })
    : await db.calendarEvent.create({ data: { ...where, ...data } });
  if (offsets) {
    await scheduleEventReminders({ userId, calendarEventId: event.id, title: event.title, eventStartAt: event.startAt, offsets }, db);
  }
}

export async function processDueReminders(now = new Date(), { userId } = {}) {
  const due = await prisma.reminder.findMany({
    where: {
      ...(userId ? { userId } : {}),
      status: 'SCHEDULED',
      scheduledFor: { lte: now },
    },
    include: { calendarEvent: { select: { eventType: true } } },
    orderBy: { scheduledFor: 'asc' },
    take: userId ? 25 : 100,
  });

  let processed = 0;
  for (const rem of due) {
    const category = reminderCategories.get(rem.calendarEvent?.eventType) ?? 'INTERVIEW_REMINDER';

    async function deliver(db, sendEmail) {
      const claimed = await db.reminder.updateMany({
        where: { id: rem.id, status: 'SCHEDULED' },
        data: { status: 'SENT', sentAt: now },
      });
      if (!claimed.count) return false;
      await dispatchNotification({
        userId: rem.userId,
        category,
        title: rem.title,
        body: rem.message,
        linkUrl: '/calendar',
        dedupeKey: `notif:${rem.dedupeKey}`,
      }, { db, sendEmail });
      return true;
    }

    const delivered = userId
      ? await prisma.$transaction((db) => deliver(db, false))
      : await deliver(prisma, true);
    if (delivered) processed += 1;
  }
  return { scanned: due.length, processed };
}

function escapeIcsText(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDate(dateInput) {
  const dt = new Date(dateInput);
  return dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function generateIcsCalendar(events = []) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PlacePilot AI//Career Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const ev of events) {
    const start = formatIcsDate(ev.startAt);
    const end = formatIcsDate(ev.endAt || new Date(new Date(ev.startAt).getTime() + 45 * 60000));
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@placepilot.ai`);
    lines.push(`DTSTAMP:${formatIcsDate(new Date())}`);
    lines.push(`DTSTART:${start}`);
    lines.push(`DTEND:${end}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

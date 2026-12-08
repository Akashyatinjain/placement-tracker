import { prisma } from '@/lib/prisma';
import { dispatchNotification } from '@/server/services/notifications';

const OFFSET_MS = {
  '7d': 7 * 24 * 60 * 60 * 1000,
  '3d': 3 * 24 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
  '1h': 60 * 60 * 1000,
};

export async function scheduleEventReminders({
  userId,
  calendarEventId,
  title,
  eventStartAt,
  offsets = ['1d'],
}) {
  const startMs = new Date(eventStartAt).getTime();
  if (Number.isNaN(startMs)) return [];

  // Cancel previous pending reminders for this event when rescheduling
  if (calendarEventId) {
    await prisma.reminder.updateMany({
      where: { calendarEventId, status: 'SCHEDULED' },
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
    const reminder = await prisma.reminder.upsert({
      where: { dedupeKey },
      update: { status: 'SCHEDULED', title, scheduledFor },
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
    created.push(reminder);
  }
  return created;
}

export async function processDueReminders(now = new Date()) {
  const due = await prisma.reminder.findMany({
    where: {
      status: 'SCHEDULED',
      scheduledFor: { lte: now },
    },
    take: 100,
  });

  let processed = 0;
  for (const rem of due) {
    const claimed = await prisma.reminder.updateMany({
      where: { id: rem.id, status: 'SCHEDULED' },
      data: { status: 'SENT', sentAt: new Date() },
    });
    if (claimed.count === 0) continue;

    await dispatchNotification({
      userId: rem.userId,
      category: 'INTERVIEW_REMINDER',
      title: rem.title,
      body: rem.message,
      linkUrl: '/calendar',
      dedupeKey: `notif:${rem.dedupeKey}`,
    });
    processed += 1;
  }
  return { scanned: due.length, processed };
}

function escapeIcsText(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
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
  return lines.join('\r\n');
}

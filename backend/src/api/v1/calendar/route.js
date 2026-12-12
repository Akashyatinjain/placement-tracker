import { readJson } from '@placepilot/backend/lib/request-body';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { calendarEventSchema } from '@placepilot/backend/server/validators/career';
import { scheduleEventReminders } from '@placepilot/backend/server/services/reminders';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'calendar-read', includeWorkspace: false });
    const workspace = new URL(request.url).searchParams.get('view') === 'workspace';
    const [events, reminders] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: { userId: ctx.user.id },
        orderBy: { startAt: 'asc' },
        ...(workspace ? {
          select: { id: true, title: true, eventType: true, startAt: true },
        } : { include: { reminders: true } }),
      }),
      prisma.reminder.findMany({
        where: { userId: ctx.user.id },
        orderBy: { scheduledFor: 'asc' },
        take: 40,
        ...(workspace ? { select: { id: true, title: true, status: true, scheduledFor: true } } : {}),
      }),
    ]);
    return apiSuccess({ events, reminders });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'calendar-write' });
    const input = calendarEventSchema.parse(await readJson(request));

    const event = await prisma.calendarEvent.create({
      data: {
        userId: ctx.user.id,
        title: input.title,
        description: input.description || null,
        eventType: input.eventType,
        startAt: new Date(input.startAt),
        endAt: input.endAt ? new Date(input.endAt) : null,
        allDay: input.allDay,
      },
    });

    const reminders = await scheduleEventReminders({
      userId: ctx.user.id,
      calendarEventId: event.id,
      title: event.title,
      eventStartAt: event.startAt,
      offsets: input.reminderOffsets,
    });

    return apiSuccess({ event, reminders }, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'calendar-del' });
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const existing = await prisma.calendarEvent.findUnique({ where: { id: id || '' } });
    if (!existing) throw new NotFoundError('Calendar event not found');
    assertOwnership(existing, ctx.user.id, 'Calendar event');
    await prisma.calendarEvent.delete({ where: { id } });
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}

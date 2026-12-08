import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { generateIcsCalendar } from '@/server/services/reminders';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'calendar-ics' });
    const events = await prisma.calendarEvent.findMany({
      where: { userId: ctx.user.id },
      orderBy: { startAt: 'asc' },
    });
    const ics = generateIcsCalendar(events);
    return new NextResponse(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="placepilot-calendar.ics"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

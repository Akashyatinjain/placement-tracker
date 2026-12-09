import { readJson } from '@placepilot/backend/lib/request-body';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnedReference, assertOwnership } from '@placepilot/backend/server/policies/access';
import { interviewSchema } from '@placepilot/backend/server/validators/career';
import { patchSchema } from '@placepilot/backend/server/validators/common';
import { syncSourceCalendarEvent } from '@placepilot/backend/server/services/reminders';

const updateInterviewSchema = patchSchema(interviewSchema);

export async function PATCH(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'interview-update' });
    const { id } = await params;
    const existing = await prisma.interview.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Interview not found');
    assertOwnership(existing, ctx.user.id, 'Interview');

    const input = updateInterviewSchema.parse(await readJson(request));
    const updated = await prisma.$transaction(async (tx) => {
      await assertOwnedReference(tx.jobApplication, input.applicationId, ctx.user.id, 'Application');
      const interview = await tx.interview.update({
        where: { id, userId: ctx.user.id },
        data: {
          ...input,
          applicationId: input.applicationId === '' ? null : input.applicationId,
          meetingLink: input.meetingLink === '' ? null : input.meetingLink,
          scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : undefined,
        },
      });
      await syncSourceCalendarEvent(tx, {
        userId: ctx.user.id, sourceEntityType: 'Interview', sourceEntityId: id, eventType: 'INTERVIEW',
        title: `${interview.companyName} — ${interview.roundName}`,
        description: interview.prepNotes || `${interview.jobRole} (${interview.interviewType})`,
        startAt: interview.result === 'CANCELLED' ? null : interview.scheduledAt,
        endAt: new Date(interview.scheduledAt.getTime() + interview.durationMinutes * 60_000),
      }, ['7d', '3d', '1d', '1h']);
      return interview;
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'interview-delete' });
    const { id } = await params;
    const existing = await prisma.interview.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Interview not found');
    assertOwnership(existing, ctx.user.id, 'Interview');

    await prisma.$transaction([
      prisma.interview.delete({ where: { id, userId: ctx.user.id } }),
      prisma.calendarEvent.deleteMany({ where: { userId: ctx.user.id, sourceEntityType: 'Interview', sourceEntityId: id } }),
    ]);
    return apiSuccess({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}

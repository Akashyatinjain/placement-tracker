import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { assertOwnership } from '@/server/policies/access';
import { interviewSchema } from '@/server/validators/career';

export async function PATCH(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'interview-update' });
    const { id } = await params;
    const existing = await prisma.interview.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Interview not found');
    assertOwnership(existing, ctx.user.id, 'Interview');

    const input = interviewSchema.partial().parse(await request.json());
    const updated = await prisma.interview.update({
      where: { id },
      data: {
        ...input,
        meetingLink: input.meetingLink === '' ? null : input.meetingLink,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : undefined,
      },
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

    await prisma.interview.delete({ where: { id } });
    await prisma.calendarEvent.deleteMany({
      where: { userId: ctx.user.id, sourceEntityType: 'Interview', sourceEntityId: id },
    });
    return apiSuccess({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}

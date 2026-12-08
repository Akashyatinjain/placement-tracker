import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { assertOwnership } from '@/server/policies/access';
import { offerSchema } from '@/server/validators/career';
import { scheduleEventReminders } from '@/server/services/reminders';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'offers-read' });
    const offers = await prisma.jobOffer.findMany({
      where: { userId: ctx.user.id },
      orderBy: { createdAt: 'desc' },
    });
    return apiSuccess(offers);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'offers-write' });
    const input = offerSchema.parse(await request.json());

    const offer = await prisma.jobOffer.create({
      data: {
        userId: ctx.user.id,
        applicationId: input.applicationId || null,
        companyName: input.companyName,
        role: input.role,
        annualCtc: input.annualCtc,
        fixedSalary: input.fixedSalary,
        variableSalary: input.variableSalary,
        joiningBonus: input.joiningBonus,
        stockOptionsValue: input.stockOptionsValue,
        currency: input.currency,
        benefits: input.benefits,
        location: input.location || null,
        employmentType: input.employmentType,
        joiningDate: input.joiningDate ? new Date(input.joiningDate) : null,
        offerExpiryDate: input.offerExpiryDate ? new Date(input.offerExpiryDate) : null,
        probationMonths: input.probationMonths ?? null,
        noticePeriodDays: input.noticePeriodDays ?? null,
        bondDetails: input.bondDetails || null,
        decisionStatus: input.decisionStatus,
        customScores: input.customScores || null,
        notes: input.notes || null,
      },
    });

    if (offer.offerExpiryDate) {
      const calEvent = await prisma.calendarEvent.create({
        data: {
          userId: ctx.user.id,
          title: `Offer Acceptance Deadline — ${offer.companyName} (${offer.role})`,
          eventType: 'DEADLINE',
          startAt: offer.offerExpiryDate,
          sourceEntityType: 'JobOffer',
          sourceEntityId: offer.id,
        },
      });
      await scheduleEventReminders({
        userId: ctx.user.id,
        calendarEventId: calEvent.id,
        title: calEvent.title,
        eventStartAt: calEvent.startAt,
        offsets: ['3d', '1d'],
      });
    }

    return apiSuccess(offer, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'offers-patch' });
    const body = await request.json();
    if (!body?.id) throw new NotFoundError('Offer id is required');
    const existing = await prisma.jobOffer.findUnique({ where: { id: body.id } });
    if (!existing) throw new NotFoundError('Offer not found');
    assertOwnership(existing, ctx.user.id, 'Offer');

    const { id, ...rest } = body;
    const input = offerSchema.partial().parse(rest);
    const updated = await prisma.jobOffer.update({
      where: { id },
      data: {
        ...input,
        joiningDate: input.joiningDate ? new Date(input.joiningDate) : undefined,
        offerExpiryDate: input.offerExpiryDate ? new Date(input.offerExpiryDate) : undefined,
      },
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'offers-del' });
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const existing = await prisma.jobOffer.findUnique({ where: { id: id || '' } });
    if (!existing) throw new NotFoundError('Offer not found');
    assertOwnership(existing, ctx.user.id, 'Offer');
    await prisma.jobOffer.delete({ where: { id } });
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}

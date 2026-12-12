import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnedReference, assertOwnership } from '@placepilot/backend/server/policies/access';
import { offerSchema } from '@placepilot/backend/server/validators/career';
import { patchSchema } from '@placepilot/backend/server/validators/common';
import { syncSourceCalendarEvent } from '@placepilot/backend/server/services/reminders';

const updateOfferSchema = patchSchema(offerSchema).extend({ id: z.string().min(1) });

function syncOfferDeadline(db, offer) {
  return syncSourceCalendarEvent(db, {
    userId: offer.userId, sourceEntityType: 'JobOffer', sourceEntityId: offer.id,
    eventType: 'DEADLINE', startAt: offer.offerExpiryDate,
    title: `Offer Acceptance Deadline — ${offer.companyName} (${offer.role})`,
  }, ['3d', '1d']);
}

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
    const input = offerSchema.parse(await readJson(request));
    await assertOwnedReference(prisma.jobApplication, input.applicationId, ctx.user.id, 'Application');

    const offer = await prisma.$transaction(async (tx) => {
      const created = await tx.jobOffer.create({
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
      if (created.offerExpiryDate) await syncOfferDeadline(tx, created);
      return created;
    });

    return apiSuccess(offer, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'offers-patch' });
    const { id, ...input } = updateOfferSchema.parse(await readJson(request));
    const existing = await prisma.jobOffer.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Offer not found');
    assertOwnership(existing, ctx.user.id, 'Offer');

    await assertOwnedReference(prisma.jobApplication, input.applicationId, ctx.user.id, 'Application');
    const updated = await prisma.$transaction(async (tx) => {
      const offer = await tx.jobOffer.update({
        where: { id, userId: ctx.user.id },
        data: {
          ...input,
          applicationId: input.applicationId === '' ? null : input.applicationId,
          joiningDate: input.joiningDate ? new Date(input.joiningDate) : input.joiningDate,
          offerExpiryDate: input.offerExpiryDate ? new Date(input.offerExpiryDate) : input.offerExpiryDate,
        },
      });
      if (offer.offerExpiryDate?.getTime() !== existing.offerExpiryDate?.getTime() ||
          offer.companyName !== existing.companyName || offer.role !== existing.role) {
        await syncOfferDeadline(tx, offer);
      }
      return offer;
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
    await prisma.$transaction([
      prisma.jobOffer.delete({ where: { id, userId: ctx.user.id } }),
      prisma.calendarEvent.deleteMany({ where: { userId: ctx.user.id, sourceEntityType: 'JobOffer', sourceEntityId: id } }),
    ]);
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}

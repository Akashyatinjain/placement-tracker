import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { visibleOpportunities } from '@placepilot/backend/server/policies/access';

export async function GET(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'opp-detail' });
    const { id } = await params;
    const opp = await prisma.jobOpportunity.findUnique({ where: { id, ...visibleOpportunities(ctx.user.id) } });
    if (!opp) throw new NotFoundError('Opportunity not found');
    return apiSuccess(opp);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'opp-remove' });
    const { id } = await params;
    const updated = await prisma.jobOpportunity.updateMany({
      where: { id, createdByUserId: ctx.user.id },
      data: { isActive: false },
    });
    if (!updated.count) throw new NotFoundError('Saved opportunity not found');
    return apiSuccess({ id, removed: true });
  } catch (error) {
    return handleApiError(error);
  }
}

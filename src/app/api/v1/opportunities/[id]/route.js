import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { computeExplainableJobMatch } from '@/server/services/matching';

export async function GET(request, { params }) {
  try {
    await requireApiSession(request, { ratePrefix: 'opp-detail' });
    const { id } = await params;
    const opp = await prisma.jobOpportunity.findUnique({ where: { id } });
    if (!opp) throw new NotFoundError('Opportunity not found');
    return apiSuccess(opp);
  } catch (error) {
    return handleApiError(error);
  }
}

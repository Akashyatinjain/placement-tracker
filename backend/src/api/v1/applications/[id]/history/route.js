import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';

export async function GET(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'app-history' });
    const { id } = await params;
    const app = await prisma.jobApplication.findUnique({ where: { id }, select: { userId: true } });
    if (!app) throw new NotFoundError('Application not found');
    assertOwnership(app, ctx.user.id, 'Application');

    const history = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: id },
      orderBy: { changedAt: 'desc' },
    });
    return apiSuccess(history);
  } catch (error) {
    return handleApiError(error);
  }
}

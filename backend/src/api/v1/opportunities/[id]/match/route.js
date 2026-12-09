import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { computeExplainableJobMatch } from '@placepilot/backend/server/services/matching';
import { visibleOpportunities } from '@placepilot/backend/server/policies/access';

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'opp-match' });
    const { id } = await params;
    const opp = await prisma.jobOpportunity.findUnique({ where: { id, ...visibleOpportunities(ctx.user.id) } });
    if (!opp) throw new NotFoundError('Opportunity not found');

    const [userSkills, studentProfile, careerPreference] = await Promise.all([
      prisma.userSkill.findMany({ where: { userId: ctx.user.id }, select: { name: true } }),
      prisma.studentProfile.findUnique({ where: { userId: ctx.user.id } }),
      prisma.careerPreference.findUnique({ where: { userId: ctx.user.id } }),
    ]);

    const match = computeExplainableJobMatch({
      opportunity: opp,
      userSkills,
      studentProfile,
      careerPreference,
    });
    return apiSuccess(match);
  } catch (error) {
    return handleApiError(error);
  }
}

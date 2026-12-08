import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { computeExplainableJobMatch } from '@/server/services/matching';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'opps-read' });
    const url = new URL(request.url);
    const search = url.searchParams.get('search') || '';
    const employmentType = url.searchParams.get('employmentType') || '';
    const category = url.searchParams.get('category') || '';
    const workMode = url.searchParams.get('workMode') || '';
    const location = url.searchParams.get('location') || '';

    const where = { isActive: true };
    if (employmentType) where.employmentType = employmentType;
    if (category) where.category = category;
    if (workMode) where.workMode = workMode;
    if (location) where.location = { contains: location, mode: 'insensitive' };
    if (search) {
      where.OR = [
        { companyName: { contains: search, mode: 'insensitive' } },
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [opportunities, userSkills, studentProfile, careerPreference] = await Promise.all([
      prisma.jobOpportunity.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50 }),
      prisma.userSkill.findMany({ where: { userId: ctx.user.id }, select: { name: true } }),
      prisma.studentProfile.findUnique({ where: { userId: ctx.user.id } }),
      prisma.careerPreference.findUnique({ where: { userId: ctx.user.id } }),
    ]);

    const enriched = opportunities.map((opp) => ({
      ...opp,
      match: computeExplainableJobMatch({
        opportunity: opp,
        userSkills,
        studentProfile,
        careerPreference,
      }),
    }));

    return apiSuccess(enriched);
  } catch (error) {
    return handleApiError(error);
  }
}

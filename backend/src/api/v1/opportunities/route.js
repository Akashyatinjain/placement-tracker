import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { computeExplainableJobMatch } from '@placepilot/backend/server/services/matching';
import { visibleOpportunities } from '@placepilot/backend/server/policies/access';
import { z } from 'zod';

const filters = z.object({
  search: z.string().trim().max(200).optional(),
  employmentType: z.enum(['FULL_TIME', 'INTERNSHIP', 'CONTRACT', 'PART_TIME']).or(z.literal('')).optional(),
  category: z.enum(['ON_CAMPUS', 'OFF_CAMPUS']).or(z.literal('')).optional(),
  workMode: z.enum(['REMOTE', 'HYBRID', 'ONSITE']).or(z.literal('')).optional(),
  location: z.string().trim().max(120).optional(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'opps-read' });
    const url = new URL(request.url);
    const { search, employmentType, category, workMode, location } = filters.parse(Object.fromEntries(url.searchParams));

    const where = { AND: [visibleOpportunities(ctx.user.id)] };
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

import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { computeExplainableJobMatch } from '@placepilot/backend/server/services/matching';
import { visibleOpportunities } from '@placepilot/backend/server/policies/access';
import { getDashboardOpportunities } from '@placepilot/backend/server/services/opportunities';
import { requestTiming } from '@placepilot/backend/server/services/server-timing';
import { z } from 'zod';

const filters = z.object({
  search: z.string().trim().max(200).optional(),
  employmentType: z.enum(['FULL_TIME', 'INTERNSHIP', 'CONTRACT', 'PART_TIME']).or(z.literal('')).optional(),
  category: z.enum(['ON_CAMPUS', 'OFF_CAMPUS']).or(z.literal('')).optional(),
  workMode: z.enum(['REMOTE', 'HYBRID', 'ONSITE']).or(z.literal('')).optional(),
  location: z.string().trim().max(120).optional(),
  view: z.literal('dashboard').optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
});

export async function GET(request) {
  const timing = requestTiming();
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'opps-read', includeWorkspace: false });
    timing.mark('auth');
    const url = new URL(request.url);
    const { search, employmentType, category, workMode, location, view, page } = filters.parse(Object.fromEntries(url.searchParams));
    if (view === 'dashboard') {
      const data = await getDashboardOpportunities(ctx.user.id);
      timing.mark('data');
      return timing.response(apiSuccess(data));
    }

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
      prisma.jobOpportunity.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: page ? 51 : 50, skip: page ? (page - 1) * 50 : undefined,
      }),
      prisma.userSkill.findMany({ where: { userId: ctx.user.id }, select: { name: true } }),
      prisma.studentProfile.findUnique({ where: { userId: ctx.user.id }, select: { programmingLanguages: true } }),
      prisma.careerPreference.findUnique({ where: { userId: ctx.user.id }, select: { preferredRoles: true, preferredLocations: true } }),
    ]);

    const enriched = opportunities.slice(0, 50).map((opp) => ({
      ...opp,
      match: computeExplainableJobMatch({
        opportunity: opp,
        userSkills,
        studentProfile,
        careerPreference,
      }),
    }));

    timing.mark('data');
    return timing.response(apiSuccess(enriched, page ? { page, hasMore: opportunities.length > 50 } : undefined));
  } catch (error) {
    return handleApiError(error);
  }
}

import { prisma } from '@placepilot/backend/lib/prisma';
import { visibleOpportunities } from '@placepilot/backend/server/policies/access';
import { computeExplainableJobMatch } from './matching.js';

export async function getDashboardOpportunities(userId) {
  const [opportunities, userSkills, studentProfile] = await Promise.all([
    prisma.jobOpportunity.findMany({
      where: visibleOpportunities(userId),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 3,
      select: { id: true, title: true, companyName: true, location: true, workMode: true, requiredSkills: true },
    }),
    prisma.userSkill.findMany({ where: { userId }, select: { name: true } }),
    prisma.studentProfile.findUnique({ where: { userId }, select: { programmingLanguages: true } }),
  ]);
  return opportunities.map(({ requiredSkills, ...opportunity }) => {
    const { skillMatchPercent, reasons } = computeExplainableJobMatch({
      opportunity: { ...opportunity, requiredSkills }, userSkills, studentProfile,
    });
    return { ...opportunity, match: { skillMatchPercent, reasons: reasons.slice(0, 1) } };
  });
}

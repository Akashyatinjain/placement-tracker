import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { computeExplainableJobMatch } from '@placepilot/backend/server/services/matching';
import { sanitizeUntrustedText } from '@placepilot/backend/utils/sanitize';

const jobMatchSchema = z.object({
  title: z.string().trim().min(2).max(160),
  companyName: z.string().trim().max(120).optional().default('Target Company'),
  description: z.string().max(15000).default(''),
  requiredSkills: z.array(z.string().trim().min(1)).default([]),
  location: z.string().optional().default(''),
  workMode: z.enum(['REMOTE', 'HYBRID', 'ONSITE']).default('ONSITE'),
});

const KNOWN_TECH_KEYWORDS = [
  'JavaScript', 'TypeScript', 'React', 'Next.js', 'Node.js', 'Java', 'Python', 'C++', 'Go',
  'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Docker', 'Kubernetes', 'AWS', 'Prisma',
  'GraphQL', 'REST APIs', 'System Design', 'DSA', 'Tailwind CSS', 'Git', 'CI/CD',
];

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'ai-job-match' });
    const input = jobMatchSchema.parse(await readJson(request));
    const cleanDesc = sanitizeUntrustedText(input.description, 15000);

    const detectedSkills =
      input.requiredSkills.length > 0
        ? input.requiredSkills
        : KNOWN_TECH_KEYWORDS.filter((kw) => cleanDesc.toLowerCase().includes(kw.toLowerCase()));

    const [userSkills, studentProfile, careerPreference] = await Promise.all([
      prisma.userSkill.findMany({ where: { userId: ctx.user.id }, select: { name: true } }),
      prisma.studentProfile.findUnique({ where: { userId: ctx.user.id } }),
      prisma.careerPreference.findUnique({ where: { userId: ctx.user.id } }),
    ]);

    const match = computeExplainableJobMatch({
      opportunity: {
        title: input.title,
        companyName: input.companyName,
        requiredSkills: detectedSkills,
        location: input.location,
        workMode: input.workMode,
        category: 'OFF_CAMPUS',
      },
      userSkills,
      studentProfile,
      careerPreference,
    });

    return apiSuccess({ ...match, extractedRequiredSkills: detectedSkills });
  } catch (error) {
    return handleApiError(error);
  }
}

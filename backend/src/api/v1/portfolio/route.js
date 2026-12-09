import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { slugifyUsername } from '@placepilot/backend/utils/format';
import { assertOwnedReference } from '@placepilot/backend/server/policies/access';

const portfolioPatchSchema = z.object({
  username: z.string().trim().max(40).transform(slugifyUsername).pipe(z.string().min(3)).optional(),
  isEnabled: z.boolean().optional(),
  headline: z.string().max(160).optional().nullable(),
  intro: z.string().max(2000).optional().nullable(),
  showEducation: z.boolean().optional(),
  showSkills: z.boolean().optional(),
  showProjects: z.boolean().optional(),
  showGithub: z.boolean().optional(),
  showCodingStats: z.boolean().optional(),
  showCertifications: z.boolean().optional(),
  showLinkedin: z.boolean().optional(),
  showPublicResume: z.boolean().optional(),
  publicResumeId: z.string().optional().nullable(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'portfolio-read' });
    const [publicProfile, projects, resumes] = await Promise.all([
      prisma.publicProfile.findUnique({ where: { userId: ctx.user.id } }),
      prisma.project.findMany({ where: { userId: ctx.user.id }, orderBy: { createdAt: 'desc' } }),
      prisma.resume.findMany({ where: { userId: ctx.user.id, isArchived: false }, select: { id: true, title: true } }),
    ]);
    return apiSuccess({ publicProfile, projects, resumes });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'portfolio-write' });
    const { username, ...input } = portfolioPatchSchema.parse(await readJson(request));
    await assertOwnedReference(prisma.resume, input.publicResumeId, ctx.user.id, 'Resume');
    const fallbackSlug = (slugifyUsername(ctx.user.name).slice(0, 28) || 'user') + `-${ctx.user.id.slice(-8)}`;
    const data = { ...input, publicResumeId: input.publicResumeId === '' ? null : input.publicResumeId };

    const updated = await prisma.publicProfile.upsert({
      where: { userId: ctx.user.id },
      update: { ...data, username },
      create: {
        userId: ctx.user.id,
        username: username || fallbackSlug,
        ...data,
      },
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

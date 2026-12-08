import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { slugifyUsername } from '@/utils/format';

const portfolioPatchSchema = z.object({
  username: z.string().trim().min(3).max(40).optional(),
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
    const input = portfolioPatchSchema.parse(await request.json());
    const fallbackSlug = slugifyUsername(ctx.user.name || ctx.user.email.split('@')[0]) || `user-${ctx.user.id.slice(-6)}`;
    const nextUsername = input.username ? slugifyUsername(input.username) : fallbackSlug;

    const updated = await prisma.publicProfile.upsert({
      where: { userId: ctx.user.id },
      update: {
        ...(input.username ? { username: nextUsername } : {}),
        ...(typeof input.isEnabled === 'boolean' ? { isEnabled: input.isEnabled } : {}),
        ...(input.headline !== undefined ? { headline: input.headline } : {}),
        ...(input.intro !== undefined ? { intro: input.intro } : {}),
        ...(typeof input.showEducation === 'boolean' ? { showEducation: input.showEducation } : {}),
        ...(typeof input.showSkills === 'boolean' ? { showSkills: input.showSkills } : {}),
        ...(typeof input.showProjects === 'boolean' ? { showProjects: input.showProjects } : {}),
        ...(typeof input.showGithub === 'boolean' ? { showGithub: input.showGithub } : {}),
        ...(typeof input.showCodingStats === 'boolean' ? { showCodingStats: input.showCodingStats } : {}),
        ...(typeof input.showCertifications === 'boolean' ? { showCertifications: input.showCertifications } : {}),
        ...(typeof input.showLinkedin === 'boolean' ? { showLinkedin: input.showLinkedin } : {}),
        ...(typeof input.showPublicResume === 'boolean' ? { showPublicResume: input.showPublicResume } : {}),
        ...(input.publicResumeId !== undefined ? { publicResumeId: input.publicResumeId || null } : {}),
      },
      create: {
        userId: ctx.user.id,
        username: nextUsername,
        isEnabled: Boolean(input.isEnabled),
        headline: input.headline || null,
        intro: input.intro || null,
      },
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

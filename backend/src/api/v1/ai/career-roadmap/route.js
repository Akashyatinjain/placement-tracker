import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { generateCareerRoadmap } from '@placepilot/backend/server/services/roadmap';
import { CAREER_TRACKS } from '@placepilot/backend/constants';

const createSchema = z.object({
  targetRole: z.string().trim().min(2).max(120),
  durationDays: z.coerce.number().int().refine((v) => [30, 60, 90].includes(v), {
    message: 'Duration must be 30, 60, or 90 days',
  }),
  hoursPerWeek: z.coerce.number().int().min(3).max(60).default(15),
});

const patchSchema = z.object({
  milestoneId: z.string().min(1),
  isCompleted: z.boolean().optional(),
  title: z.string().trim().min(2).max(200).optional(),
  dsaGoal: z.string().max(300).optional(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'roadmap-read' });
    const roadmaps = await prisma.careerRoadmap.findMany({
      where: { userId: ctx.user.id },
      orderBy: { createdAt: 'desc' },
      include: { milestones: { orderBy: { weekNumber: 'asc' } } },
    });
    return apiSuccess({ roadmaps, tracks: CAREER_TRACKS });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'roadmap-write' });
    const input = createSchema.parse(await readJson(request));
    const roadmap = await generateCareerRoadmap({
      userId: ctx.user.id,
      targetRole: input.targetRole,
      durationDays: input.durationDays,
      hoursPerWeek: input.hoursPerWeek,
    });
    return apiSuccess(roadmap, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'roadmap-patch' });
    const body = patchSchema.parse(await readJson(request));
    const milestone = await prisma.roadmapMilestone.findUnique({
      where: { id: body.milestoneId },
      include: { roadmap: { select: { userId: true } } },
    });
    if (!milestone) throw new NotFoundError('Milestone not found');
    assertOwnership(milestone.roadmap, ctx.user.id, 'Roadmap milestone');

    const updated = await prisma.roadmapMilestone.update({
      where: { id: body.milestoneId },
      data: {
        ...(typeof body.isCompleted === 'boolean' ? { isCompleted: body.isCompleted } : {}),
        ...(body.title ? { title: body.title } : {}),
        ...(body.dsaGoal !== undefined ? { dsaGoal: body.dsaGoal } : {}),
      },
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

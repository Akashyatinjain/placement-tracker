import { z } from 'zod';
import { readJson } from '@placepilot/backend/lib/request-body';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, AppError, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { getAvailableAiProvider } from '@placepilot/backend/server/integrations/ai-provider';
import {
  addCustomRoadmapMilestone,
  buildTrackOverviewList,
  generateCareerRoadmap,
  getUserOwnedSkills,
  syncMilestoneToTasks,
  updateCareerRoadmapPlan,
} from '@placepilot/backend/server/services/roadmap';

const generateSchema = z.object({
  action: z.literal('GENERATE').optional(),
  targetRole: z.string().trim().min(2).max(120),
  durationDays: z.coerce.number().int().refine((v) => [30, 60, 90].includes(v), {
    message: 'Duration must be 30, 60, or 90 days',
  }),
  hoursPerWeek: z.coerce.number().int().min(3).max(60).default(15),
  useAi: z.boolean().optional().default(false),
});

const addMilestoneSchema = z.object({
  action: z.literal('ADD_MILESTONE'),
  roadmapId: z.string().min(1),
  weekNumber: z.coerce.number().int().min(1).max(24),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  topics: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
  projects: z.array(z.string().trim().min(1).max(200)).max(5).default([]),
  dsaGoal: z.string().trim().max(300).optional().nullable(),
});

const syncTasksSchema = z.object({
  action: z.literal('SYNC_TO_TASKS'),
  milestoneId: z.string().min(1),
});

const patchMilestoneSchema = z.object({
  milestoneId: z.string().min(1),
  isCompleted: z.boolean().optional(),
  weekNumber: z.coerce.number().int().min(1).max(24).optional(),
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  topics: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
  projects: z.array(z.string().trim().min(1).max(200)).max(5).optional(),
  dsaGoal: z.string().trim().max(300).optional().nullable(),
});

const patchRoadmapSchema = z.object({
  roadmapId: z.string().min(1),
  hoursPerWeek: z.coerce.number().int().min(3).max(60).optional(),
  isActive: z.boolean().optional(),
  refreshSkillGap: z.boolean().optional(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'roadmap-read' });
    const [roadmaps, skillSnapshot] = await Promise.all([
      prisma.careerRoadmap.findMany({
        where: { userId: ctx.user.id },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
        include: { milestones: { orderBy: [{ weekNumber: 'asc' }, { sortOrder: 'asc' }] } },
      }),
      getUserOwnedSkills(ctx.user.id),
    ]);

    return apiSuccess({
      roadmaps,
      tracks: buildTrackOverviewList(skillSnapshot.ownedSet),
      ownedSkills: skillSnapshot.ownedList,
      aiAvailable: Boolean(getAvailableAiProvider()),
      aiConsent: Boolean(ctx.user.preferences?.aiDataConsent),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'roadmap-write' });
    const raw = await readJson(request);

    if (raw?.action === 'ADD_MILESTONE') {
      const input = addMilestoneSchema.parse(raw);
      const milestone = await addCustomRoadmapMilestone({
        userId: ctx.user.id,
        roadmapId: input.roadmapId,
        input,
      });
      return apiSuccess(milestone, undefined, 201);
    }

    if (raw?.action === 'SYNC_TO_TASKS') {
      const input = syncTasksSchema.parse(raw);
      const result = await syncMilestoneToTasks({
        userId: ctx.user.id,
        milestoneId: input.milestoneId,
      });
      return apiSuccess(result, undefined, 201);
    }

    const input = generateSchema.parse(raw);
    const roadmap = await generateCareerRoadmap({
      userId: ctx.user.id,
      targetRole: input.targetRole,
      durationDays: input.durationDays,
      hoursPerWeek: input.hoursPerWeek,
      useAi: input.useAi,
    });
    return apiSuccess(roadmap, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'roadmap-patch' });
    const raw = await readJson(request);

    if (raw?.roadmapId && !raw?.milestoneId) {
      const body = patchRoadmapSchema.parse(raw);
      const updated = await updateCareerRoadmapPlan({
        userId: ctx.user.id,
        roadmapId: body.roadmapId,
        hoursPerWeek: body.hoursPerWeek,
        isActive: body.isActive,
        refreshSkillGap: body.refreshSkillGap,
      });
      return apiSuccess(updated);
    }

    const body = patchMilestoneSchema.parse(raw);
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
        ...(typeof body.weekNumber === 'number' ? { weekNumber: body.weekNumber } : {}),
        ...(body.title ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(Array.isArray(body.topics) ? { topics: body.topics } : {}),
        ...(Array.isArray(body.projects) ? { projects: body.projects } : {}),
        ...(body.dsaGoal !== undefined ? { dsaGoal: body.dsaGoal } : {}),
      },
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'roadmap-del' });
    const url = new URL(request.url);
    const roadmapId = url.searchParams.get('id');
    const milestoneId = url.searchParams.get('milestoneId');

    if (milestoneId) {
      const milestone = await prisma.roadmapMilestone.findUnique({
        where: { id: milestoneId },
        include: { roadmap: { select: { userId: true } } },
      });
      if (!milestone) throw new NotFoundError('Milestone not found');
      assertOwnership(milestone.roadmap, ctx.user.id, 'Roadmap milestone');

      await prisma.roadmapMilestone.delete({ where: { id: milestoneId } });
      return apiSuccess({ deleted: true, milestoneId });
    }

    if (!roadmapId) {
      throw new AppError('Specify roadmap id or milestoneId to delete', 400, 'BAD_REQUEST');
    }

    const roadmap = await prisma.careerRoadmap.findUnique({
      where: { id: roadmapId },
      select: { id: true, userId: true, isActive: true },
    });
    if (!roadmap) throw new NotFoundError('Career roadmap not found');
    assertOwnership(roadmap, ctx.user.id, 'Career roadmap');

    await prisma.$transaction(async (tx) => {
      await tx.careerRoadmap.delete({ where: { id: roadmapId } });
      if (roadmap.isActive) {
        const nextRoadmap = await tx.careerRoadmap.findFirst({
          where: { userId: ctx.user.id },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        if (nextRoadmap) {
          await tx.careerRoadmap.update({
            where: { id: nextRoadmap.id },
            data: { isActive: true },
          });
        }
      }
    });

    return apiSuccess({ deleted: true, roadmapId });
  } catch (error) {
    return handleApiError(error);
  }
}

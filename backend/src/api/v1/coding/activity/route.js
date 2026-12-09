import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { CODING_PLATFORMS } from '@placepilot/backend/constants';

const activitySchema = z.object({
  platform: z.enum(CODING_PLATFORMS.map((p) => p.id)),
  activityDate: z.string(),
  problemsSolved: z.coerce.number().int().min(0).max(100),
  notes: z.string().max(400).optional(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'coding-activity-read' });
    const items = await prisma.codingActivity.findMany({
      where: { userId: ctx.user.id },
      orderBy: { activityDate: 'desc' },
      take: 90,
    });
    return apiSuccess(items);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'coding-activity-write' });
    const input = activitySchema.parse(await readJson(request));
    const normalizedDate = new Date(`${input.activityDate.slice(0, 10)}T00:00:00.000Z`);

    const row = await prisma.codingActivity.upsert({
      where: {
        userId_platform_activityDate: {
          userId: ctx.user.id,
          platform: input.platform,
          activityDate: normalizedDate,
        },
      },
      update: {
        problemsSolved: input.problemsSolved,
        notes: input.notes || null,
        dataOrigin: 'MANUAL',
      },
      create: {
        userId: ctx.user.id,
        platform: input.platform,
        activityDate: normalizedDate,
        problemsSolved: input.problemsSolved,
        notes: input.notes || null,
        dataOrigin: 'MANUAL',
      },
    });
    return apiSuccess(row, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

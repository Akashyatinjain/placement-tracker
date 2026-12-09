import { readJson } from '@placepilot/backend/lib/request-body';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { codingProfileSchema } from '@placepilot/backend/server/validators/career';
import { CODING_PLATFORMS } from '@placepilot/backend/constants';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'coding-profiles-read' });
    const profiles = await prisma.codingProfile.findMany({
      where: { userId: ctx.user.id },
      include: { statistics: true },
      orderBy: { createdAt: 'asc' },
    });
    return apiSuccess({ profiles, supportedPlatforms: CODING_PLATFORMS });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'coding-profiles-write' });
    const input = codingProfileSchema.parse(await readJson(request));
    const meta = CODING_PLATFORMS.find((p) => p.id === input.platform);
    const defaultUrl = meta ? `${meta.baseUrl}${encodeURIComponent(input.username)}` : null;

    const profile = await prisma.codingProfile.upsert({
      where: { userId_platform: { userId: ctx.user.id, platform: input.platform } },
      update: {
        username: input.username,
        profileUrl: input.profileUrl || defaultUrl,
        syncStatus: 'MANUAL_PROFILE',
        dataOrigin: 'MANUAL',
        lastError: null,
      },
      create: {
        userId: ctx.user.id,
        platform: input.platform,
        username: input.username,
        profileUrl: input.profileUrl || defaultUrl,
        syncStatus: 'MANUAL_PROFILE',
        dataOrigin: 'MANUAL',
      },
    });

    const stats = await prisma.codingStatistics.upsert({
      where: { codingProfileId: profile.id },
      update: {
        totalSolved: input.totalSolved,
        easySolved: input.easySolved,
        mediumSolved: input.mediumSolved,
        hardSolved: input.hardSolved,
        contestRating: input.contestRating ?? null,
        contestsAttended: input.contestsAttended,
        currentStreak: input.currentStreak,
        dataOrigin: 'MANUAL',
      },
      create: {
        codingProfileId: profile.id,
        totalSolved: input.totalSolved,
        easySolved: input.easySolved,
        mediumSolved: input.mediumSolved,
        hardSolved: input.hardSolved,
        contestRating: input.contestRating ?? null,
        contestsAttended: input.contestsAttended,
        currentStreak: input.currentStreak,
        dataOrigin: 'MANUAL',
      },
    });

    return apiSuccess({ profile, statistics: stats }, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

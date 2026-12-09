import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'coding-stats' });
    const [profiles, activities, dsaProgress] = await Promise.all([
      prisma.codingProfile.findMany({
        where: { userId: ctx.user.id },
        include: { statistics: true },
      }),
      prisma.codingActivity.findMany({
        where: { userId: ctx.user.id },
        orderBy: { activityDate: 'desc' },
        take: 60,
      }),
      prisma.problemProgress.findMany({
        where: { userId: ctx.user.id },
        include: { problem: { select: { difficulty: true, topic: true } } },
      }),
    ]);

    const totals = profiles.reduce(
      (acc, p) => {
        const s = p.statistics;
        if (!s) return acc;
        acc.totalSolved += s.totalSolved || 0;
        acc.easySolved += s.easySolved || 0;
        acc.mediumSolved += s.mediumSolved || 0;
        acc.hardSolved += s.hardSolved || 0;
        acc.contestsAttended += s.contestsAttended || 0;
        acc.maxStreak = Math.max(acc.maxStreak, s.currentStreak || 0);
        return acc;
      },
      { totalSolved: 0, easySolved: 0, mediumSolved: 0, hardSolved: 0, contestsAttended: 0, maxStreak: 0 }
    );

    const dsaSolved = dsaProgress.filter((p) => p.status === 'SOLVED').length;
    return apiSuccess({
      totals,
      dsaSolved,
      profiles,
      activities,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError, AppError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { syncCodeforcesProfile } from '@placepilot/backend/server/integrations/providers';

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'coding-sync' });
    const { id } = await params;

    const profile = await prisma.codingProfile.findUnique({ where: { id } });
    if (!profile) throw new NotFoundError('Coding profile not found');
    assertOwnership(profile, ctx.user.id, 'Coding profile');

    if (profile.platform !== 'CODEFORCES') {
      return apiSuccess({
        profile,
        synced: false,
        reason: `${profile.platform} does not expose an authorized public sync API. Statistics remain explicitly labeled as Manually Entered.`,
      });
    }

    try {
      const synced = await syncCodeforcesProfile(profile.username);
      const snapshot = {
        totalSolved: synced.totalSolved,
        easySolved: synced.easySolved,
        mediumSolved: synced.mediumSolved,
        hardSolved: synced.hardSolved,
        contestRating: synced.contestRating,
        dataOrigin: 'SYNCED',
      };
      const todayUtc = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
      const prevStats = await prisma.codingStatistics.findUnique({
        where: { codingProfileId: profile.id },
        select: { totalSolved: true },
      });
      const newlySolvedDelta = Math.max(0, (synced.totalSolved || 0) - (prevStats?.totalSolved || 0));

      const [updated, stats] = await prisma.$transaction([
        prisma.codingProfile.update({
          where: { id: profile.id, username: profile.username },
          data: {
            syncStatus: 'CONNECTED',
            dataOrigin: 'SYNCED',
            lastSyncedAt: new Date(),
            lastError: null,
            profileUrl: synced.profileUrl,
          },
        }),
        prisma.codingStatistics.upsert({
          where: { codingProfileId: profile.id },
          update: snapshot,
          create: { ...snapshot, codingProfileId: profile.id },
        }),
        ...(newlySolvedDelta > 0
          ? [
              prisma.codingActivity.upsert({
                where: {
                  userId_platform_activityDate: {
                    userId: ctx.user.id,
                    platform: 'CODEFORCES',
                    activityDate: todayUtc,
                  },
                },
                update: { problemsSolved: { increment: newlySolvedDelta }, dataOrigin: 'SYNCED' },
                create: {
                  userId: ctx.user.id,
                  platform: 'CODEFORCES',
                  activityDate: todayUtc,
                  problemsSolved: newlySolvedDelta,
                  notes: 'Codeforces official API sync snapshot delta',
                  dataOrigin: 'SYNCED',
                },
              }),
            ]
          : []),
      ]);
      return apiSuccess({ profile: updated, statistics: stats, synced: true, newlySolvedDelta });
    } catch (err) {
      const failure = err instanceof AppError ? err : new AppError('Synchronization failed', 502, 'SYNC_FAILED');
      await prisma.codingProfile.updateMany({
        where: { id: profile.id, username: profile.username },
        data: {
          syncStatus: 'SYNC_FAILED',
          lastError: failure.message,
        },
      });
      throw failure;
    }
  } catch (error) {
    return handleApiError(error);
  }
}

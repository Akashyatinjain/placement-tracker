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
      const updated = await prisma.codingProfile.update({
        where: { id: profile.id },
        data: {
          syncStatus: 'CONNECTED',
          dataOrigin: 'SYNCED',
          lastSyncedAt: new Date(),
          lastError: null,
          profileUrl: synced.profileUrl,
        },
      });
      const stats = await prisma.codingStatistics.upsert({
        where: { codingProfileId: profile.id },
        update: {
          totalSolved: synced.totalSolved,
          easySolved: synced.easySolved,
          mediumSolved: synced.mediumSolved,
          hardSolved: synced.hardSolved,
          contestRating: synced.contestRating,
          dataOrigin: 'SYNCED',
        },
        create: {
          codingProfileId: profile.id,
          totalSolved: synced.totalSolved,
          easySolved: synced.easySolved,
          mediumSolved: synced.mediumSolved,
          hardSolved: synced.hardSolved,
          contestRating: synced.contestRating,
          dataOrigin: 'SYNCED',
        },
      });
      return apiSuccess({ profile: updated, statistics: stats, synced: true });
    } catch (err) {
      await prisma.codingProfile.update({
        where: { id: profile.id },
        data: {
          syncStatus: 'SYNC_FAILED',
          lastError: err.message,
        },
      });
      if (err instanceof AppError) throw err;
      throw new AppError('Synchronization failed', 502, 'SYNC_FAILED');
    }
  } catch (error) {
    return handleApiError(error);
  }
}

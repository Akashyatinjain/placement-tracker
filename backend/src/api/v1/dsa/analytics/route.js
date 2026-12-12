import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { getDsaOverviewData } from '@placepilot/backend/server/services/dsa';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-analytics', includeWorkspace: false });
    const overview = await getDsaOverviewData(ctx.user.id);
    return apiSuccess({
      summary: overview.summary,
      analytics: overview.analytics,
      topicStats: overview.topicStats,
      steps: overview.steps,
      platformSnapshots: overview.platformSnapshots,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

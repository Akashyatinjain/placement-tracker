import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { getDsaOverviewData } from '@placepilot/backend/server/services/dsa';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-readiness', includeWorkspace: false });
    const overview = await getDsaOverviewData(ctx.user.id);
    return apiSuccess({
      summary: overview.summary,
      readiness: overview.readiness,
      recommendations: overview.recommendations,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

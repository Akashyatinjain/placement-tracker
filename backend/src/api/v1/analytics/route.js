import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { computeAnalyticsOverview } from '@placepilot/backend/server/services/analytics';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'analytics-read' });
    const url = new URL(request.url);
    const filters = {
      from: url.searchParams.get('from') || undefined,
      to: url.searchParams.get('to') || undefined,
      company: url.searchParams.get('company') || undefined,
      status: url.searchParams.get('status') || undefined,
      employmentType: url.searchParams.get('employmentType') || undefined,
      jobSource: url.searchParams.get('jobSource') || undefined,
    };
    const overview = await computeAnalyticsOverview(ctx.user.id, filters);
    return apiSuccess(overview);
  } catch (error) {
    return handleApiError(error);
  }
}

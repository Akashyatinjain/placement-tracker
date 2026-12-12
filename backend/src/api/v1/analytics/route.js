import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { computeAnalyticsOverview } from '@placepilot/backend/server/services/analytics';
import { dashboardSections } from '@placepilot/backend/server/services/dashboard';
import { requestTiming } from '@placepilot/backend/server/services/server-timing';
import { z } from 'zod';

export async function GET(request) {
  const timing = requestTiming();
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'analytics-read', includeWorkspace: false });
    timing.mark('auth');
    const url = new URL(request.url);
    const section = z.enum(Object.keys(dashboardSections)).nullable().parse(url.searchParams.get('section'));
    const report = url.searchParams.get('view') === 'report';
    if (section) {
      const data = await dashboardSections[section](ctx.user.id, section);
      timing.mark('data');
      return timing.response(apiSuccess(data));
    }
    const filters = {
      from: url.searchParams.get('from') || undefined,
      to: url.searchParams.get('to') || undefined,
      company: url.searchParams.get('company') || undefined,
      status: url.searchParams.get('status') || undefined,
      employmentType: url.searchParams.get('employmentType') || undefined,
      jobSource: url.searchParams.get('jobSource') || undefined,
    };
    const overview = await computeAnalyticsOverview(ctx.user.id, filters, { includeWidgets: !report });
    timing.mark('data');
    return timing.response(apiSuccess(overview));
  } catch (error) {
    return handleApiError(error);
  }
}

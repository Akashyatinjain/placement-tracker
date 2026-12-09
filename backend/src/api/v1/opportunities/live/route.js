import { z } from 'zod';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { searchLiveJobs } from '@placepilot/backend/server/integrations/job-boards';

const filters = z.object({
  search: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
  earlyCareer: z.enum(['true', 'false']).optional(),
});

export async function GET(request, { keepAlive } = {}) {
  try {
    await requireApiSession(request, { ratePrefix: 'live-job-boards', rateLimit: 30 });
    const input = filters.parse(Object.fromEntries(new URL(request.url).searchParams));
    return apiSuccess(await searchLiveJobs({ ...input, earlyCareer: input.earlyCareer === 'true' }, keepAlive));
  } catch (error) {
    return handleApiError(error);
  }
}

import { readJson } from '@placepilot/backend/lib/request-body';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { dsaRevisionRateSchema } from '@placepilot/backend/server/validators/career';
import {
  getRevisionOverview,
  recordRevisionRating,
} from '@placepilot/backend/server/services/dsa-revisions';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-revisions-read', includeWorkspace: false });
    const data = await getRevisionOverview(ctx.user.id);
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-revisions-write' });
    const input = dsaRevisionRateSchema.parse(await readJson(request));
    const result = await recordRevisionRating(ctx.user.id, input);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}

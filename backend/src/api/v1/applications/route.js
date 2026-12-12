import { readJson } from '@placepilot/backend/lib/request-body';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import {
  listApplications,
  createApplication,
  bulkUpdateApplications,
} from '@placepilot/backend/server/services/applications';
import {
  createApplicationSchema,
  bulkApplicationActionSchema,
} from '@placepilot/backend/server/validators/applications';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'apps-read', includeWorkspace: false });
    const url = new URL(request.url);
    const query = Object.fromEntries(url.searchParams.entries());
    const result = await listApplications(ctx.user.id, query);
    return apiSuccess(result.items, result.pagination);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'apps-write' });
    const input = createApplicationSchema.parse(await readJson(request));
    const app = await createApplication(ctx.user.id, input);
    return apiSuccess(app, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'apps-bulk' });
    const input = bulkApplicationActionSchema.parse(await readJson(request));
    const result = await bulkUpdateApplications(ctx.user.id, input);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}

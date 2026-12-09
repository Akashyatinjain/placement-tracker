import { readJson } from '@placepilot/backend/lib/request-body';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import {
  getApplicationDetail,
  updateApplication,
  deleteApplication,
} from '@placepilot/backend/server/services/applications';
import { updateApplicationSchema } from '@placepilot/backend/server/validators/applications';

export async function GET(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'app-detail' });
    const { id } = await params;
    const app = await getApplicationDetail(ctx.user.id, id);
    return apiSuccess(app);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'app-update' });
    const { id } = await params;
    const input = updateApplicationSchema.parse(await readJson(request));
    const updated = await updateApplication(ctx.user.id, id, input);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'app-delete' });
    const { id } = await params;
    const result = await deleteApplication(ctx.user.id, id);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}

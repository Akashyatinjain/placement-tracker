import { readJson } from '@placepilot/backend/lib/request-body';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { dsaNoteUpdateSchema } from '@placepilot/backend/server/validators/career';
import {
  deleteOwnedCustomProblem,
  getDsaProblemDetail,
  updateProblemNotes,
} from '@placepilot/backend/server/services/dsa';

export async function GET(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-problem-detail', includeWorkspace: false });
    const { id } = await params;
    const detail = await getDsaProblemDetail(ctx.user.id, id);
    return apiSuccess(detail);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-problem-notes' });
    const { id } = await params;
    const input = dsaNoteUpdateSchema.parse(await readJson(request));
    const updated = await updateProblemNotes(ctx.user.id, id, input);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-problem-delete' });
    const { id } = await params;
    const res = await deleteOwnedCustomProblem(ctx.user.id, id);
    return apiSuccess(res);
  } catch (error) {
    return handleApiError(error);
  }
}

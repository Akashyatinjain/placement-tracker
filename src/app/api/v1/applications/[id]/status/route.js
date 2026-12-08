import { readJson } from '@/lib/request-body';
import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { changeApplicationStatus } from '@/server/services/applications';
import { changeApplicationStatusSchema } from '@/server/validators/applications';

export async function PATCH(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'app-status' });
    const { id } = await params;
    const input = changeApplicationStatusSchema.parse(await readJson(request));
    const updated = await changeApplicationStatus(ctx.user.id, id, input);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

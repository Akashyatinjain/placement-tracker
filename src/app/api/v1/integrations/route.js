import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { listUserIntegrations } from '@/server/integrations/providers';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'integrations-read' });
    const items = await listUserIntegrations(ctx.user.id);
    return apiSuccess(items);
  } catch (error) {
    return handleApiError(error);
  }
}

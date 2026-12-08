import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { disconnectIntegration } from '@/server/integrations/providers';

export async function DELETE(request, { params }) {
  try {
    const ctx = await requireApiSession(request, {
      ratePrefix: 'integrations-disconnect',
      recentAuthMinutes: 15,
    });
    const { provider } = await params;
    const result = await disconnectIntegration(ctx.user.id, provider);
    return apiSuccess(result);
  } catch (error) {
    return handleApiError(error);
  }
}

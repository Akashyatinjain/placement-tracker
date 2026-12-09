import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { disconnectIntegration } from '@placepilot/backend/server/integrations/providers';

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

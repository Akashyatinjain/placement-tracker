import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { connectOrSyncIntegration } from '@/server/integrations/providers';

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'integrations-sync' });
    const { provider } = await params;
    const body = await request.json().catch(() => ({}));
    const existing = await prisma.connectedIntegration.findUnique({
      where: { userId_provider: { userId: ctx.user.id, provider } },
    });

    const record = await connectOrSyncIntegration(ctx.user.id, provider, {
      username: body.username || existing?.externalUsername,
      profileUrl: body.profileUrl || existing?.profileUrl,
    });
    return apiSuccess(record);
  } catch (error) {
    return handleApiError(error);
  }
}

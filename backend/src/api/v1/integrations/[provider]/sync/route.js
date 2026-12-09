import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { connectOrSyncIntegration } from '@placepilot/backend/server/integrations/providers';

const syncSchema = z.object({
  username: z.string().trim().max(100).optional(),
  profileUrl: z.string().trim().max(2048).optional(),
});

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'integrations-sync' });
    const { provider } = await params;
    const body = syncSchema.parse(await readJson(request, { optional: true }));
    const existing = await prisma.connectedIntegration.findUnique({
      where: { userId_provider: { userId: ctx.user.id, provider } },
      select: { externalUsername: true, profileUrl: true },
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

import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { connectOrSyncIntegration } from '@placepilot/backend/server/integrations/providers';
import { INTEGRATION_STATES } from '@placepilot/backend/constants';
import { getProviderCapabilities } from '@placepilot/backend/config/env';
import { inngest } from '@placepilot/backend/jobs/inngest';

const syncSchema = z.object({
  username: z.string().trim().max(100).optional(),
  profileUrl: z.string().trim().max(2048).optional(),
  background: z.boolean().optional(),
});

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'integrations-sync' });
    const { provider } = await params;
    const body = syncSchema.parse(await readJson(request, { optional: true }));
    const existing = await prisma.connectedIntegration.findUnique({
      where: { userId_provider: { userId: ctx.user.id, provider } },
      select: { id: true, status: true, updatedAt: true, externalUsername: true, profileUrl: true },
    });

    const payload = {
      username: body.username || existing?.externalUsername,
      profileUrl: body.profileUrl || existing?.profileUrl,
    };
    const linked = existing && [INTEGRATION_STATES.CONNECTED, INTEGRATION_STATES.MANUAL_PROFILE, INTEGRATION_STATES.SYNC_FAILED]
      .includes(existing.status);
    if (provider === 'github' && body.background && getProviderCapabilities().inngest &&
        linked && payload.username && payload.username === existing.externalUsername) {
      await inngest.send({
        name: 'placepilot/integration.sync',
        id: `github-refresh:${existing.id}:${Math.floor(Date.now() / 60_000)}`,
        data: { userId: ctx.user.id, provider, integrationId: existing.id, version: existing.updatedAt.toISOString() },
      });
      return apiSuccess({ queued: true }, undefined, 202);
    }
    const record = await connectOrSyncIntegration(ctx.user.id, provider, payload);
    return apiSuccess(record);
  } catch (error) {
    return handleApiError(error);
  }
}

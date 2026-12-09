import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { connectOrSyncIntegration, fetchGitHubRepoReadme } from '@placepilot/backend/server/integrations/providers';

const connectSchema = z.object({
  username: z.string().trim().max(100).optional(),
  profileUrl: z.string().trim().max(2048).optional(),
  accessToken: z.string().trim().min(1).max(8192).optional(),
  readmeRepo: z.string().trim().max(220).optional(),
  privateAccessOptIn: z.boolean().optional(),
});

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'integrations-connect' });
    const { provider } = await params;
    const body = connectSchema.parse(await readJson(request, { optional: true }));

    if (provider === 'github' && body.readmeRepo) {
      const readme = await fetchGitHubRepoReadme(body.readmeRepo);
      return apiSuccess(readme);
    }

    const record = await connectOrSyncIntegration(ctx.user.id, provider, body);
    return apiSuccess(record);
  } catch (error) {
    return handleApiError(error);
  }
}

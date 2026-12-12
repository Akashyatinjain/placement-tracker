import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { AppError, apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { connectOrSyncIntegration, fetchGitHubRepoReadme } from '@placepilot/backend/server/integrations/providers';
import { createGitHubAuthorization } from '@placepilot/backend/server/integrations/oauth';

export async function GET(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'integrations-oauth-start', rateLimit: 10 });
    const { provider } = await params;
    if (provider !== 'github') {
      throw new AppError('OAuth connection is not supported for this provider.', 404, 'PROVIDER_NOT_FOUND');
    }

    const authorization = createGitHubAuthorization(ctx.user.id);
    return new Response(null, {
      status: 302,
      headers: {
        Location: authorization.authorizationUrl,
        'Set-Cookie': authorization.cookie,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const connectSchema = z.object({
  username: z.string().trim().max(100).optional(),
  profileUrl: z.string().trim().max(2048).optional(),
  readmeRepo: z.string().trim().max(220).optional(),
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

import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { connectOrSyncIntegration, fetchGitHubRepoReadme } from '@/server/integrations/providers';

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'integrations-connect' });
    const { provider } = await params;
    const body = await request.json().catch(() => ({}));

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

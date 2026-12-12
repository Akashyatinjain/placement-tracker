import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { getDsaCurriculumProblems } from '@placepilot/backend/server/services/dsa';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-curriculum-read', includeWorkspace: false });
    const { searchParams } = new URL(request.url);
    const data = await getDsaCurriculumProblems(ctx.user.id, {
      stepNumber: searchParams.get('step'),
      topic: searchParams.get('topic'),
      difficulty: searchParams.get('difficulty'),
      status: searchParams.get('status'),
      platform: searchParams.get('platform'),
      bookmarked: searchParams.get('bookmarked') === 'true',
      customOnly: searchParams.get('customOnly') === 'true',
      search: searchParams.get('search') || '',
      sortBy: searchParams.get('sortBy') || 'order',
      page: Number(searchParams.get('page') || 1),
      pageSize: Number(searchParams.get('pageSize') || 60),
    });
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}

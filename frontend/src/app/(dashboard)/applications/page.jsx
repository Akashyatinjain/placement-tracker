import { headers } from 'next/headers';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { enforceRateLimit } from '@placepilot/backend/lib/rate-limit';
import { listApplications } from '@placepilot/backend/server/services/applications';
import { ApplicationsWorkspace } from '@/features/applications/applications-workspace';
import { applicationQuery } from '@/features/applications/application-query';
import { requirePageSession } from '@/lib/page-session';
import { createWorkspaceQueryClient } from '@/lib/workspace-query-client';

export const metadata = {
  title: 'Applications',
};

export default async function ApplicationsPage({ searchParams }) {
  const [params, requestHeaders] = await Promise.all([searchParams, headers()]);
  const newApplication = params.new === '1';
  let state;
  if (!requestHeaders.has('rsc')) {
    const { user } = await requirePageSession();
    const allowed = await enforceRateLimit({
      prefix: 'apps-read',
      identifier: user.id,
      limit: 120,
      windowSeconds: 60,
    }).then(() => true, () => false);
    if (allowed) {
      const queryClient = createWorkspaceQueryClient(user.id);
      await queryClient.prefetchQuery({
        ...applicationQuery(),
        queryFn: async () => {
          const { items, pagination } = await listApplications(user.id, { view: 'workspace' });
          return { success: true, data: items, meta: pagination };
        },
      });
      state = dehydrate(queryClient);
    }
  }
  return (
    <HydrationBoundary state={state}>
      <ApplicationsWorkspace key={String(newApplication)} newApplication={newApplication} />
    </HydrationBoundary>
  );
}

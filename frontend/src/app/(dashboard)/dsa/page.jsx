import { headers } from 'next/headers';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { getDsaOverviewData } from '@placepilot/backend/server/services/dsa';
import { enforceRateLimit } from '@placepilot/backend/lib/rate-limit';
import { requirePageSession } from '@/lib/page-session';
import { createWorkspaceQueryClient } from '@/lib/workspace-query-client';
import { DsaWorkspace } from '@/features/dsa/dsa-workspace';
import { dsaOverviewQuery } from '@/features/dsa/dsa-queries';

export const metadata = {
  title: 'DSA A-to-Z Tracker',
};

async function prefetchDsaWorkspace(user) {
  try {
    const allowed = await enforceRateLimit({
      prefix: 'dsa-page',
      identifier: user.id,
      limit: 120,
      windowSeconds: 60,
    }).then(() => true, () => false);
    if (!allowed) return undefined;

    const queryClient = createWorkspaceQueryClient(user.id);
    await queryClient.prefetchQuery({
      ...dsaOverviewQuery,
      queryFn: () => getDsaOverviewData(user.id, user.preferences.timezone),
    });
    return dehydrate(queryClient);
  } catch {
    return undefined;
  }
}

export default async function DsaTrackerPage() {
  const [{ user }, requestHeaders] = await Promise.all([requirePageSession(), headers()]);
  const isSoftNav = requestHeaders.has('rsc');
  const dehydratedState = isSoftNav ? undefined : await prefetchDsaWorkspace(user);

  return (
    <HydrationBoundary state={dehydratedState}>
      <DsaWorkspace />
    </HydrationBoundary>
  );
}

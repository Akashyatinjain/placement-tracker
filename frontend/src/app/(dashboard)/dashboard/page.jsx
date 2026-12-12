import { Suspense } from 'react';
import { headers } from 'next/headers';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { dashboardSections } from '@placepilot/backend/server/services/dashboard';
import { getDashboardOpportunities } from '@placepilot/backend/server/services/opportunities';
import { enforceRateLimit } from '@placepilot/backend/lib/rate-limit';
import { requirePageSession } from '@/lib/page-session';
import { createWorkspaceQueryClient } from '@/lib/workspace-query-client';
import { dashboardQuery, DEFAULT_WIDGET_VISIBILITY, summarySection } from '@/features/dashboard/dashboard-queries';
import {
  DashboardClient, DashboardSummary, DashboardPipeline, DashboardChartsSection,
  DashboardCoding, DashboardTasks, DashboardOpportunities, DashboardPlaceholder,
} from '@/features/dashboard/dashboard-client';

export const metadata = {
  title: 'Dashboard',
};

async function prefetchDashboardSection(userId, section, allowed) {
  if (!await allowed) return undefined;
  const queryClient = createWorkspaceQueryClient(userId);
  const load = section === 'opportunities' ? getDashboardOpportunities : dashboardSections[section];
  await queryClient.prefetchQuery({
    ...dashboardQuery(section),
    queryFn: () => load(userId, section),
  });
  return dehydrate(queryClient);
}

async function DashboardPrefetch({ state, children }) {
  return <HydrationBoundary state={await state}>{children}</HydrationBoundary>;
}

async function waitForCriticalData(state) {
  let deadline;
  try {
    return await Promise.race([
      state,
      new Promise((resolve) => { deadline = setTimeout(resolve, 80); }),
    ]);
  } finally {
    clearTimeout(deadline);
  }
}

export default async function DashboardPage() {
  const [{ user }, requestHeaders] = await Promise.all([requirePageSession(), headers()]);
  const widgets = { ...DEFAULT_WIDGET_VISIBILITY, ...user.preferences.dashboardWidgets };

  // Soft navigation can render from the browser's existing query cache immediately.
  const prefetch = !requestHeaders.has('rsc');
  const allowed = prefetch && enforceRateLimit({
    prefix: 'dashboard-page', identifier: user.id, limit: 120, windowSeconds: 60,
  }).then(() => true, () => false);
  const summary = summarySection(widgets);
  const summaryState = prefetch && prefetchDashboardSection(user.id, summary, allowed);
  const pipelineState = prefetch && widgets.pipelineAndInterviews && prefetchDashboardSection(user.id, 'pipeline', allowed);
  const opportunitiesState = prefetch && widgets.opportunities && prefetchDashboardSection(user.id, 'opportunities', allowed);
  // Let the KPIs render in the first HTML response when their query finishes quickly.
  const readySummary = summaryState ? await waitForCriticalData(summaryState) : undefined;

  function renderSection(section, visible, component, state) {
    if (!prefetch || !visible) return component;
    return (
      <Suspense fallback={<DashboardPlaceholder section={section} />}>
        <DashboardPrefetch state={state || prefetchDashboardSection(user.id, section, allowed)}>
          {component}
        </DashboardPrefetch>
      </Suspense>
    );
  }

  const sections = {
    summary: readySummary ? (
      <HydrationBoundary state={readySummary}><DashboardSummary /></HydrationBoundary>
    ) : renderSection(summary, true, <DashboardSummary />, summaryState),
    charts: renderSection('charts', widgets.charts, <DashboardChartsSection />),
    pipeline: renderSection('pipeline', widgets.pipelineAndInterviews, <DashboardPipeline />, pipelineState),
    coding: renderSection('coding', widgets.codingAndGithub, <DashboardCoding />),
    tasks: renderSection('tasks', widgets.tasksAndInsights, <DashboardTasks />),
    opportunities: renderSection('opportunities', widgets.opportunities, <DashboardOpportunities />, opportunitiesState),
  };
  return <DashboardClient user={{ name: user.name, preferences: user.preferences }} sections={sections} />;
}

import { fetchApiData } from '@/lib/api-query';

export const DEFAULT_WIDGET_VISIBILITY = {
  kpis: true,
  charts: true,
  pipelineAndInterviews: true,
  codingAndGithub: true,
  tasksAndInsights: true,
  opportunities: true,
};

export function summarySection(widgets) {
  if (widgets.kpis) return 'summary';
  return widgets.tasksAndInsights ? 'insights' : 'profile';
}

export function dashboardQuery(section) {
  const opportunities = section === 'opportunities';
  const critical = ['summary', 'profile', 'insights', 'pipeline'].includes(section);
  const path = opportunities ? '/api/v1/opportunities?view=dashboard' : `/api/v1/analytics?section=${section}`;
  return {
    queryKey: opportunities ? ['dashboard-opps'] : ['dashboard-analytics', section],
    queryFn: ({ signal }) => fetchApiData(path, { signal, priority: critical ? 'high' : 'low' }),
    staleTime: opportunities ? 120_000 : 45_000,
  };
}

export function invalidateDashboard(queryClient, ...sections) {
  return queryClient.invalidateQueries({
    queryKey: ['dashboard-analytics'],
    predicate: ({ queryKey }) => sections.includes(queryKey[1]) || queryKey[1] === 'full',
  });
}

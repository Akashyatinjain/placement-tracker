'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApiData } from '@/lib/api-query';
import { useDebouncedJobSearch } from '@/features/jobs/job-queries';
import dynamic from 'next/dynamic';
import { BarChart3, Download, Printer } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { APPLICATION_STATUSES, APPLICATION_STATUS_META } from '@placepilot/backend/constants';

const SourceEffectivenessChart = dynamic(() => import('./charts').then((module) => module.SourceEffectivenessChart), { ssr: false });
const SkillDemandChart = dynamic(() => import('./charts').then((module) => module.SkillDemandChart), { ssr: false });

export default function AnalyticsPage() {
  const [company, setCompany] = useState('');
  const [status, setStatus] = useState('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const companyFilter = useDebouncedJobSearch(company);

  const analyticsQuery = useQuery({
    queryKey: ['dashboard-analytics', 'full', companyFilter, status, from, to],
    queryFn: ({ signal }) => {
      const p = new URLSearchParams({ view: 'report' });
      if (companyFilter) p.set('company', companyFilter);
      if (status !== 'ALL') p.set('status', status);
      if (from) p.set('from', from);
      if (to) p.set('to', to);
      return fetchApiData(`/api/v1/analytics?${p}`, { signal });
    },
  });

  const data = analyticsQuery.data;
  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Placement Analytics & Reporting"
        description="Real-time metrics computed strictly from stored database records with transparent denominators."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Analytics' }]}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <a href="/api/v1/applications/export" download><Download className="h-4 w-4" /> Export CSV</a>
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print PDF Summary
            </Button>
          </>
        }
      />

      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-4">
        <Input placeholder="Filter by company..." value={company} onChange={(e) => setCompany(e.target.value)} />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            {APPLICATION_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>{APPLICATION_STATUS_META[st]?.label || st}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
      </div>

      {analyticsQuery.isPending ? <p role="status" className="text-sm text-slate-500">Loading analytics…</p> : null}
      {analyticsQuery.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 p-4 text-sm text-rose-700 dark:border-rose-900 dark:text-rose-300">
          <p>Could not load analytics. {analyticsQuery.error?.message}</p>
          <Button size="sm" variant="outline" disabled={analyticsQuery.isFetching} onClick={() => analyticsQuery.refetch()}>Retry</Button>
        </div>
      ) : null}
      {kpis ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Submitted Applications</p><p className="mt-1 font-mono text-2xl font-bold">{kpis.submittedApplications}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-slate-500">App → Interview Rate</p><p className="mt-1 font-mono text-2xl font-bold">{kpis.appToInterviewRate}%</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-slate-500">App → Offer Rate</p><p className="mt-1 font-mono text-2xl font-bold">{kpis.appToOfferRate}%</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Avg Response Time</p><p className="mt-1 font-mono text-2xl font-bold">{kpis.avgResponseDays !== null ? `${kpis.avgResponseDays}d` : '—'}</p></CardContent></Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Job Source Effectiveness</CardTitle><CardDescription>Interview conversion rate by application source</CardDescription></CardHeader>
              <CardContent className="h-64">
                {(data?.charts?.sourceEffectiveness || []).length === 0 ? (
                  <EmptyState icon={BarChart3} title="No source data yet" description="Submit applications to compare LinkedIn, Career Pages, and Referrals." />
                ) : (
                  <SourceEffectivenessChart data={data.charts.sourceEffectiveness} />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Skill Demand Across Applications</CardTitle><CardDescription>Most frequently requested skills in your pipeline</CardDescription></CardHeader>
              <CardContent className="h-64">
                {(data?.charts?.skillDemand || []).length === 0 ? (
                  <EmptyState icon={BarChart3} title="No skill tags yet" description="Tag required skills on applications to see skill demand." />
                ) : (
                  <SkillDemandChart data={data.charts.skillDemand} />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Metric Definitions & Denominators</CardTitle></CardHeader>
            <CardContent className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              <p><strong>App → Interview Rate:</strong> {data.metricDefinitions.appToInterviewRate}</p>
              <p><strong>App → Offer Rate:</strong> {data.metricDefinitions.appToOfferRate}</p>
              <p><strong>Average Response Time:</strong> {data.metricDefinitions.avgResponseDays}</p>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  CalendarClock,
  CheckSquare,
  Code2,
  GitBranch,
  LayoutGrid,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Target,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState } from '@/components/shared/empty-state';
import { formatDateTime } from '@placepilot/backend/utils/format';
import { APPLICATION_STATUS_META } from '@placepilot/backend/constants';

const CHART_COLORS = ['#4F46E5', '#7C3AED', '#2563EB', '#D97706', '#059669', '#E11D48', '#64748B'];

const DEFAULT_WIDGET_VISIBILITY = {
  kpis: true,
  charts: true,
  pipelineAndInterviews: true,
  codingAndGithub: true,
  tasksAndInsights: true,
  opportunities: true,
};

export function DashboardClient({ user }) {
  const queryClient = useQueryClient();
  const initialWidgets = {
    ...DEFAULT_WIDGET_VISIBILITY,
    ...(user?.preferences?.dashboardWidgets || {}),
  };
  const [widgets, setWidgets] = useState(initialWidgets);
  const [customizing, setCustomizing] = useState(false);
  const [savingWidgets, setSavingWidgets] = useState(false);



  const analyticsQuery = useQuery({
    queryKey: ['dashboard-analytics', user.id],
    staleTime: 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchInterval: false,
    refetchOnWindowFocus: false,
    retry: 1,

    queryFn: async ({ signal }) => {
      const res = await fetch('/api/v1/analytics', {
        signal,
      });

      if (!res.ok) {
        throw new Error('Failed to load analytics');
      }

      return (await res.json()).data;
    },
  });

  const oppsQuery = useQuery({
    queryKey: ['dashboard-opps', user.id],
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    enabled: widgets.opportunities,
    retry: 1,

    queryFn: async ({ signal }) => {
      const res = await fetch('/api/v1/opportunities', {
        signal,
      });

      if (!res.ok) {
        throw new Error('Failed to load opportunities');
      }

      return (await res.json()).data || [];
    },
  });

  async function toggleWidget(key) {
    const next = { ...widgets, [key]: !widgets[key] };
    setSavingWidgets(true);
    try {
      const res = await fetch('/api/v1/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dashboardWidgets: next }),
      });
      if (!res.ok) throw new Error();
      setWidgets(next);
    } catch {
      toast.error('Unable to save widget preferences');
    } finally {
      setSavingWidgets(false);
    }
  }

  async function toggleTask(task) {
    try {
      const res = await fetch('/api/v1/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: task.id, isCompleted: !task.isCompleted }),
      });
      if (!res.ok) throw new Error();
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
    } catch {
      toast.error('Failed to update task');
    }
  }

  const data = analyticsQuery.data;
  const kpis = data?.kpis;
  const timezone = user?.preferences?.timezone || 'Asia/Kolkata';

  const kpiCards = kpis
    ? [
      { label: 'Total Applications', value: kpis.totalApplications, note: `${kpis.activeApplications} active` },
      { label: 'Shortlisted', value: kpis.shortlistedApplications, note: `${kpis.appToInterviewRate}% app→interview` },
      { label: 'Upcoming Interviews', value: kpis.upcomingInterviews, note: `${kpis.onlineAssessments} OAs pending` },
      { label: 'Offers Received', value: kpis.offersReceived, note: `${kpis.appToOfferRate}% app→offer` },
      { label: 'Coding Solved', value: kpis.codingProblemsSolved, note: `${kpis.dsaProblemsSolved} in DSA tracker` },
      {
        label: 'Deadlines & Match',
        value: kpis.upcomingDeadlinesCount,
        note: kpis.avgResumeMatchScore !== null ? `${kpis.avgResumeMatchScore}% avg ATS est.` : 'Run resume check',
      },
    ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user.name?.split(' ')[0] || 'Candidate'}`}
        description="Your placement pipeline, interviews, coding momentum, and deadlines — computed live from your workspace."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={analyticsQuery.isFetching}
              onClick={() => {
                analyticsQuery.refetch();
                oppsQuery.refetch();
              }}
            >
              <RefreshCw className={analyticsQuery.isFetching ? 'animate-spin' : ''} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCustomizing((v) => !v)}>
              <SlidersHorizontal className="h-4 w-4" />
              Customize Widgets
            </Button>
            <Button size="sm" asChild>
              <Link href="/applications?new=1">
                <Plus className="h-4 w-4" />
                Add Application
              </Link>
            </Button>
          </>
        }
      />

      {customizing ? (
        <Card className="border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20">
          <CardContent className="flex flex-wrap items-center gap-4 pt-5 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Visible Widgets:</span>
            {[
              ['kpis', 'KPI Summary'],
              ['charts', 'Activity & Distribution Charts'],
              ['pipelineAndInterviews', 'Recent Apps & Interviews'],
              ['codingAndGithub', 'Coding & GitHub'],
              ['tasksAndInsights', 'Checklist & Insights'],
              ['opportunities', 'Recommended Opportunities'],
            ].map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2">
                <Checkbox checked={Boolean(widgets[key])} disabled={savingWidgets} onCheckedChange={() => toggleWidget(key)} />
                <span>{label}</span>
              </label>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Profile Completion Banner */}
      {kpis && kpis.profileCompletionPercent < 100 ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium">
              <span>Profile completion: {kpis.profileCompletionPercent}%</span>
              <span className="text-slate-500">Complete CGPA, branch & links for accurate drive eligibility</span>
            </div>
            <Progress value={kpis.profileCompletionPercent} className="h-1.5" />
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/onboarding">Complete Profile</Link>
          </Button>
        </div>
      ) : null}

      {analyticsQuery.isError ? (
        <p role="alert" className="rounded-xl border border-rose-200 p-4 text-sm text-rose-700 dark:border-rose-900 dark:text-rose-300">
          Could not refresh workspace statistics. Use Refresh to try again.
        </p>
      ) : null}

      {analyticsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : widgets.kpis ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {kpiCards.map((item) => (
            <Card key={item.label}>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
                <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">{item.value}</p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{item.note}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {widgets.charts && data ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Application Activity Over Time</CardTitle>
              <CardDescription>Monthly volume of tracked applications</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              {data.charts.applicationsOverTime.length === 0 ? (
                <EmptyState
                  icon={LayoutGrid}
                  title="No application activity yet"
                  description="Add your first application to populate your timeline chart."
                  className="h-full py-6"
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.applicationsOverTime}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Applications" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Pipeline Status Distribution</CardTitle>
              <CardDescription>Current spread across placement stages</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              {data.charts.statusDistribution.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title="Pipeline is empty"
                  description="Track saved or applied roles to inspect conversion stages."
                  className="h-full py-6"
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.charts.statusDistribution.map((s) => ({
                      name: APPLICATION_STATUS_META[s.status]?.label || s.status,
                      count: s.count,
                    }))}
                    layout="vertical"
                    margin={{ left: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                      {data.charts.statusDistribution.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {widgets.pipelineAndInterviews && data ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Recent Applications</CardTitle>
                <CardDescription>Latest tracked companies and current stage</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/applications">View all <ArrowUpRight className="h-3.5 w-3.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent>
              {data.widgets.recentApplications.length === 0 ? (
                <EmptyState
                  title="No applications recorded"
                  description="Start tracking roles in Kanban or Table view."
                  action={<Button size="sm" asChild><Link href="/applications">Add Application</Link></Button>}
                />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.widgets.recentApplications.map((app) => (
                    <Link
                      key={app.id}
                      href={`/applications/${app.id}`}
                      className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{app.companyName}</p>
                        <p className="truncate text-xs text-slate-500">{app.jobTitle}</p>
                      </div>
                      <StatusBadge status={app.status} />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Upcoming Interviews</CardTitle>
                <CardDescription>Displayed in {timezone}</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/interviews">Schedule <ArrowUpRight className="h-3.5 w-3.5" /></Link>
              </Button>
            </CardHeader>
            <CardContent>
              {data.widgets.upcomingInterviews.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="No upcoming interviews"
                  description="Scheduled rounds and reminders will appear here."
                />
              ) : (
                <div className="space-y-3">
                  {data.widgets.upcomingInterviews.map((iv) => (
                    <div key={iv.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{iv.companyName}</p>
                        <Badge variant="purple">{iv.interviewType}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{iv.roundName}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-500">
                        {formatDateTime(iv.scheduledAt, timezone, 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {widgets.codingAndGithub && data ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2"><Code2 className="h-4 w-4 text-indigo-600" /> Coding Progress</CardTitle>
                <CardDescription>Synced vs manually tracked problem-solving stats</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild><Link href="/coding">Open Hub</Link></Button>
            </CardHeader>
            <CardContent>
              {data.widgets.codingPlatforms.length === 0 ? (
                <EmptyState
                  title="No coding profiles connected"
                  description="Connect Codeforces or record your LeetCode/DSA totals."
                  action={<Button size="sm" variant="outline" asChild><Link href="/coding">Link Profile</Link></Button>}
                />
              ) : (
                <div className="space-y-2.5">
                  {data.widgets.codingPlatforms.map((cp) => (
                    <div key={cp.platform} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold">{cp.platform}</span>
                          <Badge variant={cp.dataOrigin === 'SYNCED' ? 'success' : 'secondary'}>
                            {cp.dataOrigin === 'SYNCED' ? 'Synced' : 'Manual'}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500">@{cp.username} • Streak {cp.currentStreak}d</p>
                      </div>
                      <div className="text-right font-mono">
                        <p className="text-base font-bold tabular-nums">{cp.totalSolved}</p>
                        <p className="text-[11px] text-slate-500">E:{cp.easySolved} M:{cp.mediumSolved} H:{cp.hardSolved}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2"><GitBranch className="h-4 w-4 text-indigo-600" /> GitHub Activity Summary</CardTitle>
                <CardDescription>Public portfolio repositories & languages</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild><Link href="/integrations/developer">Manage</Link></Button>
            </CardHeader>
            <CardContent>
              {!data.widgets.githubSummary?.snapshot ? (
                <EmptyState
                  title="GitHub profile not synced"
                  description="Sync your public GitHub username to highlight repositories and languages."
                  action={<Button size="sm" variant="outline" asChild><Link href="/integrations/developer">Sync GitHub</Link></Button>}
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">@{data.widgets.githubSummary.username}</span>
                    <span className="font-mono text-xs text-slate-500">
                      {data.widgets.githubSummary.snapshot.publicRepos} repos • {data.widgets.githubSummary.snapshot.totalStars} stars
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(data.widgets.githubSummary.snapshot.languageDistribution || []).slice(0, 6).map((lang) => (
                      <Badge key={lang.language} variant="secondary">
                        {lang.language} ({lang.count})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {widgets.tasksAndInsights && data ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2"><CheckSquare className="h-4 w-4 text-indigo-600" /> Daily Preparation Checklist</CardTitle>
                <CardDescription>Actionable goals & follow-ups</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild><Link href="/tasks">All Tasks</Link></Button>
            </CardHeader>
            <CardContent>
              {data.widgets.dailyTasks.length === 0 ? (
                <EmptyState title="No tasks yet" description="Add daily DSA or application follow-up tasks." />
              ) : (
                <div className="space-y-2.5">
                  {data.widgets.dailyTasks.map((t) => (
                    <label key={t.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
                      <span className="flex items-center gap-2.5">
                        <Checkbox checked={t.isCompleted} onCheckedChange={() => toggleTask(t)} />
                        <span className={t.isCompleted ? 'line-through text-slate-400' : ''}>{t.title}</span>
                      </span>
                      <Badge variant="outline">{t.category}</Badge>
                    </label>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-indigo-600" /> Career Insights & Next Steps</CardTitle>
                <CardDescription>Derived from your stored records</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild><Link href="/assistant">Ask AI</Link></Button>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <p className="font-medium">Conversion Funnel</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {kpis.submittedApplications > 0
                    ? `${kpis.appToInterviewRate}% of your submitted applications reached shortlist or interview stages.`
                    : 'Submit your first application to start tracking conversion metrics.'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <p className="font-medium">Upcoming Deadlines</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {kpis.upcomingDeadlinesCount > 0
                    ? `You have ${kpis.upcomingDeadlinesCount} upcoming application deadline(s). Review Calendar for reminder times.`
                    : 'No immediate deadlines pending.'}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {widgets.opportunities ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recommended Opportunities</CardTitle>
              <CardDescription>Explainable skill alignment based on your profile</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild><Link href="/opportunities">Explore all</Link></Button>
          </CardHeader>
          <CardContent>
            {oppsQuery.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : oppsQuery.isError && !oppsQuery.data ? (
              <EmptyState title="Could not load opportunities" action={<Button size="sm" onClick={() => oppsQuery.refetch()}>Retry</Button>} />
            ) : (oppsQuery.data || []).length === 0 ? (
              <EmptyState
                title="No saved opportunities"
                description="Save a live employer opening to see it here."
                action={<Button size="sm" asChild><Link href="/opportunities">Browse Live Openings</Link></Button>}
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {(oppsQuery.data || []).slice(0, 3).map((opp) => (
                  <div key={opp.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{opp.title}</p>
                        <p className="text-xs text-slate-500">{opp.companyName} • {opp.location || opp.workMode}</p>
                      </div>
                      <Badge variant="default" className="font-mono">{opp.match?.skillMatchPercent ?? 0}% match</Badge>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {opp.match?.reasons?.[0]}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

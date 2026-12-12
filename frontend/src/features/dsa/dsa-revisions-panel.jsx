'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  History,
  Lightbulb,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchApiData } from '@/lib/api-query';
import { PLATFORM_LABELS, STATUS_META } from '@/features/dsa/dsa-dialogs';

const RATING_ACTIONS = [
  { rating: 'FORGOT', label: 'Forgot', variant: 'destructive' },
  { rating: 'DIFFICULT', label: 'Difficult', variant: 'outline' },
  { rating: 'REMEMBERED_WITH_HELP', label: 'With Help', variant: 'outline' },
  { rating: 'COMFORTABLE', label: 'Comfortable', variant: 'secondary' },
  { rating: 'MASTERED', label: 'Mastered', variant: 'default' },
];

export function DsaRevisionsPanel({ onOpenProblem }) {
  const queryClient = useQueryClient();
  const [queueFilter, setQueueFilter] = useState('DUE');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dsa-revisions'],
    queryFn: ({ signal }) => fetchApiData('/api/v1/dsa/revisions', { signal, timeoutMs: 25000 }),
    staleTime: 30_000,
  });

  const rateMutation = useMutation({
    mutationFn: ({ problemId, rating }) =>
      fetchApiData('/api/v1/dsa/revisions', {
        method: 'POST',
        timeoutMs: 20000,
        body: JSON.stringify({ problemId, rating }),
      }),
    onSuccess: async (res, vars) => {
      toast.success(`Rated "${vars.rating}" · next review scheduled in ${res.plan.newIntervalDays} day(s).`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dsa-revisions'] }),
        queryClient.invalidateQueries({ queryKey: ['dsa'] }),
        queryClient.invalidateQueries({ queryKey: ['dsa-problem', vars.problemId] }),
      ]);
    },
    onError: (err) => toast.error(err.message || 'Failed to record revision review'),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-10">
          <p className="text-sm text-rose-600">Unable to load spaced repetition queue.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
        </CardContent>
      </Card>
    );
  }

  const overdue = data.overdue || [];
  const dueToday = data.dueToday || [];
  const upcoming = data.upcoming || [];
  const mastered = data.mastered || [];
  const weakTopics = data.weakTopics || [];
  const history = data.history || [];

  const activeList =
    queueFilter === 'DUE'
      ? [...overdue, ...dueToday]
      : queueFilter === 'UPCOMING'
        ? upcoming
        : queueFilter === 'MASTERED'
          ? mastered
          : [];

  return (
    <div className="space-y-6">
      {/* KPI Header + Queue Filters */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Due Today + Overdue</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl font-bold">
              {overdue.length + dueToday.length}
              {overdue.length > 0 ? (
                <Badge variant="destructive" className="text-[10px]">
                  {overdue.length} overdue
                </Badge>
              ) : (
                <Badge variant="success" className="text-[10px]">On track</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-slate-500">
            Timezone: <span className="font-mono">{data.timeZone}</span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Upcoming Scheduled</CardDescription>
            <CardTitle className="text-2xl font-bold">{upcoming.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-slate-500">Intervals: +2d → +7d → +14d → +30d → +60d</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Mastered Problems</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600">{mastered.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-slate-500">Long-term 60-day recall verified</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Weak / Struggle Topics</CardDescription>
            <CardTitle className="text-2xl font-bold text-amber-600">{weakTopics.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-slate-500">Topics with Stuck, Help, or Forgot ratings</CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={queueFilter === 'DUE' ? 'default' : 'outline'}
          onClick={() => setQueueFilter('DUE')}
        >
          <RotateCw className="h-3.5 w-3.5" />
          Due &amp; Overdue ({overdue.length + dueToday.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={queueFilter === 'UPCOMING' ? 'default' : 'outline'}
          onClick={() => setQueueFilter('UPCOMING')}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          Upcoming ({upcoming.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={queueFilter === 'WEAK' ? 'default' : 'outline'}
          onClick={() => setQueueFilter('WEAK')}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Weak Topics ({weakTopics.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={queueFilter === 'MASTERED' ? 'default' : 'outline'}
          onClick={() => setQueueFilter('MASTERED')}
        >
          <Award className="h-3.5 w-3.5" />
          Mastered ({mastered.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={queueFilter === 'HISTORY' ? 'default' : 'outline'}
          onClick={() => setQueueFilter('HISTORY')}
        >
          <History className="h-3.5 w-3.5" />
          Review History ({history.length})
        </Button>
      </div>

      {/* Active Queue List */}
      {queueFilter === 'WEAK' ? (
        weakTopics.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-slate-500">
              No weak topics flagged yet — rate tough problems as Difficult or Forgot to track areas needing targeted drills.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {weakTopics.map((wt) => (
              <Card key={wt.topic}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">{wt.topic}</CardTitle>
                    <Badge variant="warning">{wt.struggleCount} attention items</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  {wt.problems.map((p) => (
                    <div key={p.problemId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-800">
                      <span className="truncate font-medium">{p.title}</span>
                      <div className="flex items-center gap-2">
                        <Badge variant={STATUS_META[p.status]?.variant || 'outline'} className="text-[10px]">
                          {STATUS_META[p.status]?.shortLabel || p.status}
                        </Badge>
                        <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onOpenProblem?.(p.problemId)}>
                          Open
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : queueFilter === 'HISTORY' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Spaced-Repetition Reviews</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {history.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No revision ratings recorded yet.</p>
            ) : (
              history.map((h) => (
                <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">{h.problemTitle}</p>
                    <p className="text-[11px] text-slate-500">{h.topic} · {h.difficulty}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      <Sparkles className="h-2.5 w-2.5" /> {h.rating}
                    </Badge>
                    <span className="font-mono text-[11px] text-slate-500">
                      +{h.previousIntervalDays}d → +{h.newIntervalDays}d
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(h.reviewedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : activeList.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-slate-500">
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            <p className="font-medium text-slate-800 dark:text-slate-200">
              {queueFilter === 'DUE' ? 'Your revision queue is completely clear!' : 'No items in this bucket yet.'}
            </p>
            <p className="max-w-md text-xs">
              Solve problems from the curriculum and mark any tricky problem as Solved or Revision Required to build your spaced-repetition memory loop.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {activeList.map((item) => {
            const isOverdue = overdue.some((o) => o.problemId === item.problemId);
            return (
              <Card key={item.problemId} className={isOverdue ? 'border-rose-200 dark:border-rose-900/60' : ''}>
                <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {isOverdue ? <Badge variant="destructive" className="text-[10px]">OVERDUE</Badge> : null}
                      {item.stepNumber ? <Badge variant="outline" className="font-mono text-[10px]">Step {item.stepNumber}</Badge> : null}
                      <Badge variant={item.difficulty === 'EASY' ? 'success' : item.difficulty === 'HARD' ? 'destructive' : 'warning'} className="text-[10px]">
                        {item.difficulty}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">{item.topic}</Badge>
                      <Badge variant={STATUS_META[item.status]?.variant || 'outline'} className="text-[10px]">
                        {STATUS_META[item.status]?.label || item.status}
                      </Badge>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</h4>
                    <p className="text-[11px] text-slate-500">
                      Current interval: +{item.revisionInterval}d · Reviews completed: {item.revisionCount}
                      {item.nextRevisionDate ? ` · Scheduled: ${new Date(item.nextRevisionDate).toLocaleDateString()}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.problemUrl ? (
                      <a href={item.problemUrl} target="_blank" rel="noopener noreferrer">
                        <Button type="button" size="sm" variant="outline" className="h-7 px-2.5 text-xs">
                          Re-solve ({PLATFORM_LABELS[item.platform] || item.platform})
                          <ExternalLink className="h-3 w-3" />
                        </Button>
                      </a>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => onOpenProblem?.(item.problemId)}
                    >
                      <Lightbulb className="h-3 w-3" /> Notes/Hints
                    </Button>
                    {RATING_ACTIONS.map((btn) => (
                      <Button
                        key={btn.rating}
                        type="button"
                        size="sm"
                        variant={btn.variant}
                        disabled={rateMutation.isPending}
                        className="h-7 px-2 text-[11px]"
                        onClick={() => rateMutation.mutate({ problemId: item.problemId, rating: btn.rating })}
                      >
                        {btn.label}
                      </Button>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

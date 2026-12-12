'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Database,
  Flame,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { fetchApiData } from '@/lib/api-query';
import { PLATFORM_LABELS } from '@/features/dsa/dsa-dialogs';

const HEATMAP_CELL_CLASS = {
  0: 'bg-slate-100 dark:bg-slate-800/70',
  1: 'bg-indigo-200 dark:bg-indigo-900/70',
  2: 'bg-indigo-400 dark:bg-indigo-700',
  3: 'bg-indigo-600 dark:bg-indigo-500',
  4: 'bg-purple-700 dark:bg-purple-400',
};

const DIFF_COLORS = {
  EASY: '#10B981',
  MEDIUM: '#F59E0B',
  HARD: '#EF4444',
};

export function DsaDashboardCharts({
  analytics,
  readiness,
  topicStats = [],
  platformSnapshots = [],
  onSelectTopic,
}) {
  const queryClient = useQueryClient();

  const syncProfileMutation = useMutation({
    mutationFn: (profileId) =>
      fetchApiData(`/api/v1/coding/profiles/${profileId}/sync`, {
        method: 'POST',
        timeoutMs: 25000,
      }),
    onSuccess: async (res) => {
      if (res.synced) {
        toast.success('Synchronized official coding statistics');
      } else {
        toast.info(res.reason || 'Manual profile updated');
      }
      await queryClient.invalidateQueries({ queryKey: ['dsa'] });
    },
    onError: (err) => toast.error(err.message || 'Synchronization failed'),
  });

  const heatmap = analytics?.heatmap || [];
  const diffData = (analytics?.difficultyChart || []).map((d) => ({
    ...d,
    fill: DIFF_COLORS[d.difficulty] || '#4F46E5',
  }));
  const weeklyActivity = analytics?.weeklyActivity || [];
  const monthlyConsistency = analytics?.monthlyConsistency || [];
  const curriculumCompletion = analytics?.curriculumCompletion || [];

  // Group 84 days into 12 columns of 7 days for compact calendar heatmap
  const weeks = [];
  for (let i = 0; i < heatmap.length; i += 7) {
    weeks.push(heatmap.slice(i, i + 7));
  }

  return (
    <div className="space-y-6">
      {/* Row 1: Explainable Readiness Assessment + Heatmap */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                DSA Preparation Readiness
              </CardTitle>
              <Badge variant={readiness?.overallScore >= 60 ? 'success' : 'default'} className="font-mono text-xs">
                {readiness?.overallScore ?? 0}/100 · {readiness?.tier}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              {readiness?.disclaimer}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              {(readiness?.factors || []).map((f) => (
                <div key={f.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {f.label} <span className="text-[11px] text-slate-400">({f.weight}%)</span>
                    </span>
                    <span className="font-mono text-xs font-semibold">{f.score}%</span>
                  </div>
                  <Progress value={f.score} className="h-1.5" />
                  <p className="text-[11px] text-slate-500">{f.detail}</p>
                </div>
              ))}
            </div>

            {readiness?.recommendedFocusAreas?.length > 0 ? (
              <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/40 p-3 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/20">
                <p className="mb-1 font-semibold text-indigo-950 dark:text-indigo-200">Recommended Next Focus:</p>
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {readiness.recommendedFocusAreas.map((line) => (
                    <li key={line} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
              <span>Est. remaining curriculum work: ~{readiness?.estimatedRemainingHours ?? 0} hrs</span>
              {readiness?.avgMinutesPerSolved ? (
                <span>· Avg recorded solve time: {readiness.avgMinutesPerSolved}m</span>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Flame className="h-4 w-4 text-amber-500" />
                12-Week Coding Activity Heatmap
              </CardTitle>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {analytics?.currentStreak ?? 0}d streak
                </span>
                <span>· Best {analytics?.longestStreak ?? 0}d</span>
              </div>
            </div>
            <CardDescription className="text-xs">
              Built strictly from stored practice attempts and verified activity snapshots ({analytics?.activeDaysLast30 ?? 0} active days in last 30d).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto pb-1">
              <div className="inline-flex gap-1.5" role="grid" aria-label="12-week coding activity heatmap">
                {weeks.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-1.5">
                    {week.map((day) => (
                      <div
                        key={day.date}
                        title={`${day.date}: ${day.count} coding activity action(s)`}
                        className={`h-4 w-4 rounded-sm border border-black/5 dark:border-white/5 ${
                          HEATMAP_CELL_CLASS[day.level] || HEATMAP_CELL_CLASS[0]
                        }`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Today solved: {analytics?.solvedToday ?? 0} · This week: {analytics?.solvedThisWeek ?? 0}</span>
              <div className="flex items-center gap-1">
                <span>Less</span>
                {[0, 1, 2, 3, 4].map((lvl) => (
                  <span key={lvl} className={`inline-block h-3 w-3 rounded-sm ${HEATMAP_CELL_CLASS[lvl]}`} />
                ))}
                <span>More</span>
              </div>
            </div>

            {/* Phase Completion Bars */}
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Curriculum Phase Progress</p>
              {curriculumCompletion.map((ph) => (
                <div key={ph.phase} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{ph.phase}</span>
                    <span className="font-mono text-slate-500">
                      {ph.solved}/{ph.total} ({ph.percent}%)
                    </span>
                  </div>
                  <Progress value={ph.percent} className="h-1.5" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Recharts Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              Difficulty Distribution
            </CardTitle>
            <CardDescription className="text-xs">Solved vs remaining problems by tier.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={diffData}
                    dataKey="total"
                    nameKey="difficulty"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {diffData.map((entry) => (
                      <Cell key={entry.difficulty} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val, name, props) => [`${props?.payload?.solved ?? 0}/${val} solved`, name]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 text-center text-xs">
              {diffData.map((d) => (
                <div key={d.difficulty} className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                  <p className="font-semibold" style={{ color: d.fill }}>{d.difficulty}</p>
                  <p className="font-mono text-[11px]">{d.solved}/{d.total}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-emerald-600" />
              Weekly Solving Activity
            </CardTitle>
            <CardDescription className="text-xs">Last 8 weeks of recorded DSA solves &amp; actions.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyActivity}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="solved" name="Unique Solved" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="activity" name="Activity Logs" fill="#A78BFA" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-purple-600" />
              Monthly Consistency
            </CardTitle>
            <CardDescription className="text-xs">Active practice days across recent 6 months.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyConsistency}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="activeDays" name="Active Days" fill="#7C3AED" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="solved" name="Problems Solved" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Topic Mastery Matrix */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Topic-Wise Mastery &amp; Readiness Coverage ({topicStats.length} Topics)</CardTitle>
          <CardDescription className="text-xs">Click any topic card to jump straight to its problems inside the Curriculum.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {topicStats.map((t) => (
            <button
              key={t.topic}
              type="button"
              onClick={() => onSelectTopic?.(t.topic)}
              className="rounded-xl border border-slate-200 p-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/30 dark:border-slate-800 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/20"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{t.topic}</span>
                <span className="font-mono text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {t.solved}/{t.total}
                </span>
              </div>
              <Progress value={t.percent} className="my-2 h-1.5" />
              <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-500">
                <span>{t.percent}% complete</span>
                <div className="flex gap-2">
                  {t.mastered > 0 ? <span className="text-emerald-600">{t.mastered} mastered</span> : null}
                  {t.needsRevision > 0 ? <span className="text-amber-600">{t.needsRevision} due</span> : null}
                </div>
              </div>
            </button>
          ))}
        </CardContent>
      </Card>

      {/* Row 4: Connected Coding Platform Snapshots (No Fabricated Data) */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4 text-indigo-600" />
              Coding Platform Integration Snapshots
            </CardTitle>
            <CardDescription className="text-xs">
              Synced snapshots (e.g., Codeforces Official API) vs manually entered profiles are always labeled explicitly.
            </CardDescription>
          </div>
          <Link href="/coding">
            <Button type="button" size="sm" variant="outline">Manage Coding Profiles</Button>
          </Link>
        </CardHeader>
        <CardContent>
          {platformSnapshots.length === 0 ? (
            <p className="text-xs text-slate-500">
              No coding profiles linked yet. Link your Codeforces or LeetCode profile from the Coding Dashboard to view snapshots here.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {platformSnapshots.map((cp) => (
                <div key={cp.id} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {PLATFORM_LABELS[cp.platform] || cp.platform} (@{cp.username})
                    </span>
                    <Badge variant={cp.dataOrigin === 'SYNCED' ? 'success' : 'secondary'} className="text-[10px]">
                      {cp.dataOrigin === 'SYNCED' ? 'Synced API' : 'Manual Entry'}
                    </Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-1 text-center font-mono text-[11px]">
                    <div className="rounded bg-slate-50 p-1.5 dark:bg-slate-900"><p className="text-slate-400">Total</p><p className="font-semibold">{cp.totalSolved}</p></div>
                    <div className="rounded bg-slate-50 p-1.5 dark:bg-slate-900"><p className="text-emerald-600">E</p><p className="font-semibold">{cp.easySolved}</p></div>
                    <div className="rounded bg-slate-50 p-1.5 dark:bg-slate-900"><p className="text-amber-600">M</p><p className="font-semibold">{cp.mediumSolved}</p></div>
                    <div className="rounded bg-slate-50 p-1.5 dark:bg-slate-900"><p className="text-rose-600">H</p><p className="font-semibold">{cp.hardSolved}</p></div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
                    <span>{cp.lastSyncedAt ? `Synced ${new Date(cp.lastSyncedAt).toLocaleDateString()}` : 'Not API-synced'}</span>
                    {cp.platform === 'CODEFORCES' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[10px]"
                        disabled={syncProfileMutation.isPending}
                        onClick={() => syncProfileMutation.mutate(cp.id)}
                      >
                        <RefreshCw className="h-2.5 w-2.5" /> Sync Now
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

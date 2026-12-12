'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Compass,
  Download,
  ExternalLink,
  Flame,
  Layers,
  Lightbulb,
  Plus,
  RefreshCw,
  RotateCw,
  Sparkles,
  Target,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { fetchApiData } from '@/lib/api-query';
import { dsaOverviewQuery } from '@/features/dsa/dsa-queries';
import { DsaCurriculumAccordion } from '@/features/dsa/dsa-curriculum-accordion';
import {
  AddProblemDialog,
  ConfirmDsaDeleteDialog,
  CreateSheetDialog,
  DSA_STATUS_LIST,
  ExportDsaDialog,
  PLATFORM_LABELS,
  STATUS_META,
} from '@/features/dsa/dsa-dialogs';
const BeginnerGuidePanel = dynamic(() => import('./beginner-guide-panel').then((module) => module.BeginnerGuidePanel));
const DsaPlannerPanel = dynamic(() => import('./dsa-planner-panel').then((module) => module.DsaPlannerPanel));
const DsaProblemDrawer = dynamic(() => import('./dsa-problem-drawer').then((module) => module.DsaProblemDrawer));
const DsaRevisionsPanel = dynamic(() => import('./dsa-revisions-panel').then((module) => module.DsaRevisionsPanel));
const DsaSheetsPanel = dynamic(() => import('./dsa-sheets-panel').then((module) => module.DsaSheetsPanel));

// Lazy-load Recharts analytics bundle cleanly so initial `/dsa` interactive render stays minimal
const DsaDashboardCharts = dynamic(
  () => import('@/features/dsa/dsa-dashboard-charts').then((mod) => mod.DsaDashboardCharts),
  {
    ssr: false,
    loading: () => <Skeleton className="h-96 w-full rounded-xl" />,
  },
);

export function DsaWorkspace() {
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('curriculum');
  const [selectedProblemId, setSelectedProblemId] = useState(null);
  const [addProblemOpen, setAddProblemOpen] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [deletingProblem, setDeletingProblem] = useState(null);
  const [curriculumViewMode, setCurriculumViewMode] = useState('ACCORDION');
  const [curriculumTopic, setCurriculumTopic] = useState('ALL');
  const [expandedSteps, setExpandedSteps] = useState(() => new Set([1]));

  const { data, isLoading, isError, error, refetch } = useQuery(dsaOverviewQuery);

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['dsa'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-curriculum'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-step'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-revisions'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-sheets'] }),
    ]);
  };

  // Optimistic inline status transition with rollback on failure
  const statusMutation = useMutation({
    mutationFn: ({ problemId, status }) =>
      fetchApiData('/api/v1/dsa', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify({
          action: 'UPDATE_PROGRESS',
          problemId,
          status,
          recordAttempt: status !== 'TODO',
        }),
      }),
    onMutate: async ({ problemId, status }) => {
      await queryClient.cancelQueries({ queryKey: ['dsa'] });
      const previousDsa = queryClient.getQueryData(['dsa']);

      const patchList = (list) =>
        Array.isArray(list)
          ? list.map((p) =>
              p.id === problemId ? { ...p, progress: { ...(p.progress || {}), status } } : p,
            )
          : list;

      queryClient.setQueryData(['dsa'], (old) => {
        if (!old) return old;
        return {
          ...old,
          activeStepProblems: patchList(old.activeStepProblems),
          recommendations: old.recommendations
            ? { ...old.recommendations, items: patchList(old.recommendations.items) }
            : old.recommendations,
        };
      });

      queryClient.setQueriesData({ queryKey: ['dsa-step'] }, (old) =>
        old?.items ? { ...old, items: patchList(old.items) } : old,
      );
      queryClient.setQueriesData({ queryKey: ['dsa-curriculum'] }, (old) =>
        old?.items ? { ...old, items: patchList(old.items) } : old,
      );

      return { previousDsa };
    },
    onSuccess: async (_, vars) => {
      toast.success(`Updated status to ${STATUS_META[vars.status]?.label || vars.status}`);
      await invalidateAll();
    },
    onError: (err, _, context) => {
      if (context?.previousDsa) {
        queryClient.setQueryData(['dsa'], context.previousDsa);
      }
      toast.error(err.message || 'Could not update problem status');
    },
  });

  const bookmarkMutation = useMutation({
    mutationFn: ({ problemId, isBookmarked }) =>
      fetchApiData(`/api/v1/dsa/problems/${problemId}`, {
        method: 'PATCH',
        timeoutMs: 15000,
        body: JSON.stringify({ isBookmarked }),
      }),
    onSuccess: async (_, vars) => {
      toast.success(vars.isBookmarked ? 'Problem bookmarked' : 'Bookmark removed');
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Bookmark update failed'),
  });

  const createProblemMutation = useMutation({
    mutationFn: (form) =>
      fetchApiData('/api/v1/dsa', {
        method: 'POST',
        body: JSON.stringify({ action: 'CREATE_PROBLEM', ...form }),
      }),
    onSuccess: async () => {
      toast.success('Added personal DSA problem');
      setAddProblemOpen(false);
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Failed to create problem'),
  });

  const createSheetMutation = useMutation({
    mutationFn: (form) =>
      fetchApiData('/api/v1/dsa', {
        method: 'POST',
        body: JSON.stringify({ action: 'CREATE_SHEET', ...form }),
      }),
    onSuccess: async () => {
      toast.success('Created custom study sheet');
      setAddSheetOpen(false);
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Failed to create sheet'),
  });

  const assignStepMutation = useMutation({
    mutationFn: ({ studySheetId, stepNumber }) =>
      fetchApiData('/api/v1/dsa', {
        method: 'POST',
        body: JSON.stringify({ action: 'ADD_STEP_TO_SHEET', studySheetId, stepNumber }),
      }),
    onSuccess: async (_, vars) => {
      toast.success(`Added Step ${vars.stepNumber} problems to study sheet`);
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Failed to assign step to sheet'),
  });

  const deleteProblemMutation = useMutation({
    mutationFn: (problemId) =>
      fetchApiData(`/api/v1/dsa/problems/${problemId}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      toast.success('Deleted custom problem');
      setDeletingProblem(null);
      setSelectedProblemId(null);
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Failed to delete problem'),
  });

  const dueIds = useMemo(() => {
    const ids = new Set();
    for (const r of data?.revisions?.overdue || []) ids.add(r.problemId);
    for (const r of data?.revisions?.dueToday || []) ids.add(r.problemId);
    return ids;
  }, [data]);

  const handleOpenStepFromGuide = (stepNumber) => {
    setActiveTab('curriculum');
    setCurriculumViewMode('ACCORDION');
    setExpandedSteps((prev) => new Set([...prev, stepNumber]));
    setTimeout(() => {
      document.getElementById(`dsa-step-card-${stepNumber}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 80);
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-80" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-52 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <p className="text-sm font-medium text-rose-600">{error?.message || 'Unable to load DSA workspace.'}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const summary = data.summary || {};
  const steps = data.steps || [];
  const recommendations = data.recommendations || { items: [], mode: 'BEGINNER', currentFocusStep: null };
  const readiness = data.readiness || { overallScore: 0, tier: 'Getting Started' };
  const phases = data.beginnerFoundations?.phases || [];

  return (
    <div className="min-w-0 max-w-full space-y-6 overflow-x-hidden">
      <PageHeader
        title="A-to-Z DSA Preparation Tracker"
        description={`Structured 18-step beginner-to-advanced curriculum (${summary.totalProblems || 0} curated & personal problems) with progressive hints, spaced repetition, and placement readiness insights.`}
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'DSA Tracker' }]}
        actions={
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => setActiveTab('guide')}>
              <Compass className="h-4 w-4 text-indigo-600" /> Beginner Guide
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setExportOpen(true)}>
              <Download className="h-4 w-4" /> Export Plan
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setAddSheetOpen(true)}>
              <Layers className="h-4 w-4" /> New Study Sheet
            </Button>
            <Button type="button" size="sm" onClick={() => setAddProblemOpen(true)}>
              <Plus className="h-4 w-4" /> Add Problem
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Curriculum Completion</CardDescription>
            <div className="flex items-baseline justify-between gap-2">
              <CardTitle className="text-2xl font-bold">{summary.completionPercent ?? 0}%</CardTitle>
              <Badge variant="default" className="font-mono text-xs">
                {summary.solvedCount ?? 0}/{summary.totalProblems ?? 0} solved
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Progress value={summary.completionPercent ?? 0} className="h-2" />
            <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
              <span className="text-emerald-600">E {summary.easySolved ?? 0}/{summary.easyTotal ?? 0}</span>
              <span className="text-amber-600">M {summary.mediumSolved ?? 0}/{summary.mediumTotal ?? 0}</span>
              <span className="text-rose-600">H {summary.hardSolved ?? 0}/{summary.hardTotal ?? 0}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Current Focus &amp; Mastery</CardDescription>
            <CardTitle className="truncate text-base font-bold">
              {recommendations.currentFocusStep
                ? `Step ${recommendations.currentFocusStep.stepNumber}: ${recommendations.currentFocusStep.title}`
                : 'Curriculum Completed!'}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-2 pt-1 text-xs">
            <span className="text-slate-500">
              {summary.masteredCount ?? 0} mastered · {summary.attemptedCount ?? 0} in progress
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-xs"
              onClick={() => handleOpenStepFromGuide(data.activeStepNumber || 1)}
            >
              <BookOpen className="h-3.5 w-3.5" /> Open Step {data.activeStepNumber || 1}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Spaced Repetition Queue</CardDescription>
            <div className="flex items-baseline justify-between gap-2">
              <CardTitle className="text-2xl font-bold">{summary.dueRevisionCount ?? 0}</CardTitle>
              {(summary.overdueRevisionCount ?? 0) > 0 ? (
                <Badge variant="destructive" className="text-[11px]">
                  {summary.overdueRevisionCount} overdue
                </Badge>
              ) : (summary.dueRevisionCount ?? 0) > 0 ? (
                <Badge variant="warning" className="text-[11px]">Due today</Badge>
              ) : (
                <Badge variant="success" className="text-[11px]">All caught up</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Schedule: +2d → +7d → +14d → +30d</span>
            <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs text-indigo-600" onClick={() => setActiveTab('revisions')}>
              Review
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Consistency &amp; Readiness</CardDescription>
            <div className="flex items-baseline justify-between gap-2">
              <CardTitle className="flex items-center gap-1.5 text-2xl font-bold">
                <Flame className="h-5 w-5 text-amber-500" />
                {summary.currentStreak ?? 0}d
              </CardTitle>
              <Badge variant="outline" className="font-mono text-xs">
                Readiness {readiness.overallScore ?? 0}/100
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-[11px] text-slate-500">
            <span>
              Today: {summary.solvedToday ?? 0} · {summary.totalTimeMinutes ?? 0} mins · {summary.activeSheetsCount ?? 0} sheets
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Adaptive Intelligent Recommended Next Problems */}
      <Card>
        <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Recommended Next Problems ({recommendations.mode === 'BEGINNER' ? 'Sequential A-to-Z Path' : recommendations.mode === 'INTERVIEW_SPRINT' ? 'Interview Sprint Priority' : 'Balanced Mastery Path'})
            </CardTitle>
            <CardDescription className="text-xs">
              Adapts from sequential step progress, prerequisite order, weak topics, and due spaced repetition.
            </CardDescription>
          </div>
          <Badge variant="purple" className="w-fit text-[11px]">
            <Target className="h-3 w-3" /> Step {data.activeStepNumber || 1} Priority
          </Badge>
        </CardHeader>

        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(recommendations.items || []).map((p, idx) => (
            <div
              key={p.id}
              className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 dark:border-slate-800 dark:bg-slate-900/40"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-500">
                    Next #{idx + 1} · Step {p.stepNumber || 1}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {p.isRevisionRecommendation ? (
                      <Badge variant="warning" className="text-[10px]">Revision Due</Badge>
                    ) : null}
                    <Badge
                      variant={p.difficulty === 'EASY' ? 'success' : p.difficulty === 'HARD' ? 'destructive' : 'warning'}
                      className="text-[10px]"
                    >
                      {p.difficulty}
                    </Badge>
                  </div>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{p.title}</h3>
                <p className="text-[11px] text-slate-500">
                  {p.topic} · {PLATFORM_LABELS[p.platform] || p.platform} · ~{p.estimatedMinutes || 25}m
                  {p.expectedTimeComplexity ? ` · ${p.expectedTimeComplexity}` : ''}
                </p>
                <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">{p.reason}</p>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {p.problemUrl ? (
                  <a href={p.problemUrl} target="_blank" rel="noopener noreferrer">
                    <Button type="button" size="sm" className="h-7 px-2.5 text-xs">
                      Solve <ExternalLink className="h-3 w-3" />
                    </Button>
                  </a>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setSelectedProblemId(p.id)}
                >
                  <Lightbulb className="h-3 w-3 text-amber-500" /> Hint &amp; Notes
                </Button>
                <Select
                  value={p.progress?.status || 'TODO'}
                  onValueChange={(nextSt) => statusMutation.mutate({ problemId: p.id, status: nextSt })}
                >
                  <SelectTrigger className="h-7 w-[122px] text-[11px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DSA_STATUS_LIST.map((st) => (
                      <SelectItem key={st} value={st}>{STATUS_META[st]?.shortLabel || st}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Main Navigation Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="min-w-0 space-y-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="curriculum" className="gap-1.5 px-2.5 py-1 text-xs">
            <Layers className="h-3.5 w-3.5" /> A-to-Z Curriculum ({summary.curatedTotal || 468})
          </TabsTrigger>
          <TabsTrigger value="revisions" className="gap-1.5 px-2.5 py-1 text-xs">
            <RotateCw className="h-3.5 w-3.5" /> Revision Queue ({summary.dueRevisionCount || 0})
          </TabsTrigger>
          <TabsTrigger value="sheets" className="gap-1.5 px-2.5 py-1 text-xs">
            <BookOpen className="h-3.5 w-3.5" /> Study Sheets ({data.studySheets?.length || 0})
          </TabsTrigger>
          <TabsTrigger value="planner" className="gap-1.5 px-2.5 py-1 text-xs">
            <CalendarDays className="h-3.5 w-3.5" /> Daily Planner &amp; AI Coach
          </TabsTrigger>
          <TabsTrigger value="analytics" className="gap-1.5 px-2.5 py-1 text-xs">
            <BarChart3 className="h-3.5 w-3.5" /> Analytics &amp; Readiness
          </TabsTrigger>
          <TabsTrigger value="guide" className="gap-1.5 px-2.5 py-1 text-xs">
            <Compass className="h-3.5 w-3.5" /> Beginner Roadmap &amp; Big-O
          </TabsTrigger>
        </TabsList>

        <TabsContent value="curriculum" className="space-y-4">
          <DsaCurriculumAccordion
            steps={steps}
            phases={phases}
            activeStepNumber={data.activeStepNumber || 1}
            activeStepProblems={data.activeStepProblems || []}
            studySheets={data.studySheets || []}
            dueIds={dueIds}
            viewMode={curriculumViewMode}
            onViewModeChange={setCurriculumViewMode}
            topicFilter={curriculumTopic}
            onTopicFilterChange={setCurriculumTopic}
            expandedSteps={expandedSteps}
            onExpandedStepsChange={setExpandedSteps}
            onStatusChange={(problemId, status) => statusMutation.mutate({ problemId, status })}
            onBookmarkToggle={(problemId, isBookmarked) =>
              bookmarkMutation.mutate({ problemId, isBookmarked })
            }
            onOpenProblem={(id) => setSelectedProblemId(id)}
            onAssignStepToSheet={(studySheetId, stepNumber) =>
              assignStepMutation.mutate({ studySheetId, stepNumber })
            }
          />
        </TabsContent>

        <TabsContent value="revisions">
          <DsaRevisionsPanel onOpenProblem={(id) => setSelectedProblemId(id)} />
        </TabsContent>

        <TabsContent value="sheets">
          <DsaSheetsPanel
            sheets={data.studySheets || []}
            steps={steps}
            onOpenNewSheet={() => setAddSheetOpen(true)}
            onOpenProblem={(id) => setSelectedProblemId(id)}
            onStatusChange={(problemId, status) => statusMutation.mutate({ problemId, status })}
          />
        </TabsContent>

        <TabsContent value="planner">
          <DsaPlannerPanel onOpenProblem={(id) => setSelectedProblemId(id)} />
        </TabsContent>

        <TabsContent value="analytics">
          <DsaDashboardCharts
            analytics={data.analytics}
            readiness={readiness}
            topicStats={data.topicStats || []}
            platformSnapshots={data.platformSnapshots || []}
            onSelectTopic={(topic) => {
              setCurriculumTopic(topic);
              setCurriculumViewMode('ALL_TABLE');
              setActiveTab('curriculum');
            }}
          />
        </TabsContent>

        <TabsContent value="guide">
          <BeginnerGuidePanel
            guide={data.beginnerFoundations}
            stepsSummary={steps}
            onOpenStep={handleOpenStepFromGuide}
          />
        </TabsContent>
      </Tabs>

      {/* Modals & Lazy Problem Detail Drawer */}
      {selectedProblemId ? (
        <DsaProblemDrawer
          problemId={selectedProblemId}
          studySheets={data.studySheets || []}
          onClose={() => setSelectedProblemId(null)}
          onProgressUpdated={invalidateAll}
          onRequestDelete={(prob) => setDeletingProblem(prob)}
        />
      ) : null}

      <AddProblemDialog
        open={addProblemOpen}
        onOpenChange={setAddProblemOpen}
        saving={createProblemMutation.isPending}
        studySheets={data.studySheets || []}
        steps={steps}
        onSubmit={async (form) => {
          await createProblemMutation.mutateAsync(form);
          return true;
        }}
      />

      <CreateSheetDialog
        open={addSheetOpen}
        onOpenChange={setAddSheetOpen}
        saving={createSheetMutation.isPending}
        onSubmit={async (form) => {
          await createSheetMutation.mutateAsync(form);
          return true;
        }}
      />

      <ExportDsaDialog open={exportOpen} onOpenChange={setExportOpen} />

      <ConfirmDsaDeleteDialog
        open={Boolean(deletingProblem)}
        onOpenChange={(o) => (!o ? setDeletingProblem(null) : null)}
        title={`Delete "${deletingProblem?.title || ''}"?`}
        description="Removes your custom problem entry and personal notes cleanly."
        saving={deleteProblemMutation.isPending}
        onConfirm={() => deleteProblemMutation.mutate(deletingProblem.id)}
      />
    </div>
  );
}

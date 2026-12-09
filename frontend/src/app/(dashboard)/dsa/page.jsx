'use client';

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Target,
  Trash2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { CODING_PLATFORMS, DSA_TOPICS } from '@placepilot/backend/constants';

const STATUS_META = {
  TODO: { label: 'To Do', variant: 'outline' },
  ATTEMPTING: { label: 'Attempting', variant: 'warning' },
  SOLVED: { label: 'Solved', variant: 'success' },
  NEEDS_REVISION: { label: 'Needs Revision', variant: 'destructive' },
};

const PLATFORM_LABELS = Object.fromEntries(CODING_PLATFORMS.map((p) => [p.id, p.name]));

const EMPTY_PROBLEM = { title: '', topic: 'Arrays', difficulty: 'MEDIUM', problemUrl: '', platform: 'LEETCODE' };
const EMPTY_SHEET = { title: '', description: '', dailyTarget: '3' };

function difficultyVariant(difficulty) {
  if (difficulty === 'EASY') return 'success';
  if (difficulty === 'HARD') return 'destructive';
  return 'warning';
}

export default function DsaTrackerPage() {
  const queryClient = useQueryClient();
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [newProb, setNewProb] = useState(EMPTY_PROBLEM);
  const [newSheet, setNewSheet] = useState(EMPTY_SHEET);
  const [saving, setSaving] = useState(false);
  const [detailProblem, setDetailProblem] = useState(null);
  const [detailForm, setDetailForm] = useState({ status: 'TODO', timeSpentMinutes: '0', solutionNotes: '', studySheetId: 'none' });

  const dsaQuery = useQuery({
    queryKey: ['dsa-tracker'],
    queryFn: async () => {
      const res = await fetch('/api/v1/dsa');
      if (!res.ok) throw new Error('Could not load your DSA tracker');
      return (await res.json()).data;
    },
  });

  const data = dsaQuery.data;
  const problems = useMemo(() => data?.problems || [], [data]);
  const studySheets = useMemo(() => data?.studySheets || [], [data]);
  const due = useMemo(() => data?.dueForRevision || [], [data]);
  const dueIds = useMemo(() => new Set(due.map((p) => p.id)), [due]);

  const topicSummary = useMemo(
    () =>
      DSA_TOPICS.map((topic) => {
        const list = problems.filter((p) => p.topic === topic);
        const solved = list.filter((p) => p.progress?.status === 'SOLVED').length;
        return { topic, total: list.length, solved };
      }),
    [problems]
  );

  const stats = useMemo(() => {
    let solved = 0;
    let attempting = 0;
    let revision = 0;
    let attempts = 0;
    for (const p of problems) {
      const status = p.progress?.status || 'TODO';
      if (status === 'SOLVED') solved += 1;
      else if (status === 'ATTEMPTING') attempting += 1;
      else if (status === 'NEEDS_REVISION') revision += 1;
      attempts += p.progress?.attempts || 0;
    }
    return { total: problems.length, solved, attempting, revision, attempts };
  }, [problems]);

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problems.filter((p) => {
      if (topicFilter !== 'ALL' && p.topic !== topicFilter) return false;
      if (difficultyFilter !== 'ALL' && p.difficulty !== difficultyFilter) return false;
      const status = p.progress?.status || 'TODO';
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;
      if (q) {
        const haystack = `${p.title} ${p.topic} ${p.platform}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [problems, topicFilter, difficultyFilter, statusFilter, search]);

  const hasFilters =
    topicFilter !== 'ALL' || difficultyFilter !== 'ALL' || statusFilter !== 'ALL' || search.trim().length > 0;

  function clearFilters() {
    setTopicFilter('ALL');
    setDifficultyFilter('ALL');
    setStatusFilter('ALL');
    setSearch('');
  }

  async function postAction(body, successMessage) {
    const res = await fetch('/api/v1/dsa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let message = 'Something went wrong. Please try again.';
      try {
        const json = await res.json();
        message = json?.error?.message || message;
      } catch {
        /* ignore parse failures */
      }
      toast.error(message);
      return null;
    }
    if (successMessage) toast.success(successMessage);
    queryClient.invalidateQueries({ queryKey: ['dsa-tracker'] });
    const json = await res.json().catch(() => null);
    return json?.data ?? true;
  }

  function updateProgress(problemId, status, extra = {}, successMessage = 'Progress updated') {
    return postAction({ action: 'UPDATE_PROGRESS', data: { problemId, status, ...extra } }, successMessage);
  }

  async function createProblem(e) {
    e.preventDefault();
    setSaving(true);
    const result = await postAction({ action: 'CREATE_PROBLEM', data: newProb }, 'Custom DSA problem added');
    setSaving(false);
    if (result) {
      setAddOpen(false);
      setNewProb(EMPTY_PROBLEM);
    }
  }

  async function createSheet(e) {
    e.preventDefault();
    setSaving(true);
    const result = await postAction(
      {
        action: 'CREATE_SHEET',
        data: {
          title: newSheet.title,
          description: newSheet.description || undefined,
          dailyTarget: Number(newSheet.dailyTarget) || 3,
        },
      },
      'Study sheet created'
    );
    setSaving(false);
    if (result) {
      setSheetOpen(false);
      setNewSheet(EMPTY_SHEET);
    }
  }

  async function deleteProblem(problem) {
    if (!window.confirm(`Delete "${problem.title}"? This cannot be undone.`)) return;
    const result = await postAction({ action: 'DELETE_PROBLEM', data: { problemId: problem.id } }, 'Problem deleted');
    if (result && detailProblem?.id === problem.id) setDetailProblem(null);
  }

  function openDetails(problem) {
    setDetailProblem(problem);
    setDetailForm({
      status: problem.progress?.status || 'TODO',
      timeSpentMinutes: String(problem.progress?.timeSpentMinutes || 0),
      solutionNotes: problem.progress?.solutionNotes || '',
      studySheetId: problem.progress?.studySheetId || 'none',
    });
  }

  async function saveDetails(e) {
    e.preventDefault();
    if (!detailProblem) return;
    setSaving(true);
    const result = await updateProgress(
      detailProblem.id,
      detailForm.status,
      {
        timeSpentMinutes: Number(detailForm.timeSpentMinutes) || 0,
        solutionNotes: detailForm.solutionNotes.trim() || null,
        studySheetId: detailForm.studySheetId === 'none' ? null : detailForm.studySheetId,
      },
      'Problem details saved'
    );
    setSaving(false);
    if (result) setDetailProblem(null);
  }

  if (dsaQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="DSA Preparation Tracker"
          description="Structured tracking across 19 core algorithm topics with spaced-repetition revision scheduling."
          breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'DSA Tracker' }]}
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="space-y-2 p-4">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-7 w-12" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (dsaQuery.isError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="DSA Preparation Tracker"
          description="Structured tracking across 19 core algorithm topics with spaced-repetition revision scheduling."
          breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'DSA Tracker' }]}
        />
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <p className="text-sm text-rose-600">Could not load your DSA tracker.</p>
            <Button variant="outline" onClick={() => dsaQuery.refetch()}>
              <RotateCw className="h-4 w-4" /> Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="DSA Preparation Tracker"
        description="Structured tracking across 19 core algorithm topics with spaced-repetition revision scheduling."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'DSA Tracker' }]}
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => setSheetOpen(true)}>
              <Layers className="h-4 w-4" /> New Study Sheet
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" /> Add Problem
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Problems Tracked', value: stats.total, icon: ListChecks, tone: 'text-indigo-600' },
          { label: 'Solved', value: stats.solved, icon: CheckCircle2, tone: 'text-emerald-600' },
          { label: 'Due for Revision', value: due.length, icon: RotateCw, tone: 'text-amber-600' },
          { label: 'Total Attempts', value: stats.attempts, icon: Target, tone: 'text-slate-600' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label}>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-slate-500">{k.label}</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{k.value}</p>
                </div>
                <Icon className={`h-5 w-5 ${k.tone}`} />
              </CardContent>
            </Card>
          );
        })}
      </div>

      {due.length > 0 ? (
        <Card className="border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <RotateCw className="h-4 w-4 text-amber-600" />
              Spaced-Repetition Queue ({due.length} due)
            </CardTitle>
            <CardDescription>Revisit these solved problems to lock in retention</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {due.slice(0, 8).map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant="outline"
                onClick={() => updateProgress(p.id, 'SOLVED', { scheduleRevision: true }, 'Revision scheduled')}
              >
                {p.title} • Mark Revised
              </Button>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Topic Mastery</CardTitle>
          <CardDescription>Tap a topic to focus the problem list</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {topicSummary.map((t) => {
              const pct = t.total > 0 ? Math.round((t.solved / t.total) * 100) : 0;
              const selected = topicFilter === t.topic;
              return (
                <button
                  key={t.topic}
                  type="button"
                  onClick={() => setTopicFilter((cur) => (cur === t.topic ? 'ALL' : t.topic))}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-500 dark:bg-indigo-950/30'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="truncate">{t.topic}</span>
                    <span className="font-mono text-slate-500">{t.solved}/{t.total}</span>
                  </div>
                  <Progress value={pct} className="mt-2 h-1.5" />
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {studySheets.length > 0 ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4 text-indigo-600" /> Study Sheets
            </CardTitle>
            <CardDescription>Group problems into focused practice sheets</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {studySheets.map((sheet) => {
              const count = problems.filter((p) => p.progress?.studySheetId === sheet.id).length;
              return (
                <div key={sheet.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{sheet.title}</p>
                      {sheet.description ? (
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{sheet.description}</p>
                      ) : null}
                    </div>
                    <Badge variant="secondary">{count} problems</Badge>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Daily target · {sheet.dailyTarget}</p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-indigo-600" /> Practice Problems
            </CardTitle>
            <CardDescription>
              {filteredProblems.length} of {problems.length} problems
              {topicFilter !== 'ALL' ? ` · ${topicFilter}` : ''}
            </CardDescription>
          </div>
          {hasFilters ? (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear Filters
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                className="pl-8"
                placeholder="Search problems, topics, platforms..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={difficultyFilter} onValueChange={setDifficultyFilter}>
              <SelectTrigger className="w-full sm:w-36"><SelectValue placeholder="Difficulty" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Difficulties</SelectItem>
                <SelectItem value="EASY">Easy</SelectItem>
                <SelectItem value="MEDIUM">Medium</SelectItem>
                <SelectItem value="HARD">Hard</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="TODO">To Do</SelectItem>
                <SelectItem value="ATTEMPTING">Attempting</SelectItem>
                <SelectItem value="SOLVED">Solved</SelectItem>
                <SelectItem value="NEEDS_REVISION">Needs Revision</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filteredProblems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
              <p className="text-sm text-slate-500">
                {problems.length === 0 ? 'No problems yet. Add your first problem to get started.' : 'No problems match these filters.'}
              </p>
              {problems.length === 0 ? (
                <Button size="sm" className="mt-3" onClick={() => setAddOpen(true)}>
                  <Plus className="h-4 w-4" /> Add Problem
                </Button>
              ) : null}
            </div>
          ) : (
            filteredProblems.map((prob) => {
              const status = prob.progress?.status || 'TODO';
              const meta = STATUS_META[status] || STATUS_META.TODO;
              const nextRevision = prob.progress?.nextRevisionDate ? new Date(prob.progress.nextRevisionDate) : null;
              const isDue = dueIds.has(prob.id);
              return (
                <div
                  key={prob.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{prob.title}</span>
                      <Badge variant={difficultyVariant(prob.difficulty)}>{prob.difficulty}</Badge>
                      <Badge variant="outline">{prob.topic}</Badge>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {isDue ? <Badge variant="warning">Revision due</Badge> : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{PLATFORM_LABELS[prob.platform] || prob.platform}</span>
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {prob.progress?.attempts || 0} attempt(s)</span>
                      {prob.progress?.timeSpentMinutes ? <span>{prob.progress.timeSpentMinutes}m spent</span> : null}
                      {nextRevision ? (
                        <span>
                          Next revision {nextRevision.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        </span>
                      ) : null}
                      {prob.problemUrl ? (
                        <a
                          href={prob.problemUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          Open <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="icon-sm"
                      variant={prob.progress?.isBookmarked ? 'default' : 'ghost'}
                      aria-label={prob.progress?.isBookmarked ? 'Remove bookmark' : 'Bookmark problem'}
                      onClick={() =>
                        updateProgress(
                          prob.id,
                          status,
                          { isBookmarked: !prob.progress?.isBookmarked },
                          prob.progress?.isBookmarked ? 'Bookmark removed' : 'Problem bookmarked'
                        )
                      }
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Edit problem details" onClick={() => openDetails(prob)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {!prob.isCurated ? (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Delete problem"
                        className="text-rose-600 hover:text-rose-700"
                        onClick={() => deleteProblem(prob)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                    <Select value={status} onValueChange={(st) => updateProgress(prob.id, st, {}, `Marked as ${STATUS_META[st]?.label || st}`)}>
                      <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="TODO">To Do</SelectItem>
                        <SelectItem value="ATTEMPTING">Attempting</SelectItem>
                        <SelectItem value="SOLVED">Solved</SelectItem>
                        <SelectItem value="NEEDS_REVISION">Needs Revision</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Personal DSA Problem</DialogTitle>
            <DialogDescription>Track a custom problem alongside the curated 19-topic catalog.</DialogDescription>
          </DialogHeader>
          <form onSubmit={createProblem} className="space-y-3">
            <div className="space-y-1">
              <Label>Problem Title *</Label>
              <Input required value={newProb.title} onChange={(e) => setNewProb({ ...newProb, title: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Topic</Label>
                <Select value={newProb.topic} onValueChange={(v) => setNewProb({ ...newProb, topic: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DSA_TOPICS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Difficulty</Label>
                <Select value={newProb.difficulty} onValueChange={(v) => setNewProb({ ...newProb, difficulty: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EASY">Easy</SelectItem>
                    <SelectItem value="MEDIUM">Medium</SelectItem>
                    <SelectItem value="HARD">Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Platform</Label>
                <Select value={newProb.platform} onValueChange={(v) => setNewProb({ ...newProb, platform: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CODING_PLATFORMS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Problem URL</Label>
                <Input
                  type="url"
                  placeholder="https://leetcode.com/problems/..."
                  value={newProb.problemUrl}
                  onChange={(e) => setNewProb({ ...newProb, problemUrl: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Adding...' : 'Add Problem'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Study Sheet</DialogTitle>
            <DialogDescription>Group problems into a focused practice plan with a daily target.</DialogDescription>
          </DialogHeader>
          <form onSubmit={createSheet} className="space-y-3">
            <div className="space-y-1">
              <Label>Sheet Title *</Label>
              <Input required value={newSheet.title} onChange={(e) => setNewSheet({ ...newSheet, title: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea
                value={newSheet.description}
                onChange={(e) => setNewSheet({ ...newSheet, description: e.target.value })}
                placeholder="e.g. 21-day graph & DP sprint"
              />
            </div>
            <div className="space-y-1">
              <Label>Daily Target</Label>
              <Input
                type="number"
                min="1"
                max="30"
                value={newSheet.dailyTarget}
                onChange={(e) => setNewSheet({ ...newSheet, dailyTarget: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Creating...' : 'Create Sheet'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(detailProblem)} onOpenChange={(open) => (!open ? setDetailProblem(null) : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="pr-6">{detailProblem?.title}</DialogTitle>
            <DialogDescription>
              {detailProblem ? `${detailProblem.topic} · ${PLATFORM_LABELS[detailProblem.platform] || detailProblem.platform}` : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveDetails} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Status</Label>
                <Select value={detailForm.status} onValueChange={(v) => setDetailForm({ ...detailForm, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TODO">To Do</SelectItem>
                    <SelectItem value="ATTEMPTING">Attempting</SelectItem>
                    <SelectItem value="SOLVED">Solved</SelectItem>
                    <SelectItem value="NEEDS_REVISION">Needs Revision</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Time Spent (minutes)</Label>
                <Input
                  type="number"
                  min="0"
                  max="1440"
                  value={detailForm.timeSpentMinutes}
                  onChange={(e) => setDetailForm({ ...detailForm, timeSpentMinutes: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Study Sheet</Label>
              <Select value={detailForm.studySheetId} onValueChange={(v) => setDetailForm({ ...detailForm, studySheetId: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No study sheet</SelectItem>
                  {studySheets.map((sheet) => (
                    <SelectItem key={sheet.id} value={sheet.id}>{sheet.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Solution Notes</Label>
              <Textarea
                value={detailForm.solutionNotes}
                onChange={(e) => setDetailForm({ ...detailForm, solutionNotes: e.target.value })}
                placeholder="Approach, complexity, pitfalls..."
              />
            </div>
            <DialogFooter className="sm:justify-between">
              {detailProblem && !detailProblem.isCurated ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-rose-600 hover:text-rose-700"
                  onClick={() => deleteProblem(detailProblem)}
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setDetailProblem(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

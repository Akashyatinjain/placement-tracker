'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Code2,
  Download,
  ExternalLink,
  FolderKanban,
  Layers,
  ListTodo,
  Pencil,
  Plus,
  RefreshCw,
  Route,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { TrackExplorerBuilder } from '@/features/roadmap/track-explorer-card';
import { ConfirmDeleteDialog, MilestoneFormDialog } from '@/features/roadmap/roadmap-dialogs';
import { cn } from '@/utils/cn';

function getMilestonePhase(weekNumber, totalWeeks) {
  const safeTotal = Math.max(totalWeeks, 1);
  const foundationsCutoff = Math.ceil(safeTotal * 0.35);
  const capstoneStart = Math.ceil(safeTotal * 0.65);

  if (weekNumber <= foundationsCutoff) {
    return { id: 'PHASE_1', label: 'Phase 1: Foundations', shortLabel: 'Foundations' };
  }
  if (weekNumber <= capstoneStart) {
    return { id: 'PHASE_2', label: 'Phase 2: Applied Build', shortLabel: 'Applied Build' };
  }
  return { id: 'PHASE_3', label: 'Phase 3: Interview & Capstone', shortLabel: 'Interview & Capstone' };
}

function buildMarkdownExport(roadmap, completedCount, totalCount) {
  const lines = [
    `# ${roadmap.targetRole} — ${roadmap.durationDays}-Day Career Roadmap`,
    '',
    `- **Study Pace:** ${roadmap.hoursPerWeek} hours / week`,
    `- **Progress:** ${completedCount} / ${totalCount} weeks completed`,
    `- **Owned Skills:** ${(roadmap.currentSkills || []).join(', ') || 'None recorded yet'}`,
    `- **Focus Skill Gaps:** ${(roadmap.missingSkills || []).join(', ') || 'None'}`,
    '',
    '## Weekly Milestones',
    '',
  ];

  for (const m of roadmap.milestones || []) {
    lines.push(`### [${m.isCompleted ? 'x' : ' '}] Week ${m.weekNumber}: ${m.title}`);
    if (m.description) lines.push(m.description);
    if (m.topics?.length) lines.push(`- **Topics:** ${m.topics.join(', ')}`);
    if (m.projects?.length) lines.push(`- **Deliverables:** ${m.projects.join(' | ')}`);
    if (m.dsaGoal) lines.push(`- **DSA Goal:** ${m.dsaGoal}`);
    lines.push('');
  }

  return lines.join('\n');
}

function RoadmapLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-20 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl lg:col-span-4" />
      </div>
    </div>
  );
}

export function CareerRoadmapWorkspace() {
  const queryClient = useQueryClient();
  const [selectedRoadmapId, setSelectedRoadmapId] = useState(null);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState(null);
  const [activeTab, setActiveTab] = useState('path');
  const [phaseFilter, setPhaseFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [milestoneModal, setMilestoneModal] = useState({ open: false, mode: 'edit', milestone: null });
  const [deleteDialog, setDeleteDialog] = useState({ open: false, type: 'roadmap', targetId: null, label: '' });
  const [paceHoursInput, setPaceHoursInput] = useState('');

  const roadmapQuery = useQuery({
    queryKey: ['roadmaps'],
    queryFn: async () => {
      const res = await fetch('/api/v1/ai/career-roadmap');
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message || 'Could not load career roadmaps');
      }
      return (await res.json()).data;
    },
  });

  const payload = roadmapQuery.data || {};
  const roadmaps = useMemo(() => payload.roadmaps || [], [payload.roadmaps]);
  const tracks = useMemo(() => payload.tracks || [], [payload.tracks]);
  const ownedSkills = useMemo(() => payload.ownedSkills || [], [payload.ownedSkills]);
  const aiAvailable = Boolean(payload.aiAvailable);
  const aiConsent = Boolean(payload.aiConsent);

  const active = useMemo(() => {
    if (roadmaps.length === 0) return null;
    if (selectedRoadmapId) {
      const found = roadmaps.find((r) => r.id === selectedRoadmapId);
      if (found) return found;
    }
    return roadmaps.find((r) => r.isActive) || roadmaps[0];
  }, [roadmaps, selectedRoadmapId]);

  const activeTrack = useMemo(() => {
    if (!active) return null;
    return (
      tracks.find(
        (t) =>
          t.name.toLowerCase() === active.targetRole.toLowerCase() ||
          t.id.toLowerCase() === active.targetRole.toLowerCase()
      ) || null
    );
  }, [tracks, active]);

  const milestones = useMemo(() => active?.milestones || [], [active]);
  const totalCount = milestones.length;
  const completedCount = milestones.filter((m) => m.isCompleted).length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const remainingWeeks = Math.max(0, totalCount - completedCount);
  const remainingHours = active ? remainingWeeks * active.hoursPerWeek : 0;
  const estimatedCompletionLabel = useMemo(() => {
    if (!active) return '—';
    if (remainingWeeks === 0 && totalCount > 0) return 'Completed';
    const target = new Date();
    target.setDate(target.getDate() + remainingWeeks * 7);
    return target.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }, [active, remainingWeeks, totalCount]);

  const readinessMetrics = useMemo(() => {
    const ownedCount = active?.currentSkills?.length || 0;
    const missingCount = active?.missingSkills?.length || 0;
    const denom = ownedCount + missingCount;
    const pct = denom > 0 ? Math.round((ownedCount / denom) * 100) : 0;
    return { ownedCount, missingCount, denom, pct };
  }, [active]);

  const phaseSummaries = useMemo(() => {
    const groups = {
      PHASE_1: { id: 'PHASE_1', label: 'Phase 1: Foundations', total: 0, completed: 0 },
      PHASE_2: { id: 'PHASE_2', label: 'Phase 2: Applied Build', total: 0, completed: 0 },
      PHASE_3: { id: 'PHASE_3', label: 'Phase 3: Interview & Capstone', total: 0, completed: 0 },
    };
    for (const m of milestones) {
      const p = getMilestonePhase(m.weekNumber, totalCount);
      groups[p.id].total += 1;
      if (m.isCompleted) groups[p.id].completed += 1;
    }
    return Object.values(groups);
  }, [milestones, totalCount]);

  const filteredMilestones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return milestones.filter((m) => {
      const phase = getMilestonePhase(m.weekNumber, totalCount);
      if (phaseFilter !== 'ALL' && phase.id !== phaseFilter) return false;
      if (statusFilter === 'PENDING' && m.isCompleted) return false;
      if (statusFilter === 'COMPLETED' && !m.isCompleted) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        (m.dsaGoal || '').toLowerCase().includes(q) ||
        (m.topics || []).some((t) => t.toLowerCase().includes(q)) ||
        (m.projects || []).some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [milestones, totalCount, phaseFilter, statusFilter, searchQuery]);

  const inspectedMilestone = useMemo(() => {
    if (milestones.length === 0) return null;
    if (selectedMilestoneId) {
      const found = milestones.find((m) => m.id === selectedMilestoneId);
      if (found) return found;
    }
    return milestones.find((m) => !m.isCompleted) || milestones[0];
  }, [milestones, selectedMilestoneId]);

  const missingSkillToWeekMap = useMemo(() => {
    const map = new Map();
    for (const skill of active?.missingSkills || []) {
      const norm = skill.toLowerCase();
      const matchingWeeks = milestones
        .filter((m) =>
          (m.topics || []).some((t) => t.toLowerCase().includes(norm)) ||
          m.title.toLowerCase().includes(norm)
        )
        .map((m) => m.weekNumber);
      map.set(skill, matchingWeeks);
    }
    return map;
  }, [active, milestones]);

  async function apiRequest(url, options) {
    const res = await fetch(url, options);
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(json?.error?.message || 'Request failed');
    }
    return json?.data;
  }

  async function handleGenerateRoadmap(formValues) {
    setGenerating(true);
    try {
      const created = await apiRequest('/api/v1/ai/career-roadmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formValues),
      });
      toast.success(
        created?.aiEnhanced
          ? `AI-tailored ${created.durationDays}-day roadmap generated`
          : `Generated ${created?.durationDays}-day ${created?.targetRole} roadmap`
      );
      setGeneratorOpen(false);
      setSelectedRoadmapId(created?.id || null);
      setSelectedMilestoneId(created?.milestones?.[0]?.id || null);
      setPaceHoursInput('');
      await queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setGenerating(false);
    }
  }

  async function toggleMilestone(m) {
    try {
      await apiRequest('/api/v1/ai/career-roadmap', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ milestoneId: m.id, isCompleted: !m.isCompleted }),
      });
      toast.success(!m.isCompleted ? `Week ${m.weekNumber} marked complete` : `Week ${m.weekNumber} reopened`);
      await queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function handleSaveMilestoneForm(values) {
    if (!active) return;
    setBusyAction(true);
    try {
      if (milestoneModal.mode === 'create') {
        const created = await apiRequest('/api/v1/ai/career-roadmap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'ADD_MILESTONE',
            roadmapId: active.id,
            ...values,
          }),
        });
        toast.success(`Added Week ${created.weekNumber} milestone`);
        setSelectedMilestoneId(created.id);
      } else {
        await apiRequest('/api/v1/ai/career-roadmap', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(values),
        });
        toast.success(`Updated Week ${values.weekNumber} milestone`);
      }
      setMilestoneModal({ open: false, mode: 'edit', milestone: null });
      await queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleRoadmapSettingsUpdate(patchBody, successMessage) {
    if (!active) return;
    setBusyAction(true);
    try {
      await apiRequest('/api/v1/ai/career-roadmap', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roadmapId: active.id, ...patchBody }),
      });
      toast.success(successMessage);
      setPaceHoursInput('');
      await queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSyncMilestoneToTasks(milestone) {
    setBusyAction(true);
    try {
      const res = await apiRequest('/api/v1/ai/career-roadmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SYNC_TO_TASKS', milestoneId: milestone.id }),
      });
      if (res.createdCount > 0) {
        toast.success(`Added ${res.createdCount} preparation task${res.createdCount > 1 ? 's' : ''} to Tasks`);
      } else {
        toast.info('This week is already synced in your Tasks checklist');
      }
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleConfirmDelete() {
    setBusyAction(true);
    try {
      if (deleteDialog.type === 'milestone') {
        await apiRequest(`/api/v1/ai/career-roadmap?milestoneId=${encodeURIComponent(deleteDialog.targetId)}`, {
          method: 'DELETE',
        });
        toast.success('Milestone removed from roadmap');
        if (selectedMilestoneId === deleteDialog.targetId) {
          setSelectedMilestoneId(null);
        }
      } else {
        await apiRequest(`/api/v1/ai/career-roadmap?id=${encodeURIComponent(deleteDialog.targetId)}`, {
          method: 'DELETE',
        });
        toast.success('Career roadmap deleted');
        if (selectedRoadmapId === deleteDialog.targetId) {
          setSelectedRoadmapId(null);
          setSelectedMilestoneId(null);
        }
      }
      setDeleteDialog({ open: false, type: 'roadmap', targetId: null, label: '' });
      await queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyAction(false);
    }
  }

  function handleExportMarkdown() {
    if (!active) return;
    const content = buildMarkdownExport(active, completedCount, totalCount);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `placepilot-${active.targetRole.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${active.durationDays}d.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success('Roadmap exported as Markdown');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Career Roadmap"
        description="Analyze live skill gaps across 11 engineering tracks and follow an editable 30, 60, or 90-day preparation roadmap."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Career Roadmap' }]}
        actions={
          <>
            {active ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busyAction}
                  onClick={() =>
                    handleRoadmapSettingsUpdate(
                      { refreshSkillGap: true },
                      'Skill gap re-evaluated against your profile'
                    )
                  }
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh Skill Gap
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={handleExportMarkdown}>
                  <Download className="h-3.5 w-3.5" />
                  Export Plan
                </Button>
              </>
            ) : null}
            <Button size="sm" onClick={() => setGeneratorOpen(true)}>
              <Plus className="h-4 w-4" />
              New Roadmap
            </Button>
          </>
        }
      />

      {roadmapQuery.isLoading ? (
        <RoadmapLoadingSkeleton />
      ) : roadmapQuery.isError ? (
        <Card className="border-rose-200 dark:border-rose-900">
          <CardContent className="flex flex-col items-center justify-between gap-4 p-6 sm:flex-row">
            <div>
              <p className="font-semibold text-rose-700 dark:text-rose-400">Unable to load career roadmaps</p>
              <p className="text-sm text-slate-600 dark:text-slate-400">{roadmapQuery.error.message}</p>
            </div>
            <Button variant="outline" onClick={() => roadmapQuery.refetch()}>
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : !active ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Route className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Choose Your Target Career Track
            </CardTitle>
            <CardDescription>
              Each track automatically compares required skills against your PlacePilot profile, programming languages, and portfolio projects.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TrackExplorerBuilder
              tracks={tracks}
              ownedSkillsCount={ownedSkills.length}
              aiAvailable={aiAvailable}
              aiConsent={aiConsent}
              submitting={generating}
              onGenerate={handleGenerateRoadmap}
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Saved Roadmaps Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Your Roadmaps ({roadmaps.length})
              </span>
              {roadmaps.map((rm) => {
                const rmTotal = rm.milestones?.length || 0;
                const rmDone = (rm.milestones || []).filter((m) => m.isCompleted).length;
                const rmPct = rmTotal > 0 ? Math.round((rmDone / rmTotal) * 100) : 0;
                const isSelected = active.id === rm.id;
                return (
                  <div key={rm.id} className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoadmapId(rm.id);
                        setSelectedMilestoneId(null);
                        setPaceHoursInput('');
                      }}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                      )}
                    >
                      <span>{rm.targetRole}</span>
                      <Badge variant="outline" className="px-1.5 py-0 font-mono text-[10px]">
                        {rm.durationDays}d
                      </Badge>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {rmPct}%
                      </span>
                      {rm.isActive ? (
                        <Badge variant="success" className="px-1.5 py-0 text-[10px]">
                          Primary
                        </Badge>
                      ) : null}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              {!active.isActive ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busyAction}
                  onClick={() =>
                    handleRoadmapSettingsUpdate(
                      { isActive: true },
                      `${active.targetRole} set as primary active roadmap`
                    )
                  }
                >
                  Set as Primary
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                onClick={() =>
                  setDeleteDialog({
                    open: true,
                    type: 'roadmap',
                    targetId: active.id,
                    label: `${active.targetRole} (${active.durationDays}-Day Roadmap)`,
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Plan
              </Button>
            </div>
          </div>

          {/* 4-Column Full-Width KPI Summary Strip */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Milestone Progress</CardDescription>
                <div className="flex items-baseline justify-between">
                  <CardTitle className="font-mono text-2xl">{progressPct}%</CardTitle>
                  <Badge variant="default">
                    {completedCount}/{totalCount} weeks
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <Progress value={progressPct} className="h-2" />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Track Skill Readiness</CardDescription>
                <div className="flex items-baseline justify-between">
                  <CardTitle className="font-mono text-2xl">{readinessMetrics.pct}%</CardTitle>
                  <Badge variant={readinessMetrics.pct >= 50 ? 'success' : 'warning'}>
                    {readinessMetrics.ownedCount}/{readinessMetrics.denom} matched
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {readinessMetrics.missingCount > 0
                    ? `${readinessMetrics.missingCount} core gaps scheduled into your plan`
                    : 'All core track skills matched — focus on depth & mocks'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Weekly Study Budget</CardDescription>
                <div className="flex items-baseline justify-between">
                  <CardTitle className="font-mono text-2xl">{active.hoursPerWeek} hrs/wk</CardTitle>
                  <Badge variant="outline" className="font-mono">
                    {remainingHours} hrs left
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Est. completion: <span className="font-medium text-slate-700 dark:text-slate-200">{estimatedCompletionLabel}</span>
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Target Career Track</CardDescription>
                <div className="flex items-baseline justify-between gap-2">
                  <CardTitle className="truncate text-lg">{active.targetRole}</CardTitle>
                  <Badge variant="purple">{active.durationDays} Days</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                  {activeTrack?.summary || 'Structured weekly learning, project & interview roadmap.'}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Full-Page Tabbed Workspace */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
                <TabsTrigger value="path" className="gap-1.5">
                  <Route className="h-3.5 w-3.5" />
                  Visual Path & Weekly Schedule
                </TabsTrigger>
                <TabsTrigger value="skills" className="gap-1.5">
                  <Target className="h-3.5 w-3.5" />
                  Skill Gap & Interview Matrix
                </TabsTrigger>
                <TabsTrigger value="projects" className="gap-1.5">
                  <FolderKanban className="h-3.5 w-3.5" />
                  Projects & Deliverables
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setMilestoneModal({ open: true, mode: 'create', milestone: null })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Custom Week
                </Button>
                <Button size="sm" variant="ghost" asChild>
                  <Link href="/assistant">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    Ask AI Assistant
                  </Link>
                </Button>
              </div>
            </div>

            {/* TAB 1: FULL-PAGE MASTER-DETAIL VISUAL ROADMAP */}
            <TabsContent value="path" className="space-y-5">
              {/* Phase Progress Stepper */}
              <div className="grid gap-3 md:grid-cols-3">
                {phaseSummaries.map((phase, idx) => {
                  const pct = phase.total > 0 ? Math.round((phase.completed / phase.total) * 100) : 0;
                  const isFiltered = phaseFilter === phase.id;
                  return (
                    <button
                      key={phase.id}
                      type="button"
                      onClick={() => setPhaseFilter(isFiltered ? 'ALL' : phase.id)}
                      className={cn(
                        'rounded-xl border p-3.5 text-left transition-all',
                        isFiltered
                          ? 'border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/15 dark:border-indigo-400 dark:bg-indigo-950/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                      )}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {idx + 1}. {phase.label}
                        </span>
                        <span className="font-mono text-slate-500">
                          {phase.completed}/{phase.total}
                        </span>
                      </div>
                      <Progress value={pct} className="mt-2.5 h-1.5" />
                    </button>
                  );
                })}
              </div>

              {/* Filter & Search Toolbar */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { key: 'ALL', label: `All (${totalCount})` },
                    { key: 'PENDING', label: `Remaining (${totalCount - completedCount})` },
                    { key: 'COMPLETED', label: `Completed (${completedCount})` },
                  ].map((item) => (
                    <Button
                      key={item.key}
                      type="button"
                      size="sm"
                      variant={statusFilter === item.key ? 'default' : 'ghost'}
                      onClick={() => setStatusFilter(item.key)}
                    >
                      {item.label}
                    </Button>
                  ))}
                  {phaseFilter !== 'ALL' ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => setPhaseFilter('ALL')}>
                      Clear Phase Filter
                    </Button>
                  ) : null}
                </div>
                <div className="w-full sm:w-72">
                  <Input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search milestones, topics, DSA..."
                    aria-label="Search roadmap milestones"
                  />
                </div>
              </div>

              {/* Split View: Interactive Visual Timeline + Sticky Week Inspector */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-7 xl:col-span-8">
                  {filteredMilestones.length === 0 ? (
                    <EmptyState
                      icon={Route}
                      title="No milestones match your filters"
                      description="Clear your search or phase filter, or add a custom milestone week."
                    />
                  ) : (
                    filteredMilestones.map((m, idx) => {
                      const phase = getMilestonePhase(m.weekNumber, totalCount);
                      const isInspected = inspectedMilestone?.id === m.id;
                      return (
                        <div key={m.id} className="relative flex gap-3 sm:gap-4">
                          {/* Timeline vertical connector */}
                          <div className="flex flex-col items-center pt-5">
                            <button
                              type="button"
                              aria-label={`Inspect Week ${m.weekNumber}`}
                              onClick={() => setSelectedMilestoneId(m.id)}
                              className={cn(
                                'z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors',
                                m.isCompleted
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : isInspected
                                    ? 'border-indigo-600 bg-indigo-600 text-white ring-4 ring-indigo-600/15'
                                    : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              )}
                            >
                              {m.isCompleted ? <CheckCircle2 className="h-4 w-4" /> : m.weekNumber}
                            </button>
                            {idx < filteredMilestones.length - 1 ? (
                              <div className="mt-1 w-0.5 flex-1 bg-slate-200 dark:bg-slate-800" />
                            ) : null}
                          </div>

                          {/* Milestone Node Card */}
                          <div
                            onClick={() => setSelectedMilestoneId(m.id)}
                            className={cn(
                              'mb-2 flex-1 cursor-pointer rounded-xl border bg-white p-4 transition-all dark:bg-slate-900',
                              isInspected
                                ? 'border-indigo-600 ring-2 ring-indigo-600/15 dark:border-indigo-400'
                                : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className="pt-0.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Checkbox
                                  checked={m.isCompleted}
                                  onCheckedChange={() => toggleMilestone(m)}
                                  aria-label={`Mark Week ${m.weekNumber} complete`}
                                />
                              </div>

                              <div className="min-w-0 flex-1 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className="font-mono text-[11px]">
                                      Week {m.weekNumber}
                                    </Badge>
                                    <Badge variant="secondary" className="text-[11px]">
                                      {phase.shortLabel}
                                    </Badge>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedMilestoneId(m.id)}
                                      className={cn(
                                        'text-left text-sm font-semibold hover:text-indigo-600 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:hover:text-indigo-400',
                                        m.isCompleted
                                          ? 'text-slate-400 line-through'
                                          : 'text-slate-900 dark:text-slate-100'
                                      )}
                                    >
                                      {m.title}
                                    </button>
                                  </div>

                                  <div
                                    className="flex items-center gap-1"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <Button
                                      type="button"
                                      size="icon-sm"
                                      variant="ghost"
                                      aria-label={`Edit Week ${m.weekNumber}`}
                                      onClick={() =>
                                        setMilestoneModal({ open: true, mode: 'edit', milestone: m })
                                      }
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      type="button"
                                      size="icon-sm"
                                      variant="ghost"
                                      aria-label={`Delete Week ${m.weekNumber}`}
                                      onClick={() =>
                                        setDeleteDialog({
                                          open: true,
                                          type: 'milestone',
                                          targetId: m.id,
                                          label: `Week ${m.weekNumber}: ${m.title}`,
                                        })
                                      }
                                    >
                                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                                    </Button>
                                  </div>
                                </div>

                                {m.description ? (
                                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                    {m.description}
                                  </p>
                                ) : null}

                                <div className="flex flex-wrap gap-1.5">
                                  {(m.topics || []).map((topic) => (
                                    <Badge
                                      key={topic}
                                      variant={topic.startsWith('Interview Prep:') ? 'purple' : 'default'}
                                      className="text-[11px]"
                                    >
                                      {topic}
                                    </Badge>
                                  ))}
                                </div>

                                <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-2 text-xs dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                                  {m.projects?.length > 0 ? (
                                    <span className="truncate font-medium text-indigo-600 dark:text-indigo-400">
                                      Build: {m.projects[0]}
                                    </span>
                                  ) : (
                                    <span />
                                  )}
                                  {m.dsaGoal ? (
                                    <Badge variant="outline" className="w-fit shrink-0 font-normal">
                                      DSA: {m.dsaGoal}
                                    </Badge>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Right Sticky Inspector + Pace Adjuster */}
                <div className="space-y-4 lg:col-span-5 xl:col-span-4">
                  <div className="space-y-4 lg:sticky lg:top-20">
                    {inspectedMilestone ? (
                      <Card>
                        <CardHeader className="border-b border-slate-100 pb-3 dark:border-slate-800">
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="default" className="font-mono">
                              Week {inspectedMilestone.weekNumber} Inspector
                            </Badge>
                            <Badge variant={inspectedMilestone.isCompleted ? 'success' : 'warning'}>
                              {inspectedMilestone.isCompleted ? 'Completed' : 'In Progress'}
                            </Badge>
                          </div>
                          <CardTitle className="pt-1 text-base">{inspectedMilestone.title}</CardTitle>
                          <CardDescription>
                            {getMilestonePhase(inspectedMilestone.weekNumber, totalCount).label}
                          </CardDescription>
                        </CardHeader>

                        <CardContent className="space-y-4 pt-4">
                          {inspectedMilestone.description ? (
                            <div className="space-y-1">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Weekly Objective
                              </p>
                              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                {inspectedMilestone.description}
                              </p>
                            </div>
                          ) : null}

                          {inspectedMilestone.topics?.length > 0 ? (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Focus Topics & Interview Prep
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {inspectedMilestone.topics.map((t) => (
                                  <Badge
                                    key={t}
                                    variant={t.startsWith('Interview Prep:') ? 'purple' : 'secondary'}
                                  >
                                    {t}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          ) : null}

                          {inspectedMilestone.projects?.length > 0 ? (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Project Deliverable
                              </p>
                              <ul className="space-y-1">
                                {inspectedMilestone.projects.map((p) => (
                                  <li
                                    key={p}
                                    className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-2.5 text-xs text-slate-800 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-slate-200"
                                  >
                                    {p}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}

                          {inspectedMilestone.dsaGoal ? (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                DSA Target
                              </p>
                              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-800">
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {inspectedMilestone.dsaGoal}
                                </span>
                                <Link
                                  href="/dsa"
                                  className="inline-flex shrink-0 items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                                >
                                  DSA <ExternalLink className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>
                          ) : null}

                          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                            <Button
                              type="button"
                              size="sm"
                              variant={inspectedMilestone.isCompleted ? 'outline' : 'default'}
                              onClick={() => toggleMilestone(inspectedMilestone)}
                            >
                              {inspectedMilestone.isCompleted ? (
                                <>
                                  <Circle className="h-3.5 w-3.5" />
                                  Reopen Week
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Mark Complete
                                </>
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyAction}
                              onClick={() => handleSyncMilestoneToTasks(inspectedMilestone)}
                            >
                              <ListTodo className="h-3.5 w-3.5" />
                              Add to Tasks
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setMilestoneModal({
                                  open: true,
                                  mode: 'edit',
                                  milestone: inspectedMilestone,
                                })
                              }
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit Week
                            </Button>
                            <Button type="button" size="sm" variant="outline" asChild>
                              <Link href="/interviews/mock">
                                <Sparkles className="h-3.5 w-3.5" />
                                Mock Prep
                              </Link>
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ) : null}

                    {/* Adjustable Study Pace Card */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="flex items-center gap-2 text-sm">
                          <Clock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                          Adjust Available Weekly Time
                        </CardTitle>
                        <CardDescription>
                          Update your weekly hours to automatically rescale remaining DSA targets.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const nextHrs = Math.min(
                              60,
                              Math.max(3, Number(paceHoursInput || active.hoursPerWeek) || 15)
                            );
                            handleRoadmapSettingsUpdate(
                              { hoursPerWeek: nextHrs },
                              `Updated pace to ${nextHrs} hrs/week & rescaled remaining weeks`
                            );
                          }}
                          className="flex items-end gap-2"
                        >
                          <div className="flex-1 space-y-1">
                            <Label htmlFor="adjust-pace-hrs" className="text-xs">
                              Hours / Week (3–60)
                            </Label>
                            <Input
                              id="adjust-pace-hrs"
                              type="number"
                              min={3}
                              max={60}
                              value={paceHoursInput || String(active.hoursPerWeek)}
                              onChange={(e) => setPaceHoursInput(e.target.value)}
                            />
                          </div>
                          <Button type="submit" size="sm" disabled={busyAction}>
                            Update Pace
                          </Button>
                        </form>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: SKILLS GAP & INTERVIEW READINESS MATRIX */}
            <TabsContent value="skills" className="space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      Core Skills Coverage Matrix
                    </CardTitle>
                    <CardDescription>
                      Compared against your profile skills ({ownedSkills.length} total recorded).
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Verified Owned Skills ({(active.currentSkills || []).length})
                      </p>
                      {(active.currentSkills || []).length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No core skills for {active.targetRole} matched yet. Update your skills in Onboarding or add project stacks.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {active.currentSkills.map((skill) => (
                            <Badge key={skill} variant="success">
                              ✓ {skill}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        Priority Skill Gaps ({(active.missingSkills || []).length})
                      </p>
                      {(active.missingSkills || []).length === 0 ? (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400">
                          All core skills for {active.targetRole} are already covered in your profile!
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {active.missingSkills.map((skill) => {
                            const weeks = missingSkillToWeekMap.get(skill) || [];
                            return (
                              <div
                                key={skill}
                                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                              >
                                <span className="font-medium text-slate-900 dark:text-slate-100">{skill}</span>
                                <span className="text-slate-500">
                                  {weeks.length > 0 ? `Covered in Week ${weeks.join(', ')}` : 'Scheduled in plan'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <Button type="button" size="sm" variant="outline" asChild>
                        <Link href="/onboarding">
                          Update Profile Skills <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyAction}
                        onClick={() =>
                          handleRoadmapSettingsUpdate(
                            { refreshSkillGap: true },
                            'Refreshed skill readiness from your profile'
                          )
                        }
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Sync Now
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <BookOpen className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                      Interview & DSA Preparation Focus
                    </CardTitle>
                    <CardDescription>
                      High-signal evaluation themes and problem patterns for {active.targetRole}.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Role Interview Topics
                      </p>
                      <ul className="space-y-2">
                        {(activeTrack?.interviewTopics || []).map((topic) => (
                          <li
                            key={topic}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">{topic}</span>
                            <Badge variant="purple">Interview</Badge>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Priority DSA Focus Areas
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {(activeTrack?.dsaFocus || []).map((dsa) => (
                          <Badge key={dsa} variant="default" className="gap-1">
                            <Code2 className="h-3 w-3" />
                            {dsa}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <Button size="sm" asChild>
                        <Link href="/interviews/mock">
                          <Sparkles className="h-3.5 w-3.5" />
                          Launch AI Mock Interview
                        </Link>
                      </Button>
                      <Button size="sm" variant="outline" asChild>
                        <Link href="/interviews">Question Bank</Link>
                      </Button>
                      <Button size="sm" variant="outline" asChild>
                        <Link href="/dsa">Open DSA Tracker</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* TAB 3: RECOMMENDED PORTFOLIO PROJECTS & WEEKLY DELIVERABLES */}
            <TabsContent value="projects" className="space-y-6">
              {activeTrack?.recommendedProjects?.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-3">
                  {activeTrack.recommendedProjects.map((proj) => (
                    <Card key={proj.title}>
                      <CardHeader className="pb-2">
                        <Badge variant="outline" className="w-fit text-[10px]">
                          {proj.level} Project
                        </Badge>
                        <CardTitle className="pt-1 text-base">{proj.title}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {proj.description}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : null}

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Weekly Deliverables Checklist</CardTitle>
                  <CardDescription>
                    Every concrete build artifact across your {totalCount}-week {active.targetRole} plan.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {milestones.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3">
                        <Checkbox
                          checked={m.isCompleted}
                          onCheckedChange={() => toggleMilestone(m)}
                          className="mt-0.5"
                        />
                        <div className="space-y-0.5">
                          <p className={cn('text-sm font-medium', m.isCompleted && 'text-slate-400 line-through')}>
                            Week {m.weekNumber}: {m.projects?.[0] || m.title}
                          </p>
                          <p className="text-xs text-slate-500">{m.dsaGoal}</p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSelectedMilestoneId(m.id);
                          setActiveTab('path');
                        }}
                      >
                        Inspect Week
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}

      {/* New Roadmap Generator Dialog */}
      <Dialog open={generatorOpen} onOpenChange={setGeneratorOpen}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Generate Personalized Career Roadmap</DialogTitle>
            <DialogDescription>
              Select any of the 11 engineering tracks, compare live skill gaps, and build an adjustable 30, 60, or 90-day preparation plan.
            </DialogDescription>
          </DialogHeader>
          <TrackExplorerBuilder
            tracks={tracks}
            ownedSkillsCount={ownedSkills.length}
            aiAvailable={aiAvailable}
            aiConsent={aiConsent}
            initialTrackId={activeTrack?.id || 'FULLSTACK_DEVELOPER'}
            submitting={generating}
            onGenerate={handleGenerateRoadmap}
          />
        </DialogContent>
      </Dialog>

      {/* Edit / Create Milestone Dialog */}
      {milestoneModal.open ? (
        <MilestoneFormDialog
          key={milestoneModal.milestone?.id || 'create-milestone'}
          open={milestoneModal.open}
          onOpenChange={(open) => setMilestoneModal((prev) => ({ ...prev, open }))}
          mode={milestoneModal.mode}
          initialValues={milestoneModal.milestone}
          defaultWeekNumber={totalCount + 1}
          submitting={busyAction}
          onSave={handleSaveMilestoneForm}
        />
      ) : null}

      {/* Confirm Delete Dialog */}
      <ConfirmDeleteDialog
        open={deleteDialog.open}
        onOpenChange={(open) => setDeleteDialog((prev) => ({ ...prev, open }))}
        title={deleteDialog.type === 'milestone' ? 'Remove Roadmap Milestone?' : 'Delete Career Roadmap?'}
        description={`This will permanently remove "${deleteDialog.label}". Existing Tasks already added to your checklist will remain untouched.`}
        confirmLabel={deleteDialog.type === 'milestone' ? 'Remove Milestone' : 'Delete Roadmap'}
        submitting={busyAction}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

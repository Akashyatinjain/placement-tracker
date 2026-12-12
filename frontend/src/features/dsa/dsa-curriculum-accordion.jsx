'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Filter,
  Layers,
  Lightbulb,
  Pencil,
  Play,
  RotateCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CODING_PLATFORMS, DSA_SOLVED_STATUSES, DSA_TOPICS } from '@placepilot/backend/constants';
import { fetchApiData } from '@/lib/api-query';
import { DSA_STATUS_LIST, PLATFORM_LABELS, STATUS_META } from '@/features/dsa/dsa-dialogs';

const SOLVED_SET = new Set(DSA_SOLVED_STATUSES);

function difficultyVariant(difficulty) {
  if (difficulty === 'EASY') return 'success';
  if (difficulty === 'HARD') return 'destructive';
  return 'warning';
}

function ProblemTenColTable({
  problems = [],
  dueIds,
  onStatusChange,
  onBookmarkToggle,
  onOpenProblem,
}) {
  if (problems.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800">
        No problems match your current filters.
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
      <Table className="text-xs [&_th]:h-9 [&_th]:px-1.5 [&_td]:px-1.5 [&_td]:py-2">
        <TableHeader>
          <TableRow className="bg-slate-50/80 dark:bg-slate-900/60">
            <TableHead className="w-[122px]">Status</TableHead>
            <TableHead className="min-w-[145px]">Problem</TableHead>
            <TableHead className="w-[68px]">Diff</TableHead>
            <TableHead className="hidden xl:table-cell max-w-[130px]">Pattern</TableHead>
            <TableHead className="hidden lg:table-cell w-[86px]">Platform</TableHead>
            <TableHead className="w-[72px]">Solve</TableHead>
            <TableHead className="w-[58px]">Hint</TableHead>
            <TableHead className="hidden md:table-cell w-[64px]">Revision</TableHead>
            <TableHead className="w-[62px]">Notes</TableHead>
            <TableHead className="w-[40px] text-center">Save</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {problems.map((p) => {
            const st = p.progress?.status || 'TODO';
            const isBookmarked = Boolean(p.progress?.isBookmarked);
            const hasNotes = Boolean(p.progress?.hasNotes);
            const isRevisionDue = st === 'NEEDS_REVISION' || dueIds?.has(p.id);
            const nextRevDate = p.progress?.nextRevisionDate;

            return (
              <TableRow
                key={p.id}
                className={
                  SOLVED_SET.has(st)
                    ? 'bg-emerald-50/25 dark:bg-emerald-950/10'
                    : isRevisionDue
                      ? 'bg-amber-50/30 dark:bg-amber-950/10'
                      : ''
                }
              >
                {/* 1. Status */}
                <TableCell>
                  <Select value={st} onValueChange={(nextSt) => onStatusChange?.(p.id, nextSt)}>
                    <SelectTrigger
                      aria-label={`Status for ${p.title}`}
                      className="h-7 w-[116px] px-2 text-[11px]"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DSA_STATUS_LIST.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {STATUS_META[opt]?.label || opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>

                {/* 2. Problem */}
                <TableCell className="max-w-[230px]">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenProblem?.(p.id)}
                        className="text-left text-xs font-semibold leading-snug text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                      >
                        {p.title}
                      </button>
                      {p.isCoreMilestone ? (
                        <Badge variant="purple" className="shrink-0 whitespace-nowrap text-[9px]">Milestone</Badge>
                      ) : null}
                      {p.progress?.dataOrigin === 'SYNCED' ? (
                        <Badge variant="success" className="shrink-0 whitespace-nowrap text-[9px]">Synced</Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                      <span>{p.subtopic || p.topic}</span>
                      {p.expectedTimeComplexity ? (
                        <span className="font-mono">· {p.expectedTimeComplexity}</span>
                      ) : null}
                      <span className="flex items-center gap-0.5 whitespace-nowrap">
                        <Clock className="h-2.5 w-2.5" /> ~{p.estimatedMinutes || 25}m
                      </span>
                    </div>
                  </div>
                </TableCell>

                {/* 3. Difficulty */}
                <TableCell>
                  <Badge variant={difficultyVariant(p.difficulty)} className="shrink-0 whitespace-nowrap text-[10px]">
                    {p.difficulty}
                  </Badge>
                </TableCell>

                {/* 4. Pattern */}
                <TableCell className="hidden max-w-[130px] truncate text-xs text-slate-600 xl:table-cell dark:text-slate-400" title={p.pattern || ''}>
                  {p.pattern || '—'}
                </TableCell>

                {/* 5. Platform */}
                <TableCell className="hidden text-xs text-slate-600 lg:table-cell dark:text-slate-400">
                  <Badge variant="outline" className="shrink-0 whitespace-nowrap text-[10px]">
                    {PLATFORM_LABELS[p.platform] || p.platform}
                  </Badge>
                </TableCell>

                {/* 6. Solve (External Only - Never Auto-Marks Solved) */}
                <TableCell>
                  {p.problemUrl ? (
                    <a
                      href={p.problemUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open on ${PLATFORM_LABELS[p.platform] || p.platform} (opens in new tab)`}
                    >
                      <Button type="button" size="sm" variant="default" className="h-7 px-2 text-[11px] whitespace-nowrap">
                        Solve <ExternalLink className="h-3 w-3" />
                      </Button>
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-400">Manual</span>
                  )}
                </TableCell>

                {/* 7. Hint */}
                <TableCell>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px] whitespace-nowrap"
                    onClick={() => onOpenProblem?.(p.id)}
                  >
                    <Lightbulb className="h-3 w-3 text-amber-500" />
                    Hint
                  </Button>
                </TableCell>

                {/* 8. Revision */}
                <TableCell className="hidden text-[11px] md:table-cell whitespace-nowrap">
                  {isRevisionDue ? (
                    <Badge variant="warning" className="shrink-0 whitespace-nowrap text-[10px]">
                      <RotateCw className="h-2.5 w-2.5" /> Due
                    </Badge>
                  ) : nextRevDate ? (
                    <span className="font-mono text-[10px] text-slate-500">
                      {new Date(nextRevDate).toLocaleDateString()}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </TableCell>

                {/* 9. Notes */}
                <TableCell>
                  <Button
                    type="button"
                    size="sm"
                    variant={hasNotes ? 'secondary' : 'ghost'}
                    className="h-7 px-2 text-[11px] whitespace-nowrap"
                    onClick={() => onOpenProblem?.(p.id)}
                  >
                    <Pencil className="h-3 w-3" />
                    {hasNotes ? 'Edit' : 'Notes'}
                  </Button>
                </TableCell>

                {/* 10. Bookmark */}
                <TableCell className="text-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0"
                    aria-label={isBookmarked ? `Remove bookmark for ${p.title}` : `Bookmark ${p.title}`}
                    onClick={() => onBookmarkToggle?.(p.id, !isBookmarked)}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${
                        isBookmarked ? 'fill-indigo-600 text-indigo-600 dark:fill-indigo-400 dark:text-indigo-400' : 'text-slate-400'
                      }`}
                    />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function StepAccordionCard({
  step,
  isExpanded,
  activeStepNumber,
  activeStepProblems,
  studySheets,
  dueIds,
  onToggle,
  onStatusChange,
  onBookmarkToggle,
  onOpenProblem,
  onAssignStepToSheet,
}) {
  const [stepSearch, setStepSearch] = useState('');
  const [stepDifficulty, setStepDifficulty] = useState('ALL');
  const [showGuide, setShowGuide] = useState(false);
  const [sheetPick, setSheetPick] = useState(studySheets[0]?.id || '');

  const isPreloadedStep = step.stepNumber === activeStepNumber && Array.isArray(activeStepProblems);

  const { data: lazyStepData, isLoading } = useQuery({
    queryKey: ['dsa-step', step.stepNumber],
    queryFn: ({ signal }) =>
      fetchApiData(`/api/v1/dsa/curriculum?step=${step.stepNumber}&page=1&pageSize=120`, {
        signal,
        timeoutMs: 25000,
      }),
    enabled: isExpanded && !isPreloadedStep,
    staleTime: 60_000,
  });

  const stepProblems = useMemo(
    () => (isPreloadedStep ? activeStepProblems : lazyStepData?.items || []),
    [isPreloadedStep, activeStepProblems, lazyStepData],
  );

  const filteredStepProblems = useMemo(() => {
    const q = stepSearch.trim().toLowerCase();
    return stepProblems.filter((p) => {
      if (stepDifficulty !== 'ALL' && p.difficulty !== stepDifficulty) return false;
      if (q) {
        const hay = `${p.title} ${p.subtopic || ''} ${p.pattern || ''} ${p.topic}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [stepProblems, stepSearch, stepDifficulty]);

  const db = step.difficultyBreakdown || { easy: 0, medium: 0, hard: 0 };
  const isCompleted = step.totalProblems > 0 && step.solvedCount >= step.totalProblems;

  return (
    <Card
      id={`dsa-step-card-${step.stepNumber}`}
      className={
        isCompleted
          ? 'min-w-0 overflow-hidden border-emerald-200/80 dark:border-emerald-900/50'
          : step.stepNumber === activeStepNumber
            ? 'min-w-0 overflow-hidden border-indigo-300 shadow-sm dark:border-indigo-800'
            : 'min-w-0 overflow-hidden'
      }
    >
      <div className="min-w-0 p-4">
        <button
          type="button"
          onClick={() => onToggle(step.stepNumber)}
          className="block w-full text-left"
          aria-expanded={isExpanded}
        >
          <div className="flex w-full min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="w-full min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {isExpanded ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-indigo-600" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                )}
                <Badge variant={isCompleted ? 'success' : 'default'} className="shrink-0 whitespace-nowrap font-mono text-[11px]">
                  Step {step.stepNumber}
                </Badge>
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{step.title}</span>
                <Badge variant="outline" className="shrink-0 whitespace-nowrap text-[10px]">{step.phase}</Badge>
                {step.stepNumber === activeStepNumber ? (
                  <Badge variant="purple" className="shrink-0 whitespace-nowrap text-[10px]">Current Focus</Badge>
                ) : null}
              </div>
              <p className="line-clamp-1 pl-6 text-xs text-slate-500 dark:text-slate-400">
                {step.guide?.definition || step.guide?.whatAndWhy}
              </p>
              <div className="flex flex-wrap items-center gap-2 pl-6 text-[11px] text-slate-500">
                <span className="text-emerald-600">E:{db.easy}</span>
                <span className="text-amber-600">M:{db.medium}</span>
                <span className="text-rose-600">H:{db.hard}</span>
                <span>· ~{step.estimatedHours}h est.</span>
                {step.prerequisites?.length ? (
                  <span>· Prereqs: {step.prerequisites.map((n) => `S${n}`).join(', ')}</span>
                ) : null}
                {step.nextProblem ? (
                  <span className="hidden text-indigo-600 md:inline dark:text-indigo-400">
                    · Next: {step.nextProblem.title}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex w-full shrink-0 items-center gap-3 pl-6 lg:w-56 lg:pl-0">
              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {step.solvedCount}/{step.totalProblems}
                  </span>
                  <span className="text-slate-500">{step.completionPercent}%</span>
                </div>
                <Progress value={step.completionPercent} className="h-2" />
              </div>
            </div>
          </div>
        </button>

        {isExpanded ? (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            {/* Step Toolbar: Guide toggle, Search, Difficulty, Assign Step to Sheet */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    value={stepSearch}
                    onChange={(e) => setStepSearch(e.target.value)}
                    placeholder="Filter step problems..."
                    className="h-7 pl-8 text-xs"
                  />
                </div>
                <Select value={stepDifficulty} onValueChange={setStepDifficulty}>
                  <SelectTrigger className="h-7 w-28 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Tiers</SelectItem>
                    <SelectItem value="EASY">Easy</SelectItem>
                    <SelectItem value="MEDIUM">Medium</SelectItem>
                    <SelectItem value="HARD">Hard</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant={showGuide ? 'secondary' : 'outline'}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setShowGuide((v) => !v)}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  {showGuide ? 'Hide Concept Notes' : 'Concept & Edge Cases'}
                </Button>
              </div>

              {studySheets.length > 0 ? (
                <div className="flex items-center gap-1.5">
                  <Select value={sheetPick || studySheets[0].id} onValueChange={setSheetPick}>
                    <SelectTrigger className="h-7 w-40 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {studySheets.map((sh) => (
                        <SelectItem key={sh.id} value={sh.id}>{sh.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => onAssignStepToSheet?.(sheetPick || studySheets[0].id, step.stepNumber)}
                  >
                    + Add Step to Sheet
                  </Button>
                </div>
              ) : null}
            </div>

            {/* Subtopics chips */}
            {step.subtopics?.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {step.subtopics.map((sub) => (
                  <Badge key={sub} variant="outline" className="text-[10px]">
                    {sub}
                  </Badge>
                ))}
              </div>
            ) : null}

            {/* Optional Expandable Step Concept Guide */}
            {showGuide && step.guide ? (
              <div className="grid gap-3 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 text-xs md:grid-cols-2 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                <div className="space-y-1.5">
                  <p className="font-semibold text-indigo-950 dark:text-indigo-200">Why &amp; When to Use:</p>
                  <p className="text-slate-700 dark:text-slate-300">{step.guide.whenToUse}</p>
                  <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400">{step.guide.complexitySummary}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="font-semibold text-indigo-950 dark:text-indigo-200">Key Rules &amp; Common Traps:</p>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {(step.guide.mentalModelSteps || []).slice(0, 3).map((m) => (
                      <li key={m}>• {m}</li>
                    ))}
                    {(step.guide.commonMistakes || []).slice(0, 1).map((m) => (
                      <li key={m} className="text-rose-700 dark:text-rose-300">⚠ {m}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            {/* 10-Column Problem Table */}
            {isLoading ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <ProblemTenColTable
                problems={filteredStepProblems}
                dueIds={dueIds}
                onStatusChange={onStatusChange}
                onBookmarkToggle={onBookmarkToggle}
                onOpenProblem={onOpenProblem}
              />
            )}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export function DsaCurriculumAccordion({
  steps = [],
  phases = [],
  activeStepNumber = 1,
  activeStepProblems = [],
  studySheets = [],
  dueIds,
  viewMode = 'ACCORDION',
  onViewModeChange,
  topicFilter = 'ALL',
  onTopicFilterChange,
  expandedSteps,
  onExpandedStepsChange,
  onStatusChange,
  onBookmarkToggle,
  onOpenProblem,
  onAssignStepToSheet,
}) {
  const [phaseFilter, setPhaseFilter] = useState('ALL');

  // Global table query states
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [diffFilter, setDiffFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [platformFilter, setPlatformFilter] = useState('ALL');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('order');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const globalQueryParams = new URLSearchParams({
    page: String(page),
    pageSize: '40',
    sortBy,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(topicFilter !== 'ALL' ? { topic: topicFilter } : {}),
    ...(diffFilter !== 'ALL' ? { difficulty: diffFilter } : {}),
    ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
    ...(platformFilter !== 'ALL' ? { platform: platformFilter } : {}),
    ...(bookmarkedOnly ? { bookmarked: 'true' } : {}),
  });

  const { data: globalTableData, isLoading: globalLoading } = useQuery({
    queryKey: ['dsa-curriculum', globalQueryParams.toString()],
    queryFn: ({ signal }) => fetchApiData(`/api/v1/dsa/curriculum?${globalQueryParams.toString()}`, { signal, timeoutMs: 25000 }),
    enabled: viewMode === 'ALL_TABLE',
    staleTime: 30_000,
  });

  const visibleSteps = useMemo(() => {
    if (phaseFilter === 'ALL') return steps;
    return steps.filter((s) => s.phase === phaseFilter);
  }, [steps, phaseFilter]);

  const toggleStep = (stepNumber) => {
    const next = new Set(expandedSteps);
    if (next.has(stepNumber)) next.delete(stepNumber);
    else next.add(stepNumber);
    onExpandedStepsChange?.(next);
  };

  const collapseCompleted = () => {
    const next = new Set(expandedSteps);
    for (const s of steps) {
      if (s.totalProblems > 0 && s.solvedCount >= s.totalProblems) {
        next.delete(s.stepNumber);
      }
    }
    onExpandedStepsChange?.(next);
  };

  const resumeActiveStep = () => {
    onViewModeChange?.('ACCORDION');
    setPhaseFilter('ALL');
    onExpandedStepsChange?.(new Set([...expandedSteps, activeStepNumber]));
    document.getElementById(`dsa-step-card-${activeStepNumber}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  return (
    <div className="space-y-4">
      {/* Curriculum Header Controls */}
      <Card>
        <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Complete 18-Step A-to-Z Curriculum
            </CardTitle>
            <CardDescription className="text-xs">
              Sequential beginner-to-advanced problem path with 10-column tracking, hints, revisions, notes, and bookmarks.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={resumeActiveStep}>
              <Play className="h-3.5 w-3.5 text-indigo-600" /> Resume Step {activeStepNumber}
            </Button>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
              <Button
                type="button"
                size="sm"
                variant={viewMode === 'ACCORDION' ? 'default' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => onViewModeChange?.('ACCORDION')}
              >
                18 Steps
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === 'ALL_TABLE' ? 'default' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => onViewModeChange?.('ALL_TABLE')}
              >
                Search All Problems
              </Button>
            </div>
          </div>
        </CardHeader>

        {viewMode === 'ACCORDION' ? (
          <CardContent className="flex flex-wrap items-center justify-between gap-2 pt-0">
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={phaseFilter === 'ALL' ? 'secondary' : 'outline'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setPhaseFilter('ALL')}
              >
                All Phases (18)
              </Button>
              {phases.map((ph) => (
                <Button
                  key={ph.id}
                  type="button"
                  size="sm"
                  variant={phaseFilter === ph.id ? 'secondary' : 'outline'}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setPhaseFilter(ph.id)}
                >
                  {ph.label}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={collapseCompleted}>
                Collapse Completed
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => onExpandedStepsChange?.(new Set())}
              >
                Collapse All
              </Button>
            </div>
          </CardContent>
        ) : (
          <CardContent className="space-y-3 pt-0">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search problem title, pattern, subtopic..."
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <Select
                value={topicFilter}
                onValueChange={(v) => {
                  onTopicFilterChange?.(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Topics (19)</SelectItem>
                  {DSA_TOPICS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>

              <Select value={diffFilter} onValueChange={(v) => { setDiffFilter(v); setPage(1); }}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Difficulties</SelectItem>
                  <SelectItem value="EASY">Easy</SelectItem>
                  <SelectItem value="MEDIUM">Medium</SelectItem>
                  <SelectItem value="HARD">Hard</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="UNSOLVED">Unsolved Only</SelectItem>
                  <SelectItem value="SOLVED_ANY">Any Solved / Mastered</SelectItem>
                  {DSA_STATUS_LIST.map((st) => (
                    <SelectItem key={st} value={st}>{STATUS_META[st]?.label || st}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={sortBy} onValueChange={(v) => { setSortBy(v); setPage(1); }}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="order">Sort: Curriculum Order</SelectItem>
                  <SelectItem value="difficulty">Sort: Difficulty</SelectItem>
                  <SelectItem value="status">Sort: Status</SelectItem>
                  <SelectItem value="time">Sort: Est. Time</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Select value={platformFilter} onValueChange={(v) => { setPlatformFilter(v); setPage(1); }}>
                  <SelectTrigger className="h-7 w-40 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Platforms</SelectItem>
                    {CODING_PLATFORMS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant={bookmarkedOnly ? 'default' : 'outline'}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => { setBookmarkedOnly((v) => !v); setPage(1); }}
                >
                  <Bookmark className="h-3 w-3" /> Bookmarked Only
                </Button>
              </div>
              {globalTableData?.pagination ? (
                <span className="text-[11px] text-slate-500">
                  Showing page {globalTableData.pagination.page} of {globalTableData.pagination.totalPages} ({globalTableData.pagination.total} matching problems)
                </span>
              ) : null}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Body: Accordion OR Global Search Paginated Table */}
      {viewMode === 'ACCORDION' ? (
        <div className="space-y-3">
          {visibleSteps.map((step) => (
            <StepAccordionCard
              key={step.stepNumber}
              step={step}
              isExpanded={expandedSteps.has(step.stepNumber)}
              activeStepNumber={activeStepNumber}
              activeStepProblems={activeStepProblems}
              studySheets={studySheets}
              dueIds={dueIds}
              onToggle={toggleStep}
              onStatusChange={onStatusChange}
              onBookmarkToggle={onBookmarkToggle}
              onOpenProblem={onOpenProblem}
              onAssignStepToSheet={onAssignStepToSheet}
            />
          ))}
        </div>
      ) : globalLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <div className="space-y-3">
          <ProblemTenColTable
            problems={globalTableData?.items || []}
            dueIds={dueIds}
            onStatusChange={onStatusChange}
            onBookmarkToggle={onBookmarkToggle}
            onOpenProblem={onOpenProblem}
          />
          {globalTableData?.pagination && globalTableData.pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous Page
              </Button>
              <span className="text-xs text-slate-500">
                Page {globalTableData.pagination.page} / {globalTableData.pagination.totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page >= globalTableData.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next Page
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

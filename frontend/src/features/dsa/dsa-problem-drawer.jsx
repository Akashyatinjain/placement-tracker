'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Lightbulb,
  Loader2,
  RotateCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { fetchApiData } from '@/lib/api-query';
import { DSA_STATUS_LIST, PLATFORM_LABELS, STATUS_META } from '@/features/dsa/dsa-dialogs';

const HINT_LEVELS = [
  { key: 'observation', title: 'Hint 1 — Observation' },
  { key: 'pattern', title: 'Hint 2 — Pattern' },
  { key: 'approach', title: 'Hint 3 — Approach' },
  { key: 'optimization', title: 'Hint 4 — Optimal Complexity' },
];

function DsaProblemDrawerForm({ detail, problemId, studySheets, onClose, onProgressUpdated, onRequestDelete }) {
  const queryClient = useQueryClient();
  const pd = detail.progressDetail || detail.progress || {};

  const [revealedLevel, setRevealedLevel] = useState(0);
  const [showRecommended, setShowRecommended] = useState(false);

  const [status, setStatus] = useState(pd.status || 'TODO');
  const [attemptMinutes, setAttemptMinutes] = useState('20');
  const [difficultyExperienced, setDifficultyExperienced] = useState(pd.difficultyExperienced || 'AS_EXPECTED');
  const [requiredHelp, setRequiredHelp] = useState(Boolean(pd.requiredHelp));
  const [studySheetId, setStudySheetId] = useState(pd.studySheetId || 'none');
  const [externalSubmissionUrl, setExternalSubmissionUrl] = useState(pd.externalSubmissionUrl || '');
  const [solutionNotes, setSolutionNotes] = useState(pd.solutionNotes || '');
  const [approachUsed, setApproachUsed] = useState(pd.approachUsed || '');
  const [mistakesMade, setMistakesMade] = useState(pd.mistakesMade || '');
  const [edgeCasesNoted, setEdgeCasesNoted] = useState(pd.edgeCasesNoted || '');
  const [timeComplexityRecorded, setTimeComplexityRecorded] = useState(
    pd.timeComplexityRecorded || detail.expectedTimeComplexity || '',
  );
  const [spaceComplexityRecorded, setSpaceComplexityRecorded] = useState(
    pd.spaceComplexityRecorded || detail.expectedSpaceComplexity || '',
  );
  const [codeSnippet, setCodeSnippet] = useState(pd.codeSnippet || '');

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['dsa-problem', problemId] }),
      queryClient.invalidateQueries({ queryKey: ['dsa'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-curriculum'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-step'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-revisions'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-sheets'] }),
    ]);
    onProgressUpdated?.();
  };

  const logAttemptMutation = useMutation({
    mutationFn: () =>
      fetchApiData('/api/v1/dsa', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify({
          action: 'UPDATE_PROGRESS',
          problemId,
          status,
          timeSpentMinutes: Number(attemptMinutes) || 0,
          difficultyExperienced,
          requiredHelp: requiredHelp || status === 'SOLVED_WITH_HELP',
          externalSubmissionUrl: externalSubmissionUrl.trim() || null,
          studySheetId: studySheetId === 'none' ? null : studySheetId,
          solutionNotes: solutionNotes.trim() || null,
          approachUsed: approachUsed.trim() || null,
          mistakesMade: mistakesMade.trim() || null,
          edgeCasesNoted: edgeCasesNoted.trim() || null,
          timeComplexityRecorded: timeComplexityRecorded.trim() || null,
          spaceComplexityRecorded: spaceComplexityRecorded.trim() || null,
          codeSnippet: codeSnippet.trim() || null,
          recordAttempt: true,
        }),
      }),
    onSuccess: async () => {
      toast.success(`Logged ${STATUS_META[status]?.label || status} and updated spaced repetition.`);
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Failed to save attempt'),
  });

  const saveNotesOnlyMutation = useMutation({
    mutationFn: (overrideFields = {}) =>
      fetchApiData(`/api/v1/dsa/problems/${problemId}`, {
        method: 'PATCH',
        timeoutMs: 20000,
        body: JSON.stringify({
          solutionNotes: solutionNotes.trim() || null,
          approachUsed: approachUsed.trim() || null,
          mistakesMade: mistakesMade.trim() || null,
          edgeCasesNoted: edgeCasesNoted.trim() || null,
          timeComplexityRecorded: timeComplexityRecorded.trim() || null,
          spaceComplexityRecorded: spaceComplexityRecorded.trim() || null,
          codeSnippet: codeSnippet.trim() || null,
          externalSubmissionUrl: externalSubmissionUrl.trim() || null,
          ...overrideFields,
        }),
      }),
    onSuccess: async () => {
      toast.success('Notes saved cleanly.');
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message || 'Failed to save notes'),
  });

  const isBookmarked = Boolean(detail?.progress?.isBookmarked);
  const diffVariant =
    detail?.difficulty === 'EASY' ? 'success' : detail?.difficulty === 'HARD' ? 'destructive' : 'warning';

  return (
    <>
            <DialogHeader className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                <div className="flex flex-wrap items-center gap-2">
                  {detail.stepNumber ? (
                    <Badge variant="default" className="font-mono">
                      Step {detail.stepNumber}
                    </Badge>
                  ) : null}
                  <Badge variant={diffVariant}>{detail.difficulty}</Badge>
                  <Badge variant="secondary">{detail.topic}</Badge>
                  {detail.subtopic ? (
                    <Badge variant="outline" className="text-[11px]">
                      {detail.subtopic}
                    </Badge>
                  ) : null}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={isBookmarked ? 'default' : 'outline'}
                  onClick={() => saveNotesOnlyMutation.mutate({ isBookmarked: !isBookmarked })}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  {isBookmarked ? 'Bookmarked' : 'Bookmark'}
                </Button>
              </div>
              <DialogTitle className="text-lg">{detail.title}</DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span>Platform: {PLATFORM_LABELS[detail.platform] || detail.platform}</span>
                {detail.pattern ? <span>· Pattern: {detail.pattern}</span> : null}
                {detail.expectedComplexity ? <span className="font-mono">· Target: {detail.expectedComplexity}</span> : null}
                <span>· ~{detail.estimatedMinutes || 25} mins</span>
                {detail.interviewRelevance ? <span>· {detail.interviewRelevance}</span> : null}
              </DialogDescription>
            </DialogHeader>

            {/* External Solve CTA + Metadata Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  External Problem-Solving Workflow
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Clicking Solve opens {PLATFORM_LABELS[detail.platform] || detail.platform} in a new tab without marking solved. Return below to log your status, solving time, and lessons learned.
                </p>
                {detail.prerequisites?.length ? (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    <span className="text-[11px] text-slate-500">Prerequisites:</span>
                    {detail.prerequisites.map((pre) => (
                      <Badge key={pre} variant="outline" className="text-[10px]">
                        {pre}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>
              {detail.problemUrl ? (
                <a href={detail.problemUrl} target="_blank" rel="noopener noreferrer">
                  <Button type="button" size="sm">
                    Solve on {PLATFORM_LABELS[detail.platform] || detail.platform}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </a>
              ) : null}
            </div>

            {/* 4-Level Progressive Spoiler-Free Hint System */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
                    Progressive Intuition Hints ({revealedLevel}/4 revealed)
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  {revealedLevel < 4 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => setRevealedLevel((lvl) => Math.min(4, lvl + 1))}
                    >
                      Reveal {HINT_LEVELS[revealedLevel].title.split('—')[0]}
                    </Button>
                  ) : null}
                  {revealedLevel >= 2 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setShowRecommended((v) => !v)}
                    >
                      {showRecommended ? 'Hide Approach' : 'Show Recommended Approach'}
                    </Button>
                  ) : null}
                </div>
              </div>

              {revealedLevel === 0 ? (
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  Try observing input bounds for 5 minutes first before revealing Hint 1 (Observation).
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {HINT_LEVELS.slice(0, revealedLevel).map((item) => (
                    <div
                      key={item.key}
                      className="rounded-lg border border-indigo-100 bg-white/90 px-3 py-2 text-xs dark:border-indigo-900/50 dark:bg-slate-900/70"
                    >
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">{item.title}: </span>
                      <span className="text-slate-700 dark:text-slate-300">{detail.hints?.[item.key]}</span>
                    </div>
                  ))}
                  {showRecommended && detail.recommendedApproach ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                      <span className="font-semibold">Recommended Approach: </span>
                      {detail.recommendedApproach}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* Log Status & Structured Notes Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                logAttemptMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Solving Status</Label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger data-testid="drawer-status-select"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DSA_STATUS_LIST.map((st) => (
                        <SelectItem key={st} value={st}>
                          {STATUS_META[st]?.label || st}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawer-minutes">Attempt Time (+mins)</Label>
                  <Input
                    id="drawer-minutes"
                    type="number"
                    min="0"
                    max="1440"
                    value={attemptMinutes}
                    onChange={(e) => setAttemptMinutes(e.target.value)}
                  />
                  <p className="text-[10px] text-slate-500">
                    Total logged: {detail.progress?.timeSpentMinutes || 0}m · {detail.progress?.attempts || 0} attempt(s)
                  </p>
                </div>
                <div className="space-y-1">
                  <Label>Perceived Difficulty</Label>
                  <Select value={difficultyExperienced} onValueChange={setDifficultyExperienced}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EASIER">Easier than expected</SelectItem>
                      <SelectItem value="AS_EXPECTED">Just right</SelectItem>
                      <SelectItem value="HARDER">Harder than expected</SelectItem>
                      <SelectItem value="TOO_HARD">Very challenging</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Primary Study Sheet</Label>
                  <Select value={studySheetId} onValueChange={setStudySheetId}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No primary sheet</SelectItem>
                      {studySheets.map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawer-sub-url">External Submission URL (optional)</Label>
                  <Input
                    id="drawer-sub-url"
                    type="url"
                    value={externalSubmissionUrl}
                    onChange={(e) => setExternalSubmissionUrl(e.target.value)}
                    placeholder="https://leetcode.com/submissions/detail/..."
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                <Checkbox
                  id="drawer-help-check"
                  checked={requiredHelp || status === 'SOLVED_WITH_HELP'}
                  onCheckedChange={(checked) => setRequiredHelp(Boolean(checked))}
                />
                <label htmlFor="drawer-help-check" className="cursor-pointer select-none font-medium text-slate-700 dark:text-slate-300">
                  Required editorial / external hints during this attempt (keeps independent solve metrics honest)
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="drawer-approach">Approach &amp; Core Intuition</Label>
                  <Textarea
                    id="drawer-approach"
                    rows={3}
                    value={approachUsed}
                    onChange={(e) => setApproachUsed(e.target.value)}
                    placeholder="e.g., HashMap lookup for complement before insertion..."
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawer-notes">General Revision Notes</Label>
                  <Textarea
                    id="drawer-notes"
                    rows={3}
                    value={solutionNotes}
                    onChange={(e) => setSolutionNotes(e.target.value)}
                    placeholder="Key triggers so you recall this solution in 3 minutes later..."
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="drawer-mistakes">Mistakes Made</Label>
                  <Input
                    id="drawer-mistakes"
                    value={mistakesMade}
                    onChange={(e) => setMistakesMade(e.target.value)}
                    placeholder="e.g., Forgot overflow check on negative input"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawer-edges">Important Edge Cases</Label>
                  <Input
                    id="drawer-edges"
                    value={edgeCasesNoted}
                    onChange={(e) => setEdgeCasesNoted(e.target.value)}
                    placeholder="e.g., Empty array, duplicate pairs, k = 0"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="drawer-time">Your Time Complexity</Label>
                  <Input
                    id="drawer-time"
                    className="font-mono text-xs"
                    value={timeComplexityRecorded}
                    onChange={(e) => setTimeComplexityRecorded(e.target.value)}
                    placeholder="e.g., O(N log N)"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="drawer-space">Your Space Complexity</Label>
                  <Input
                    id="drawer-space"
                    className="font-mono text-xs"
                    value={spaceComplexityRecorded}
                    onChange={(e) => setSpaceComplexityRecorded(e.target.value)}
                    placeholder="e.g., O(1)"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="drawer-snippet">Reference Snippet (Plain Text / Markdown Notes Only)</Label>
                  <span className="text-[10px] text-slate-500">Stored for personal review only · No code execution</span>
                </div>
                <Textarea
                  id="drawer-snippet"
                  rows={4}
                  className="font-mono text-xs"
                  value={codeSnippet}
                  onChange={(e) => setCodeSnippet(e.target.value)}
                  placeholder="// Paste your accepted code or pseudocode outline here for quick spaced repetition recall..."
                />
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <div>
                  {detail.isCustom ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-rose-600 hover:text-rose-700"
                      onClick={() => onRequestDelete?.(detail)}
                    >
                      <Trash2 className="h-4 w-4" /> Delete Custom Problem
                    </Button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={onClose}>
                    Close
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saveNotesOnlyMutation.isPending}
                    onClick={() => saveNotesOnlyMutation.mutate({})}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saveNotesOnlyMutation.isPending ? 'Saving...' : 'Save Notes Only'}
                  </Button>
                  <Button type="submit" disabled={logAttemptMutation.isPending}>
                    {logAttemptMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    Log Status &amp; Attempt
                  </Button>
                </div>
              </DialogFooter>
            </form>

            {/* Timestamped Attempt & Spaced Repetition Histories */}
            {(detail.attempts?.length > 0 || detail.revisionHistory?.length > 0) && (
              <>
                <Separator />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      <History className="h-3.5 w-3.5" />
                      Attempt History ({detail.attempts?.length || 0})
                    </h4>
                    {detail.attempts?.length ? (
                      <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                        {detail.attempts.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-[11px] dark:border-slate-800 dark:bg-slate-900/40"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge variant={STATUS_META[a.status]?.variant || 'outline'} className="text-[10px]">
                                {STATUS_META[a.status]?.label || a.status}
                              </Badge>
                              <span className="flex items-center gap-1 text-slate-500">
                                <Clock className="h-3 w-3" />
                                {a.durationMinutes}m · {new Date(a.attemptedAt).toLocaleDateString()}
                              </span>
                            </div>
                            {a.approachNotes ? (
                              <p className="mt-1 line-clamp-2 text-slate-600 dark:text-slate-400">{a.approachNotes}</p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No attempts logged yet.</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      <RotateCw className="h-3.5 w-3.5" />
                      Spaced Repetition History ({detail.revisionHistory?.length || 0})
                    </h4>
                    {detail.revisionHistory?.length ? (
                      <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                        {detail.revisionHistory.map((h) => (
                          <div
                            key={h.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-[11px] dark:border-slate-800 dark:bg-slate-900/40"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge variant="outline" className="text-[10px]">
                                <Sparkles className="h-2.5 w-2.5" /> {h.rating}
                              </Badge>
                              <span className="font-mono text-slate-500">
                                +{h.previousIntervalDays}d → +{h.newIntervalDays}d · {new Date(h.reviewedAt).toLocaleDateString()}
                              </span>
                            </div>
                            {h.notes ? <p className="mt-1 text-slate-600 dark:text-slate-400">{h.notes}</p> : null}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No spaced-repetition reviews logged yet.</p>
                    )}
                  </div>
                </div>
              </>
            )}
    </>
  );
}

export function DsaProblemDrawer({
  problemId,
  studySheets = [],
  onClose,
  onProgressUpdated,
  onRequestDelete,
}) {
  const { data: detail, isLoading, isError, refetch } = useQuery({
    queryKey: ['dsa-problem', problemId],
    queryFn: ({ signal }) => fetchApiData(`/api/v1/dsa/problems/${problemId}`, { signal, timeoutMs: 25000 }),
    enabled: Boolean(problemId),
    staleTime: 30_000,
  });

  if (!problemId) return null;

  return (
    <Dialog open={Boolean(problemId)} onOpenChange={(o) => (!o ? onClose() : null)}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        {isLoading ? (
          <div className="space-y-4 py-4">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : isError || !detail ? (
          <div className="space-y-4 py-8 text-center">
            <p className="text-sm font-medium text-rose-600">Unable to load problem details.</p>
            <Button type="button" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <DsaProblemDrawerForm
            key={`${problemId}-${detail.progressDetail?.updatedAt || detail.progress?.status || 'init'}`}
            detail={detail}
            problemId={problemId}
            studySheets={studySheets}
            onClose={onClose}
            onProgressUpdated={onProgressUpdated}
            onRequestDelete={onRequestDelete}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

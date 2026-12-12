'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  ExternalLink,
  Layers,
  Lightbulb,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CODING_PLATFORMS, DSA_TOPICS } from '@placepilot/backend/constants';
import { fetchApiData } from '@/lib/api-query';
import {
  ConfirmDsaDeleteDialog,
  DSA_STATUS_LIST,
  PLATFORM_LABELS,
  RenameSheetDialog,
  STATUS_META,
} from '@/features/dsa/dsa-dialogs';

const PRESET_TEMPLATES = [
  { title: 'Final Placement Revision', description: 'Must-know core milestones across all 18 steps.', dailyTarget: 4 },
  { title: 'Important Array & BS Patterns', description: 'Screening and OA fundamentals (Steps 3–4).', dailyTarget: 3 },
  { title: 'Dynamic Programming Revision', description: '1D, Grid, Knapsack, Strings, Stocks, LIS & MCM.', dailyTarget: 2 },
  { title: 'Weak Topics Remediation', description: 'Extra practice for low-confidence topics.', dailyTarget: 3 },
];

export function DsaSheetsPanel({
  sheets = [],
  steps = [],
  onOpenNewSheet,
  onOpenProblem,
  onStatusChange,
}) {
  const queryClient = useQueryClient();
  const [renamingSheet, setRenamingSheet] = useState(null);
  const [deletingSheet, setDeletingSheet] = useState(null);
  const [externalTargetSheetId, setExternalTargetSheetId] = useState(null);
  const [selectedStepBySheet, setSelectedStepBySheet] = useState({});
  const [extForm, setExtForm] = useState({
    title: '',
    problemUrl: '',
    platform: 'LEETCODE',
    difficulty: 'MEDIUM',
    topic: 'Arrays',
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['dsa'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa-sheets'] }),
    ]);
  };

  const sheetAction = useMutation({
    mutationFn: (payload) =>
      fetchApiData('/api/v1/dsa/sheets', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify(payload),
      }),
    onSuccess: async (_, vars) => {
      if (vars.action === 'CREATE') toast.success(`Created sheet "${vars.title}"`);
      if (vars.action === 'DUPLICATE') toast.success('Duplicated study sheet');
      if (vars.action === 'RENAME') toast.success('Updated study sheet');
      if (vars.action === 'ADD_STEP') toast.success(`Added Step ${vars.stepNumber} problems to sheet`);
      if (vars.action === 'ADD_EXTERNAL_PROBLEM') {
        toast.success('Added external problem to study sheet');
        setExternalTargetSheetId(null);
        setExtForm({ title: '', problemUrl: '', platform: 'LEETCODE', difficulty: 'MEDIUM', topic: 'Arrays' });
      }
      if (vars.action === 'REMOVE_PROBLEM') toast.success('Removed problem from sheet');
      if (vars.action === 'DELETE') {
        toast.success('Study sheet deleted');
        setDeletingSheet(null);
      }
      await invalidate();
    },
    onError: (err) => toast.error(err.message || 'Study sheet action failed'),
  });

  return (
    <div className="space-y-6">
      {/* Header + Quick Presets */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Custom Study Sheets &amp; Company Sprints</CardTitle>
            <CardDescription>
              Organize curated or external problems into targeted sprints. Updating status inside any sheet updates your global A-to-Z progress automatically without duplicates.
            </CardDescription>
          </div>
          <Button type="button" size="sm" onClick={onOpenNewSheet}>
            <Plus className="h-4 w-4" /> New Study Sheet
          </Button>
        </CardHeader>
        <CardContent>
          <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-400">One-Click Recommended Templates:</p>
          <div className="flex flex-wrap gap-2">
            {PRESET_TEMPLATES.map((tpl) => (
              <Button
                key={tpl.title}
                type="button"
                size="sm"
                variant="outline"
                disabled={sheetAction.isPending}
                onClick={() => sheetAction.mutate({ action: 'CREATE', ...tpl })}
              >
                <Plus className="h-3.5 w-3.5 text-indigo-600" />
                {tpl.title}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Sheet Cards */}
      {sheets.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Layers className="h-9 w-9 text-indigo-500" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No study sheets created yet</p>
            <p className="max-w-md text-xs text-slate-500">
              Create your own sprint sheet above or pick a template to bundle steps, company prep lists, or weak-topic drills.
            </p>
            <Button type="button" size="sm" onClick={onOpenNewSheet}>Create First Sheet</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {sheets.map((sheet) => {
            const pickedStep = selectedStepBySheet[sheet.id] || '1';
            const db = sheet.difficultyBreakdown || {
              easy: { total: 0, solved: 0 },
              medium: { total: 0, solved: 0 },
              hard: { total: 0, solved: 0 },
            };

            return (
              <Card key={sheet.id}>
                <CardHeader className="space-y-3">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">{sheet.title}</CardTitle>
                        <Badge variant="default" className="font-mono text-[11px]">
                          {sheet.solvedProblems}/{sheet.totalProblems} ({sheet.completionPercent}%)
                        </Badge>
                        {sheet.revisionDueCount > 0 ? (
                          <Badge variant="warning" className="text-[10px]">{sheet.revisionDueCount} due review</Badge>
                        ) : null}
                      </div>
                      {sheet.description ? <CardDescription className="text-xs">{sheet.description}</CardDescription> : null}
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500">
                        <span>Target: {sheet.dailyTarget}/day</span>
                        <span>Easy: {db.easy.solved}/{db.easy.total}</span>
                        <span>Medium: {db.medium.solved}/{db.medium.total}</span>
                        <span>Hard: {db.hard.solved}/{db.hard.total}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => setExternalTargetSheetId(sheet.id)}
                      >
                        <Plus className="h-3 w-3" /> External Problem
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => setRenamingSheet(sheet)}
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        disabled={sheetAction.isPending}
                        onClick={() => sheetAction.mutate({ action: 'DUPLICATE', studySheetId: sheet.id })}
                      >
                        <Copy className="h-3 w-3" /> Duplicate
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700"
                        onClick={() => setDeletingSheet(sheet)}
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <Progress value={sheet.completionPercent} className="h-2 flex-1" />
                    <div className="flex items-center gap-2">
                      <Select
                        value={pickedStep}
                        onValueChange={(v) => setSelectedStepBySheet((prev) => ({ ...prev, [sheet.id]: v }))}
                      >
                        <SelectTrigger className="h-7 w-48 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {steps.map((s) => (
                            <SelectItem key={s.stepNumber} value={String(s.stepNumber)}>
                              Step {s.stepNumber}: {s.title.split('(')[0].trim()}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7 px-2.5 text-xs"
                        disabled={sheetAction.isPending}
                        onClick={() =>
                          sheetAction.mutate({
                            action: 'ADD_STEP',
                            studySheetId: sheet.id,
                            stepNumber: Number(pickedStep),
                          })
                        }
                      >
                        + Add Step
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent>
                  {sheet.problems.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500 dark:border-slate-800">
                      This sheet has no problems yet. Pick a Curriculum Step above or click &ldquo;External Problem&rdquo;.
                    </p>
                  ) : (
                    <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                      {sheet.problems.map((p) => (
                        <div
                          key={p.problemId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {p.stepNumber ? (
                                <Badge variant="outline" className="font-mono text-[10px]">S{p.stepNumber}</Badge>
                              ) : null}
                              <Badge variant={p.difficulty === 'EASY' ? 'success' : p.difficulty === 'HARD' ? 'destructive' : 'warning'} className="text-[10px]">
                                {p.difficulty}
                              </Badge>
                              <span className="truncate font-medium text-slate-900 dark:text-slate-100">{p.title}</span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {p.topic} · {PLATFORM_LABELS[p.platform] || p.platform}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Select value={p.status} onValueChange={(st) => onStatusChange?.(p.problemId, st)}>
                              <SelectTrigger className="h-7 w-36 text-[11px]"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {DSA_STATUS_LIST.map((st) => (
                                  <SelectItem key={st} value={st}>{STATUS_META[st]?.shortLabel || st}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {p.problemUrl ? (
                              <a href={p.problemUrl} target="_blank" rel="noopener noreferrer">
                                <Button type="button" size="sm" variant="default" className="h-7 px-2 text-[11px]">
                                  Solve <ExternalLink className="h-3 w-3" />
                                </Button>
                              </a>
                            ) : null}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => onOpenProblem?.(p.problemId)}
                            >
                              <Lightbulb className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-1.5 text-slate-400 hover:text-rose-600"
                              onClick={() =>
                                sheetAction.mutate({
                                  action: 'REMOVE_PROBLEM',
                                  studySheetId: sheet.id,
                                  problemId: p.problemId,
                                })
                              }
                              aria-label="Remove from sheet"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <RenameSheetDialog
        key={renamingSheet?.id || 'closed'}
        sheet={renamingSheet}
        saving={sheetAction.isPending}
        onClose={() => setRenamingSheet(null)}
        onSubmit={async (vals) => {
          await sheetAction.mutateAsync({ action: 'RENAME', ...vals });
          return true;
        }}
      />

      <ConfirmDsaDeleteDialog
        open={Boolean(deletingSheet)}
        onOpenChange={(o) => (!o ? setDeletingSheet(null) : null)}
        title={`Delete "${deletingSheet?.title || ''}"?`}
        description="Removes this study sheet collection cleanly. Your solved statuses and personal notes in the main A-to-Z curriculum remain untouched."
        saving={sheetAction.isPending}
        onConfirm={() => sheetAction.mutate({ action: 'DELETE', studySheetId: deletingSheet.id })}
      />

      {/* Add External Problem directly to Sheet Dialog */}
      <Dialog open={Boolean(externalTargetSheetId)} onOpenChange={(o) => (!o ? setExternalTargetSheetId(null) : null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add External Problem to Sheet</DialogTitle>
            <DialogDescription>Link any verified external coding problem directly into this study sheet.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sheetAction.mutate({
                action: 'ADD_EXTERNAL_PROBLEM',
                studySheetId: externalTargetSheetId,
                ...extForm,
              });
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>Problem Title *</Label>
              <Input
                required
                minLength={2}
                value={extForm.title}
                onChange={(e) => setExtForm({ ...extForm, title: e.target.value })}
                placeholder="e.g., Codeforces Educational Round Problem D"
              />
            </div>
            <div className="space-y-1">
              <Label>External Problem URL *</Label>
              <Input
                required
                type="url"
                value={extForm.problemUrl}
                onChange={(e) => setExtForm({ ...extForm, problemUrl: e.target.value })}
                placeholder="https://leetcode.com/problems/..."
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label>Platform</Label>
                <Select value={extForm.platform} onValueChange={(v) => setExtForm({ ...extForm, platform: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CODING_PLATFORMS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Difficulty</Label>
                <Select value={extForm.difficulty} onValueChange={(v) => setExtForm({ ...extForm, difficulty: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EASY">Easy</SelectItem>
                    <SelectItem value="MEDIUM">Medium</SelectItem>
                    <SelectItem value="HARD">Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Topic</Label>
                <Select value={extForm.topic} onValueChange={(v) => setExtForm({ ...extForm, topic: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DSA_TOPICS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setExternalTargetSheetId(null)}>Cancel</Button>
              <Button type="submit" disabled={sheetAction.isPending}>
                {sheetAction.isPending ? 'Adding...' : 'Add to Sheet'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

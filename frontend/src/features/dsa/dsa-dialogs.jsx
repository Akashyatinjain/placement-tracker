'use client';

import { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import {
  CODING_PLATFORMS,
  DSA_STATUS_LIST,
  DSA_STATUS_META,
  DSA_TOPICS,
} from '@placepilot/backend/constants';

export const STATUS_META = DSA_STATUS_META;
export { DSA_STATUS_LIST };
export const PLATFORM_LABELS = Object.fromEntries(CODING_PLATFORMS.map((p) => [p.id, p.name]));

const EMPTY_PROBLEM = {
  title: '',
  topic: 'Arrays',
  difficulty: 'MEDIUM',
  problemUrl: '',
  platform: 'LEETCODE',
  stepNumber: '',
  pattern: '',
  studySheetId: 'none',
};

const EMPTY_SHEET = { title: '', description: '', dailyTarget: '3' };

export function AddProblemDialog({ open, onOpenChange, saving, studySheets = [], steps = [], onSubmit }) {
  const [form, setForm] = useState(EMPTY_PROBLEM);

  async function handleSubmit(e) {
    e.preventDefault();
    const ok = await onSubmit({
      title: form.title,
      topic: form.topic,
      difficulty: form.difficulty,
      problemUrl: form.problemUrl || undefined,
      platform: form.platform,
      stepNumber: form.stepNumber ? Number(form.stepNumber) : undefined,
      pattern: form.pattern || undefined,
      studySheetId: form.studySheetId && form.studySheetId !== 'none' ? form.studySheetId : undefined,
    });
    if (ok) setForm(EMPTY_PROBLEM);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add Personal DSA Problem</DialogTitle>
          <DialogDescription>
            Track an extra problem alongside the curated 468-problem A-to-Z curriculum. Solving happens externally on the linked coding platform.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="dsa-new-title">Problem Title *</Label>
            <Input
              id="dsa-new-title"
              required
              minLength={2}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Find Bridges in Undirected Graph"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Topic</Label>
              <Select value={form.topic} onValueChange={(v) => setForm({ ...form, topic: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DSA_TOPICS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Difficulty</Label>
              <Select value={form.difficulty} onValueChange={(v) => setForm({ ...form, difficulty: v })}>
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
              <Select value={form.platform} onValueChange={(v) => setForm({ ...form, platform: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CODING_PLATFORMS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="dsa-new-url">External Problem URL</Label>
              <Input
                id="dsa-new-url"
                type="url"
                placeholder="https://leetcode.com/problems/..."
                value={form.problemUrl}
                onChange={(e) => setForm({ ...form, problemUrl: e.target.value })}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Optional Step (1–18)</Label>
              <Select value={form.stepNumber || 'none'} onValueChange={(v) => setForm({ ...form, stepNumber: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {steps.map((s) => (
                    <SelectItem key={s.stepNumber} value={String(s.stepNumber)}>
                      Step {s.stepNumber}: {s.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Assign to Study Sheet</Label>
              <Select value={form.studySheetId} onValueChange={(v) => setForm({ ...form, studySheetId: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {studySheets.map((s) => <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Adding...' : 'Add Problem'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CreateSheetDialog({ open, onOpenChange, saving, onSubmit }) {
  const [form, setForm] = useState(EMPTY_SHEET);

  async function handleSubmit(e) {
    e.preventDefault();
    const ok = await onSubmit({
      title: form.title,
      description: form.description || undefined,
      dailyTarget: Number(form.dailyTarget) || 3,
    });
    if (ok) setForm(EMPTY_SHEET);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Custom Study Sheet</DialogTitle>
          <DialogDescription>
            Group problems into a focused sprint (e.g., Weak Topics, DP Revision, Final Placement Revision).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="dsa-sheet-title">Sheet Title *</Label>
            <Input
              id="dsa-sheet-title"
              required
              minLength={2}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., 30-Day Placement Sprint"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dsa-sheet-desc">Description</Label>
            <Textarea
              id="dsa-sheet-desc"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="e.g., High-frequency Arrays, Trees, Graphs & DP problems before OAs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dsa-sheet-target">Daily Target (problems/day)</Label>
            <Input
              id="dsa-sheet-target"
              type="number"
              min="1"
              max="30"
              value={form.dailyTarget}
              onChange={(e) => setForm({ ...form, dailyTarget: e.target.value })}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating...' : 'Create Sheet'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RenameSheetDialog({ sheet, saving, onClose, onSubmit }) {
  const [title, setTitle] = useState(sheet?.title || '');
  const [description, setDescription] = useState(sheet?.description || '');
  const [dailyTarget, setDailyTarget] = useState(String(sheet?.dailyTarget || 3));

  if (!sheet) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    const ok = await onSubmit({
      studySheetId: sheet.id,
      title,
      description: description || null,
      dailyTarget: Number(dailyTarget) || 3,
    });
    if (ok) onClose();
  }

  return (
    <Dialog open={Boolean(sheet)} onOpenChange={(o) => (!o ? onClose() : null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Study Sheet</DialogTitle>
          <DialogDescription>Rename or adjust your target pacing for this sheet.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="rename-sheet-title">Title *</Label>
            <Input id="rename-sheet-title" required minLength={2} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rename-sheet-desc">Description</Label>
            <Textarea id="rename-sheet-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rename-sheet-target">Daily Target</Label>
            <Input id="rename-sheet-target" type="number" min="1" max="30" value={dailyTarget} onChange={(e) => setDailyTarget(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ExportDsaDialog({ open, onOpenChange }) {
  const [scope, setScope] = useState('full');
  const [format, setFormat] = useState('pdf');

  function handleDownload() {
    const url = `/api/v1/dsa/export?format=${encodeURIComponent(format)}&scope=${encodeURIComponent(scope)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="h-4 w-4 text-indigo-600" />
            Export DSA Preparation Report
          </DialogTitle>
          <DialogDescription>
            Generate downloadable exports directly from your live database records.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Report Scope</Label>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="full">Complete Preparation Roadmap &amp; Report</SelectItem>
                <SelectItem value="progress">Personal Progress Summary (18 Steps)</SelectItem>
                <SelectItem value="topics">Topic-Wise Performance Report</SelectItem>
                <SelectItem value="revisions">Spaced Repetition Revision Schedule</SelectItem>
                <SelectItem value="planner">Daily Study Plan &amp; Schedule</SelectItem>
                <SelectItem value="sheets">Custom Study Sheets Collection</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>File Format</Label>
            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant={format === 'pdf' ? 'default' : 'outline'}
                className="justify-start"
                onClick={() => setFormat('pdf')}
              >
                <FileText className="h-3.5 w-3.5" /> PDF
              </Button>
              <Button
                type="button"
                variant={format === 'csv' ? 'default' : 'outline'}
                className="justify-start"
                onClick={() => setFormat('csv')}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button
                type="button"
                variant={format === 'md' ? 'default' : 'outline'}
                className="justify-start"
                onClick={() => setFormat('md')}
              >
                <FileText className="h-3.5 w-3.5" /> Markdown
              </Button>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleDownload}>
            <Download className="h-4 w-4" /> Download {format.toUpperCase()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDsaDeleteDialog({ open, onOpenChange, title, description, saving, onConfirm }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-rose-600" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" disabled={saving} onClick={onConfirm}>
            {saving ? 'Deleting...' : 'Confirm Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

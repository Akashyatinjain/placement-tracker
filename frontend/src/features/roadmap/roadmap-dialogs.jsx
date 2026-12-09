'use client';

import { useState } from 'react';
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
import { Textarea } from '@/components/ui/textarea';

export function MilestoneFormDialog({
  open,
  onOpenChange,
  mode = 'edit',
  initialValues = null,
  defaultWeekNumber = 1,
  submitting = false,
  onSave,
}) {
  const [weekNumber, setWeekNumber] = useState(
    String(initialValues?.weekNumber ?? defaultWeekNumber)
  );
  const [title, setTitle] = useState(initialValues?.title || '');
  const [description, setDescription] = useState(initialValues?.description || '');
  const [topicsText, setTopicsText] = useState((initialValues?.topics || []).join(', '));
  const [projectsText, setProjectsText] = useState((initialValues?.projects || []).join('\n'));
  const [dsaGoal, setDsaGoal] = useState(initialValues?.dsaGoal || '');

  function handleSubmit(e) {
    e.preventDefault();
    const topics = topicsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const projects = projectsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    onSave({
      ...(initialValues?.id ? { milestoneId: initialValues.id } : {}),
      weekNumber: Math.min(24, Math.max(1, Number(weekNumber) || 1)),
      title: title.trim(),
      description: description.trim() || null,
      topics,
      projects,
      dsaGoal: dsaGoal.trim() || null,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === 'create' ? 'Add Custom Roadmap Milestone' : `Edit Week ${initialValues?.weekNumber} Milestone`}
          </DialogTitle>
          <DialogDescription>
            Tailor your weekly objectives, study topics, project deliverables, and DSA goals to match your schedule.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="ms-week">Week #</Label>
              <Input
                id="ms-week"
                type="number"
                min={1}
                max={24}
                required
                value={weekNumber}
                onChange={(e) => setWeekNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <Label htmlFor="ms-title">Milestone Title</Label>
              <Input
                id="ms-title"
                required
                minLength={2}
                maxLength={200}
                placeholder="e.g., Distributed Caching & Rate Limiter Build"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="ms-desc">Weekly Objectives & Notes</Label>
            <Textarea
              id="ms-desc"
              rows={3}
              maxLength={2000}
              placeholder="Outline core concepts, hours allocation, and interview practice targets..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="ms-topics">Study & Interview Topics (comma-separated)</Label>
            <Input
              id="ms-topics"
              placeholder="e.g., Redis, Sliding Window Rate Limit, System Design"
              value={topicsText}
              onChange={(e) => setTopicsText(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="ms-projects">Project Deliverables (one per line)</Label>
            <Textarea
              id="ms-projects"
              rows={2}
              placeholder="e.g., Implement Redis token bucket middleware with Vitest integration tests"
              value={projectsText}
              onChange={(e) => setProjectsText(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="ms-dsa">Weekly DSA Goal</Label>
            <Input
              id="ms-dsa"
              maxLength={300}
              placeholder="e.g., Graphs & Heaps: solve 5 targeted medium problems"
              value={dsaGoal}
              onChange={(e) => setDsaGoal(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : mode === 'create' ? 'Add Milestone' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Delete',
  submitting = false,
  onConfirm,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" disabled={submitting} onClick={onConfirm}>
            {submitting ? 'Deleting...' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

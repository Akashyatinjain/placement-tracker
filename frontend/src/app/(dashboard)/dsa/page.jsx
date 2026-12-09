'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bookmark, Clock, ExternalLink, ListChecks, Plus, RotateCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { DSA_TOPICS } from '@placepilot/backend/constants';

export default function DsaTrackerPage() {
  const queryClient = useQueryClient();
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [addOpen, setAddOpen] = useState(false);
  const [newProb, setNewProb] = useState({ title: '', topic: 'Arrays', difficulty: 'MEDIUM', problemUrl: '', platform: 'LEETCODE' });

  const dsaQuery = useQuery({
    queryKey: ['dsa-tracker', topicFilter],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (topicFilter !== 'ALL') p.set('topic', topicFilter);
      const res = await fetch(`/api/v1/dsa?${p.toString()}`);
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  async function updateProgress(problemId, status, extra = {}) {
    const res = await fetch('/api/v1/dsa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'UPDATE_PROGRESS',
        data: { problemId, status, ...extra },
      }),
    });
    if (res.ok) {
      toast.success('Progress updated & spaced-repetition interval recalculated');
      queryClient.invalidateQueries({ queryKey: ['dsa-tracker'] });
    }
  }

  async function createProblem(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/dsa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'CREATE_PROBLEM', data: newProb }),
    });
    if (res.ok) {
      toast.success('Custom DSA problem added');
      setAddOpen(false);
      setNewProb({ title: '', topic: 'Arrays', difficulty: 'MEDIUM', problemUrl: '', platform: 'LEETCODE' });
      queryClient.invalidateQueries({ queryKey: ['dsa-tracker'] });
    }
  }

  const data = dsaQuery.data;
  const due = data?.dueForRevision || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="DSA Preparation Tracker"
        description="Structured tracking across 19 core algorithm topics with spaced-repetition revision scheduling."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'DSA Tracker' }]}
        actions={
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add Problem
          </Button>
        }
      />

      {/* Due for Spaced Repetition */}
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
            {due.slice(0, 6).map((p) => (
              <Button key={p.id} size="sm" variant="outline" onClick={() => updateProgress(p.id, 'SOLVED', { scheduleRevision: true })}>
                {p.title} • Mark Revised
              </Button>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Topic Mastery Grid */}
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {(data?.topicSummary || []).map((t) => {
          const pct = t.total > 0 ? Math.round((t.solved / t.total) * 100) : 0;
          return (
            <button
              key={t.topic}
              type="button"
              onClick={() => setTopicFilter((cur) => (cur === t.topic ? 'ALL' : t.topic))}
              className={`rounded-xl border p-3 text-left transition-colors ${
                topicFilter === t.topic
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

      {/* Problem List */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><ListChecks className="h-4 w-4 text-indigo-600" /> Practice Problems</CardTitle>
            <CardDescription>{topicFilter === 'ALL' ? 'Showing all 19 DSA topics' : `Filtered by ${topicFilter}`}</CardDescription>
          </div>
          {topicFilter !== 'ALL' ? (
            <Button variant="ghost" size="sm" onClick={() => setTopicFilter('ALL')}>Clear Filter</Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-2.5">
          {(data?.problems || []).map((prob) => (
            <div key={prob.id} className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-sm">{prob.title}</span>
                  <Badge variant={prob.difficulty === 'EASY' ? 'success' : prob.difficulty === 'HARD' ? 'destructive' : 'warning'}>
                    {prob.difficulty}
                  </Badge>
                  <Badge variant="outline">{prob.topic}</Badge>
                </div>
                <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                  <span>{prob.platform}</span>
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {prob.progress?.attempts || 0} attempt(s)</span>
                  {prob.problemUrl ? (
                    <a href={prob.problemUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                      Open <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="icon-sm"
                  variant={prob.progress?.isBookmarked ? 'default' : 'ghost'}
                  aria-label="Bookmark problem"
                  onClick={() => updateProgress(prob.id, prob.progress?.status || 'TODO', { isBookmarked: !prob.progress?.isBookmarked })}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                </Button>
                <Select
                  value={prob.progress?.status || 'TODO'}
                  onValueChange={(st) => updateProgress(prob.id, st)}
                >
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
          ))}
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Personal DSA Problem</DialogTitle></DialogHeader>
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
            <div className="space-y-1">
              <Label>Problem URL</Label>
              <Input type="url" placeholder="https://leetcode.com/problems/..." value={newProb.problemUrl} onChange={(e) => setNewProb({ ...newProb, problemUrl: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit">Add Problem</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

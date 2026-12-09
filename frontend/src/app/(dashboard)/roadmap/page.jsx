'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Route, Sparkles } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { CAREER_TRACKS } from '@placepilot/backend/constants';

export default function RoadmapPage() {
  const queryClient = useQueryClient();
  const [targetRole, setTargetRole] = useState('FULLSTACK_DEVELOPER');
  const [durationDays, setDurationDays] = useState('60');
  const [hoursPerWeek, setHoursPerWeek] = useState('15');
  const [generating, setGenerating] = useState(false);

  const roadmapQuery = useQuery({
    queryKey: ['roadmaps'],
    queryFn: async () => {
      const res = await fetch('/api/v1/ai/career-roadmap');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  async function generateRoadmap(e) {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await fetch('/api/v1/ai/career-roadmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRole,
          durationDays: Number(durationDays),
          hoursPerWeek: Number(hoursPerWeek),
        }),
      });
      if (res.ok) {
        toast.success('Personalized career roadmap generated');
        queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      }
    } finally {
      setGenerating(false);
    }
  }

  async function toggleMilestone(m) {
    const res = await fetch('/api/v1/ai/career-roadmap', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ milestoneId: m.id, isCompleted: !m.isCompleted }),
    });
    if (res.ok) {
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    }
  }

  const roadmaps = roadmapQuery.data?.roadmaps || [];
  const active = roadmaps[0] || null;
  const completedCount = (active?.milestones || []).filter((m) => m.isCompleted).length;
  const totalCount = active?.milestones?.length || 0;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personalized Career Roadmap"
        description="Compare your current skills against 11 target engineering tracks and follow an adjustable 30, 60, or 90-day preparation plan."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Career Roadmap' }]}
      />

      <Card>
        <CardHeader><CardTitle>Generate 30 / 60 / 90-Day Plan</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={generateRoadmap} className="grid gap-3 sm:grid-cols-4 sm:items-end">
            <div className="space-y-1">
              <Label>Target Career Track</Label>
              <Select value={targetRole} onValueChange={setTargetRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CAREER_TRACKS.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Plan Horizon</Label>
              <Select value={durationDays} onValueChange={setDurationDays}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 Days (4 Weeks)</SelectItem>
                  <SelectItem value="60">60 Days (8 Weeks)</SelectItem>
                  <SelectItem value="90">90 Days (12 Weeks)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Hours / Week</Label>
              <Input type="number" min="3" max="60" value={hoursPerWeek} onChange={(e) => setHoursPerWeek(e.target.value)} />
            </div>
            <Button type="submit" disabled={generating}>
              <Sparkles className="h-4 w-4" />
              {generating ? 'Building...' : 'Generate Plan'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {!active ? (
        <EmptyState icon={Route} title="No career roadmap generated yet" description="Choose a target role and horizon above to create weekly milestones." />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle>{active.targetRole} — {active.durationDays}-Day Roadmap</CardTitle>
                <CardDescription>{active.hoursPerWeek} hrs/week • {completedCount} of {totalCount} milestones completed</CardDescription>
              </div>
              <Badge variant="default" className="font-mono">{progressPct}% complete</Badge>
            </div>
            <Progress value={progressPct} className="mt-3" />
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap gap-2 text-xs">
              {(active.currentSkills || []).map((s) => <Badge key={s} variant="success">Owned: {s}</Badge>)}
              {(active.missingSkills || []).map((s) => <Badge key={s} variant="warning">Focus Gap: {s}</Badge>)}
            </div>

            <div className="space-y-3">
              {(active.milestones || []).map((m) => (
                <div key={m.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <Checkbox checked={m.isCompleted} onCheckedChange={() => toggleMilestone(m)} className="mt-1" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`text-sm font-semibold ${m.isCompleted ? 'line-through text-slate-400' : ''}`}>
                        Week {m.weekNumber}: {m.title}
                      </p>
                      <Badge variant="outline">{m.dsaGoal}</Badge>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{m.description}</p>
                    {m.projects?.length > 0 ? (
                      <p className="text-xs text-indigo-600 dark:text-indigo-400">Project deliverable: {m.projects[0]}</p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

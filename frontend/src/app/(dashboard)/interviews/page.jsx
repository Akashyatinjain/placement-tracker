'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bookmark, CalendarClock, ExternalLink, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { formatDateTime } from '@placepilot/backend/utils/format';

export default function InterviewsPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [answerDrafts, setAnswerDrafts] = useState({});

  const [form, setForm] = useState({
    companyName: '',
    jobRole: '',
    roundName: 'Technical Round 1',
    interviewType: 'TECHNICAL',
    scheduledAt: '',
    durationMinutes: '45',
    meetingLink: '',
    interviewerInfo: '',
    prepNotes: '',
  });

  const ivQuery = useQuery({
    queryKey: ['interviews', categoryFilter],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (categoryFilter !== 'ALL') p.set('category', categoryFilter);
      const res = await fetch(`/api/v1/interviews?${p.toString()}`);
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  async function scheduleInterview(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/interviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        durationMinutes: Number(form.durationMinutes || 45),
      }),
    });
    if (res.ok) {
      toast.success('Interview scheduled & reminders queued (1d and 1h prior)');
      setModalOpen(false);
      setForm({ companyName: '', jobRole: '', roundName: 'Technical Round 1', interviewType: 'TECHNICAL', scheduledAt: '', durationMinutes: '45', meetingLink: '', interviewerInfo: '', prepNotes: '' });
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
    } else {
      toast.error('Unable to schedule interview');
    }
  }

  async function updateInterviewResult(id, result) {
    const res = await fetch(`/api/v1/interviews/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ result }),
    });
    if (res.ok) {
      toast.success('Interview result updated');
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
    }
  }

  async function deleteInterview(id) {
    const res = await fetch(`/api/v1/interviews/${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success('Interview deleted');
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
    }
  }

  async function saveQuestionAnswer(questionId, isBookmarked = undefined) {
    const answerText = answerDrafts[questionId] ?? '';
    const res = await fetch('/api/v1/interviews', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId, answerText, isBookmarked }),
    });
    if (res.ok) {
      toast.success('Question progress saved');
      queryClient.invalidateQueries({ queryKey: ['interviews'] });
    }
  }

  const data = ivQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interview Tracker & Question Bank"
        description="Coordinate upcoming interview rounds, log interviewer feedback, and practice curated CS & behavioral questions."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Interviews' }]}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/interviews/mock"><Sparkles className="h-4 w-4" /> AI Mock Interview</Link>
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Schedule Interview
            </Button>
          </>
        }
      />

      <Tabs defaultValue="tracker">
        <TabsList>
          <TabsTrigger value="tracker">Scheduled Interviews ({data?.interviews?.length || 0})</TabsTrigger>
          <TabsTrigger value="bank">Question Bank ({data?.questionBank?.length || 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="tracker" className="space-y-4">
          {(data?.interviews || []).length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No interviews scheduled yet"
              description="Schedule your next interview to automatically create calendar events and reminders."
              action={<Button size="sm" onClick={() => setModalOpen(true)}>Schedule Interview</Button>}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {(data?.interviews || []).map((iv) => (
                <Card key={iv.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle>{iv.companyName} — {iv.roundName}</CardTitle>
                        <CardDescription>{iv.jobRole} • {iv.interviewType}</CardDescription>
                      </div>
                      <Badge variant={iv.result === 'PASSED' ? 'success' : iv.result === 'FAILED' ? 'destructive' : 'purple'}>
                        {iv.result}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <p className="font-mono text-slate-600 dark:text-slate-300">
                      {formatDateTime(iv.scheduledAt, iv.timezone, 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })} ({iv.durationMinutes} min)
                    </p>
                    {iv.prepNotes ? <p className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950">{iv.prepNotes}</p> : null}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Select value={iv.result} onValueChange={(v) => updateInterviewResult(iv.id, v)}>
                        <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {['PENDING', 'PASSED', 'FAILED', 'RESCHEDULED', 'CANCELLED'].map((r) => (
                            <SelectItem key={r} value={r}>{r}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex items-center gap-2">
                        {iv.meetingLink ? (
                          <Button variant="outline" size="sm" asChild>
                            <a href={iv.meetingLink} target="_blank" rel="noreferrer">Join <ExternalLink className="h-3 w-3" /></a>
                          </Button>
                        ) : null}
                        <Button variant="ghost" size="icon-sm" onClick={() => deleteInterview(iv.id)}>
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="bank" className="space-y-4">
          <div className="flex items-center gap-3">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All 15 Categories</SelectItem>
                {(data?.categories || []).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            {(data?.questionBank || []).map((q) => (
              <Card key={q.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{q.category}</Badge>
                        <Badge variant={q.difficulty === 'HARD' ? 'destructive' : q.difficulty === 'EASY' ? 'success' : 'warning'}>{q.difficulty}</Badge>
                      </div>
                      <p className="mt-2 text-sm font-semibold">{q.question}</p>
                      {q.keyPoints?.length > 0 ? (
                        <p className="mt-1 text-xs text-slate-500">Key points: {q.keyPoints.join(' • ')}</p>
                      ) : null}
                    </div>
                    <Button
                      variant={q.userAnswer?.isBookmarked ? 'default' : 'ghost'}
                      size="icon-sm"
                      onClick={() => saveQuestionAnswer(q.id, !q.userAnswer?.isBookmarked)}
                    >
                      <Bookmark className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Textarea
                      rows={2}
                      placeholder="Write your personal structured answer..."
                      value={answerDrafts[q.id] !== undefined ? answerDrafts[q.id] : q.userAnswer?.answerText || ''}
                      onChange={(e) => setAnswerDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                    />
                    <Button size="sm" variant="outline" onClick={() => saveQuestionAnswer(q.id)}>Save</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Schedule Interview Round</DialogTitle></DialogHeader>
          <form onSubmit={scheduleInterview} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Company *</Label>
              <Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Job Role *</Label>
              <Input required value={form.jobRole} onChange={(e) => setForm({ ...form, jobRole: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Round Name *</Label>
              <Input required value={form.roundName} onChange={(e) => setForm({ ...form, roundName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Type</Label>
              <Select value={form.interviewType} onValueChange={(v) => setForm({ ...form, interviewType: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['PHONE_SCREEN', 'ONLINE_ASSESSMENT', 'TECHNICAL', 'SYSTEM_DESIGN', 'HR', 'BEHAVIORAL', 'FINAL'].map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Date & Time *</Label>
              <Input required type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Duration (mins)</Label>
              <Input type="number" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Meeting Link</Label>
              <Input type="url" placeholder="https://meet.google.com/..." value={form.meetingLink} onChange={(e) => setForm({ ...form, meetingLink: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Prep Notes</Label>
              <Textarea rows={2} value={form.prepNotes} onChange={(e) => setForm({ ...form, prepNotes: e.target.value })} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save & Schedule Reminders</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

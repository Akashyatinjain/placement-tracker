'use client';

import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { Bookmark, CalendarClock, ExternalLink, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { formatDateTime } from '@placepilot/backend/utils/format';
import { INTERVIEW_QUESTION_CATEGORIES } from '@placepilot/backend/constants';
import { JobListStatus } from '@/features/jobs/job-list-status';
import { interviewQuery, requestJobData } from '@/features/jobs/job-queries';
import { toLocalDateTimeInput } from '@/features/jobs/local-date-time';
import { setInterviewCategory, setInterviewTab } from '@/stores/workspace-store';

const emptyInterview = {
    companyName: '',
    jobRole: '',
    roundName: 'Technical Round 1',
    interviewType: 'TECHNICAL',
    scheduledAt: '',
    durationMinutes: '45',
    meetingLink: '',
    interviewerInfo: '',
    prepNotes: '',
};

export default function InterviewsPage() {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const tab = useSelector((state) => state.workspace.interviewTab);
  const categoryFilter = useSelector((state) => state.workspace.interviewCategory);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [answerDrafts, setAnswerDrafts] = useState({});
  const [form, setForm] = useState(emptyInterview);
  const trackerQuery = useQuery({ ...interviewQuery(), enabled: tab === 'tracker' });
  const questionsQuery = useQuery({ ...interviewQuery('questions', categoryFilter), enabled: tab === 'bank' });
  const interviewMutation = useMutation({
    mutationFn: ({ path = '/api/v1/interviews', method, body }) => requestJobData(path, { method, body }),
    onSuccess: async (_, { closeEditor, message }) => {
      if (closeEditor) {
        setModalOpen(false);
        setForm(emptyInterview);
        setEditing(null);
      }
      toast.success(message);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['interviews', 'tracker'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar'] }),
        invalidateDashboard(queryClient, 'summary', 'pipeline'),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });
  const answerMutation = useMutation({
    mutationFn: (body) => requestJobData('/api/v1/interviews', { method: 'PATCH', body }),
    onSuccess: async () => {
      toast.success('Question progress saved');
      await queryClient.invalidateQueries({ queryKey: ['interviews', 'questions'] });
    },
    onError: (error) => toast.error(error.message),
  });

  function openEditor(interview = null, reschedule = false) {
    const scheduledAt = toLocalDateTimeInput(interview?.scheduledAt);
    setEditing(interview ? { id: interview.id, scheduledAt, result: interview.result, reschedule } : null);
    setForm(interview ? {
      companyName: interview.companyName,
      jobRole: interview.jobRole,
      roundName: interview.roundName,
      interviewType: interview.interviewType,
      scheduledAt,
      durationMinutes: String(interview.durationMinutes),
      meetingLink: interview.meetingLink ?? '',
      interviewerInfo: interview.interviewerInfo ?? '',
      prepNotes: interview.prepNotes ?? '',
    } : emptyInterview);
    setModalOpen(true);
  }

  function saveInterview(e) {
    e.preventDefault();
    const { scheduledAt, ...details } = form;
    const timeChanged = scheduledAt !== editing?.scheduledAt;
    if (editing?.reschedule && !timeChanged) {
      toast.error('Choose a new date or time to reschedule this interview.');
      return;
    }
    const rescheduled = editing && timeChanged && (
      editing.reschedule || ['PENDING', 'RESCHEDULED'].includes(editing.result)
    );
    interviewMutation.mutate({
      path: editing ? `/api/v1/interviews/${editing.id}` : '/api/v1/interviews',
      method: editing ? 'PATCH' : 'POST',
      message: rescheduled ? 'Interview rescheduled' : editing ? 'Interview updated' : 'Interview scheduled',
      closeEditor: true,
      body: {
        ...details,
        ...(timeChanged ? {
          scheduledAt: new Date(scheduledAt).toISOString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        } : {}),
        ...(rescheduled ? { result: 'RESCHEDULED' } : {}),
        durationMinutes: Number(form.durationMinutes || 45),
      },
    });
  }

  function updateInterviewResult(interview, result) {
    if (result === 'RESCHEDULED') {
      openEditor(interview, true);
      return;
    }
    interviewMutation.mutate({
      path: `/api/v1/interviews/${interview.id}`,
      method: 'PATCH',
      message: 'Interview result updated',
      body: { result },
    });
  }

  function deleteInterview(id) {
    interviewMutation.mutate({ path: `/api/v1/interviews/${id}`, method: 'DELETE', message: 'Interview deleted' });
  }

  const interviews = trackerQuery.data?.interviews ?? [];
  const questions = questionsQuery.data?.questionBank ?? [];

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
            <Button size="sm" onClick={() => openEditor()}>
              <Plus className="h-4 w-4" /> Schedule Interview
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(nextTab) => dispatch(setInterviewTab(nextTab))}>
        <TabsList>
          <TabsTrigger value="tracker">Scheduled Interviews{trackerQuery.data ? ` (${interviews.length})` : ''}</TabsTrigger>
          <TabsTrigger value="bank">Question Bank{questionsQuery.data ? ` (${questions.length})` : ''}</TabsTrigger>
        </TabsList>

        <TabsContent value="tracker" className="space-y-4">
          {trackerQuery.isPending || (trackerQuery.isError && !trackerQuery.data) ? (
            <JobListStatus query={trackerQuery} label="interviews" />
          ) : interviews.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No interviews scheduled yet"
              description="Schedule your next interview to automatically create calendar events and reminders."
              action={<Button size="sm" onClick={() => openEditor()}>Schedule Interview</Button>}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {interviews.map((iv) => (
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
                      <Select value={iv.result} disabled={interviewMutation.isPending} onValueChange={(v) => updateInterviewResult(iv, v)}>
                        <SelectTrigger aria-label={`Result for ${iv.companyName}`} className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {['PENDING', 'PASSED', 'FAILED', 'RESCHEDULED', 'CANCELLED'].map((r) => (
                            <SelectItem key={r} value={r}>{r}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit interview with ${iv.companyName}`} disabled={interviewMutation.isPending} onClick={() => openEditor(iv)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {iv.meetingLink ? (
                          <Button variant="outline" size="sm" asChild>
                            <a href={iv.meetingLink} target="_blank" rel="noreferrer">Join <ExternalLink className="h-3 w-3" /></a>
                          </Button>
                        ) : null}
                        <Button aria-label={`Remove interview with ${iv.companyName}`} disabled={interviewMutation.isPending} variant="ghost" size="icon-sm" onClick={() => deleteInterview(iv.id)}>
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
            <Select value={categoryFilter} onValueChange={(category) => dispatch(setInterviewCategory(category))}>
              <SelectTrigger aria-label="Question category" className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All categories</SelectItem>
                {INTERVIEW_QUESTION_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {questionsQuery.isPending || (questionsQuery.isError && !questionsQuery.data) ? (
            <JobListStatus query={questionsQuery} label="interview questions" />
          ) : questions.length === 0 ? (
            <EmptyState title="No questions in this category" />
          ) : <div className="space-y-3">
            {questions.map((q) => (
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
                      aria-label={q.userAnswer?.isBookmarked ? 'Remove bookmark' : 'Bookmark question'}
                      disabled={answerMutation.isPending}
                      onClick={() => answerMutation.mutate({ questionId: q.id, isBookmarked: !q.userAnswer?.isBookmarked })}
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
                    <Button size="sm" variant="outline" disabled={answerMutation.isPending} onClick={() => answerMutation.mutate({ questionId: q.id, answerText: answerDrafts[q.id] ?? q.userAnswer?.answerText ?? '' })}>Save</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>}
        </TabsContent>
      </Tabs>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.reschedule ? 'Reschedule Interview' : editing ? 'Edit Interview' : 'Schedule Interview Round'}</DialogTitle>
            <DialogDescription>Enter the start time in your browser’s time zone.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveInterview} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="interview-company">Company *</Label>
              <Input id="interview-company" required maxLength={140} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="interview-role">Job Role *</Label>
              <Input id="interview-role" required maxLength={140} value={form.jobRole} onChange={(e) => setForm({ ...form, jobRole: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="interview-round">Round Name *</Label>
              <Input id="interview-round" required maxLength={100} value={form.roundName} onChange={(e) => setForm({ ...form, roundName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="interview-type">Type</Label>
              <Select value={form.interviewType} onValueChange={(v) => setForm({ ...form, interviewType: v })}>
                <SelectTrigger id="interview-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['PHONE_SCREEN', 'ONLINE_ASSESSMENT', 'TECHNICAL', 'SYSTEM_DESIGN', 'HR', 'BEHAVIORAL', 'FINAL'].map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="interview-time">Date & Time *</Label>
              <Input id="interview-time" required type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="interview-duration">Duration (mins)</Label>
              <Input id="interview-duration" type="number" min="10" max="480" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="interview-link">Meeting Link</Label>
              <Input id="interview-link" type="url" placeholder="https://meet.google.com/..." value={form.meetingLink} onChange={(e) => setForm({ ...form, meetingLink: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="interview-contact">Interviewer details</Label>
              <Input id="interview-contact" maxLength={300} value={form.interviewerInfo} onChange={(e) => setForm({ ...form, interviewerInfo: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="interview-prep">Prep Notes</Label>
              <Textarea id="interview-prep" rows={2} maxLength={10000} value={form.prepNotes} onChange={(e) => setForm({ ...form, prepNotes: e.target.value })} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={interviewMutation.isPending}>{interviewMutation.isPending ? 'Saving…' : editing ? 'Save Changes' : 'Save & Schedule Reminders'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

'use client';

import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { fetchApiData } from '@/lib/api-query';
import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CalendarClock, ExternalLink, FileText, History, MessageSquarePlus, Pencil, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { APPLICATION_STATUSES, APPLICATION_STATUS_META } from '@placepilot/backend/constants';
import { formatCurrency, formatDateTime } from '@placepilot/backend/utils/format';
import { JobListStatus } from '@/features/jobs/job-list-status';
import { requestJobData } from '@/features/jobs/job-queries';
import { toLocalDateTimeInput } from '@/features/jobs/local-date-time';

export default function ApplicationDetailPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [noteText, setNoteText] = useState('');
  const [draft, setDraft] = useState(null);

  const detailQuery = useQuery({
    queryKey: ['application-detail', id],
    queryFn: ({ signal }) => fetchApiData(`/api/v1/applications/${id}`, { signal }),
  });

  const editMutation = useMutation({
    mutationFn: (body) => requestJobData(`/api/v1/applications/${id}`, { method: 'PATCH', body }),
    onSuccess: async () => {
      setDraft(null);
      toast.success('Application updated');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['application-detail', id] }),
        queryClient.invalidateQueries({ queryKey: ['applications'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar'] }),
        invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts'),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });

  function saveDetails(event) {
    event.preventDefault();
    const { deadline, applicationUrl, location, jobDescription, ...fields } = draft;
    editMutation.mutate({
      ...fields,
      applicationUrl: applicationUrl || null,
      location: location || null,
      jobDescription: jobDescription || null,
      ...(deadline !== toLocalDateTimeInput(app.deadline) ? {
        deadline: deadline ? new Date(deadline).toISOString() : null,
      } : {}),
    });
  }

  async function changeStatus(nextStatus) {
    const res = await fetch(`/api/v1/applications/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast.success('Status updated & recorded in timeline');
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts');
      queryClient.invalidateQueries({ queryKey: ['application-detail', id] });
    }
  }

  async function addNote(e) {
    e.preventDefault();
    if (!noteText.trim()) return;
    const res = await fetch(`/api/v1/applications/${id}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: noteText }),
    });
    if (res.ok) {
      setNoteText('');
      toast.success('Note added');
      queryClient.invalidateQueries({ queryKey: ['application-detail', id] });
    }
  }

  async function deleteApp() {
    const res = await fetch(`/api/v1/applications/${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success('Application removed');
      queryClient.removeQueries({ queryKey: ['application-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts');
      router.push('/applications');
    }
  }

  if (detailQuery.isLoading) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
  }
  if (detailQuery.isError && detailQuery.error.status !== 404 && !detailQuery.data) {
    return <JobListStatus query={detailQuery} label="this application" />;
  }

  const app = detailQuery.data;
  if (!app) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-slate-500">Application not found.</p>
        <Button asChild className="mt-4"><Link href="/applications">Back to Applications</Link></Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${app.companyName} — ${app.jobTitle}`}
        description={`${app.category.replace('_', '-')} • ${app.workMode} • ${app.location || 'Location unspecified'}`}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Applications', href: '/applications' },
          { label: app.companyName },
        ]}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/applications"><ArrowLeft className="h-4 w-4" /> Back</Link>
            </Button>
            {app.applicationUrl ? (
              <Button variant="outline" size="sm" asChild>
                <a href={app.applicationUrl} target="_blank" rel="noreferrer">
                  Posting <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            ) : null}
            <Button variant="outline" size="sm" disabled={editMutation.isPending} onClick={() => setDraft({
              companyName: app.companyName,
              jobTitle: app.jobTitle,
              location: app.location ?? '',
              applicationUrl: app.applicationUrl ?? '',
              deadline: toLocalDateTimeInput(app.deadline),
              jobDescription: app.jobDescription ?? '',
            })}>
              <Pencil className="h-4 w-4" /> Edit Details
            </Button>
            <Button variant="destructive" size="sm" onClick={deleteApp}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          </>
        }
      />

      <Dialog open={Boolean(draft)} onOpenChange={(open) => { if (!open) setDraft(null); }}>
        {draft ? (
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edit Application Details</DialogTitle>
              <DialogDescription>Deadlines use your browser’s time zone.</DialogDescription>
            </DialogHeader>
            <form onSubmit={saveDetails} className="grid gap-3 sm:grid-cols-2">
              {[
                { key: 'companyName', label: 'Company', maxLength: 140, required: true },
                { key: 'jobTitle', label: 'Job title', maxLength: 160, required: true },
                { key: 'location', label: 'Location', maxLength: 120 },
                { key: 'deadline', label: 'Application deadline', type: 'datetime-local' },
                { key: 'applicationUrl', label: 'Posting URL', maxLength: 2048, type: 'url' },
              ].map(({ key, label, ...inputProps }) => (
                <div key={key} className={key === 'applicationUrl' ? 'space-y-1 sm:col-span-2' : 'space-y-1'}>
                  <Label htmlFor={`edit-${key}`}>{label}</Label>
                  <Input id={`edit-${key}`} {...inputProps} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
                </div>
              ))}
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="edit-job-description">Job description</Label>
                <Textarea id="edit-job-description" rows={4} maxLength={25000} value={draft.jobDescription} onChange={(e) => setDraft({ ...draft, jobDescription: e.target.value })} />
              </div>
              <DialogFooter className="sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
                <Button type="submit" disabled={editMutation.isPending}>{editMutation.isPending ? 'Saving…' : 'Save Changes'}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Pipeline Status & Metadata</CardTitle>
                <CardDescription>Every stage change is timestamped below</CardDescription>
              </div>
              <StatusBadge status={app.status} />
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Update Stage</p>
                <Select value={app.status} onValueChange={changeStatus}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {APPLICATION_STATUSES.map((st) => (
                      <SelectItem key={st} value={st}>{APPLICATION_STATUS_META[st]?.label || st}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <p className="text-xs text-slate-500">Compensation</p>
                <p className="mt-2 font-mono text-sm font-semibold">
                  {app.salaryAmount ? formatCurrency(app.salaryAmount, app.salaryCurrency) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Deadline</p>
                <p className="mt-2 text-sm font-medium">{app.deadline ? formatDateTime(app.deadline) : '—'}</p>
              </div>
              {app.requiredSkills?.length > 0 ? (
                <div className="sm:col-span-3">
                  <p className="mb-1.5 text-xs text-slate-500">Required Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {app.requiredSkills.map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}
                  </div>
                </div>
              ) : null}
              {app.jobDescription ? (
                <div className="sm:col-span-3">
                  <p className="mb-1 text-xs text-slate-500">Job Description</p>
                  <p className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950/60">
                    {app.jobDescription}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><MessageSquarePlus className="h-4 w-4 text-indigo-600" /> Notes & Recruiter Context</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addNote} className="space-y-2">
                <Textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add interview prep notes, recruiter feedback, or referral follow-ups..." />
                <Button type="submit" size="sm">Add Note</Button>
              </form>
              <div className="space-y-2.5">
                {(app.notes || []).map((n) => (
                  <div key={n.id} className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
                    <p className="whitespace-pre-wrap">{n.content}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(n.createdAt, 'Asia/Kolkata', 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><History className="h-4 w-4 text-indigo-600" /> Transition Timeline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(app.statusHistory || []).map((h) => (
                <div key={h.id} className="border-l-2 border-indigo-200 pl-3 dark:border-indigo-900">
                  <p className="text-xs font-semibold">
                    {APPLICATION_STATUS_META[h.toStatus]?.label || h.toStatus}
                  </p>
                  {h.note ? <p className="text-xs text-slate-600 dark:text-slate-400">{h.note}</p> : null}
                  <p className="font-mono text-[10px] text-slate-400">
                    {formatDateTime(h.changedAt, 'Asia/Kolkata', 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><CalendarClock className="h-4 w-4 text-indigo-600" /> Interviews & Resume</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <FileText className="h-4 w-4 text-slate-500" />
                <span>Resume: {app.resume?.title || 'Default profile resume'}</span>
              </div>
              {(app.interviews || []).map((iv) => (
                <div key={iv.id} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <p className="font-semibold">{iv.roundName}</p>
                  <p className="text-slate-500">{formatDateTime(iv.scheduledAt, iv.timezone, 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                </div>
              ))}
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href="/interviews">Manage Interviews</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

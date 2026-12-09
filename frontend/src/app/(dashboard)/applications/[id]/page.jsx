'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CalendarClock, ExternalLink, FileText, History, MessageSquarePlus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { APPLICATION_STATUSES, APPLICATION_STATUS_META } from '@placepilot/backend/constants';
import { formatCurrency, formatDateTime } from '@placepilot/backend/utils/format';

export default function ApplicationDetailPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [noteText, setNoteText] = useState('');

  const detailQuery = useQuery({
    queryKey: ['application-detail', id],
    queryFn: async () => {
      const res = await fetch(`/api/v1/applications/${id}`);
      if (!res.ok) throw new Error('Application not found');
      return (await res.json()).data;
    },
  });

  async function changeStatus(nextStatus) {
    const res = await fetch(`/api/v1/applications/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast.success('Status updated & recorded in timeline');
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
      router.push('/applications');
    }
  }

  if (detailQuery.isLoading) {
    return <Skeleton className="h-96 w-full rounded-xl" />;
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
            <Button variant="destructive" size="sm" onClick={deleteApp}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          </>
        }
      />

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

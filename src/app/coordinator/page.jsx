'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, GraduationCap, Plus } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';

export default function CoordinatorPortalPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    institutionId: '',
    companyName: '',
    jobRole: '',
    ctcOrStipend: '',
    branchesText: 'Computer Science & Engineering, Information Technology',
    gradYearsText: '2027',
    minCgpa: '7.5',
    maxBacklogs: '0',
    registrationDeadline: '',
    venue: '',
    announcementText: '',
  });

  const coordQuery = useQuery({
    queryKey: ['coordinator-drives'],
    queryFn: async () => {
      const res = await fetch('/api/v1/placements');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  const memberships = coordQuery.data?.memberships || [];
  const drives = coordQuery.data?.drives || [];

  async function publishDrive(e) {
    e.preventDefault();
    const institutionId = form.institutionId || memberships[0]?.institutionId;
    if (!institutionId) return toast.error('No authorized institution linked to your coordinator account');

    const res = await fetch('/api/v1/placements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        institutionId,
        companyName: form.companyName,
        jobRole: form.jobRole,
        ctcOrStipend: form.ctcOrStipend,
        eligibleBranches: form.branchesText.split(',').map((s) => s.trim()).filter(Boolean),
        eligibleGradYears: form.gradYearsText.split(',').map((s) => Number(s.trim())).filter(Boolean),
        minCgpa: form.minCgpa ? Number(form.minCgpa) : null,
        maxBacklogs: form.maxBacklogs ? Number(form.maxBacklogs) : null,
        registrationDeadline: new Date(form.registrationDeadline).toISOString(),
        venue: form.venue || null,
        announcementText: form.announcementText || null,
        isPublished: true,
      }),
    });
    if (res.ok) {
      toast.success('Placement drive published & eligible students notified');
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coordinator-drives'] });
    } else {
      toast.error('Failed to publish drive');
    }
  }

  async function updateRegistration(registrationId, status) {
    const res = await fetch('/api/v1/placements', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ registrationId, status }),
    });
    if (res.ok) {
      toast.success('Student registration updated');
      queryClient.invalidateQueries({ queryKey: ['coordinator-drives'] });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Placement Coordinator Portal"
        description="Institution-isolated drive authoring, student registration tracking, and verified CSV report exports. Private resumes and personal notes remain strictly hidden."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Coordinator' }]}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <a href="/api/v1/placements/export" download><Download className="h-4 w-4" /> Export Report CSV</a>
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Publish Drive
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        {drives.map((d) => (
          <Card key={d.id}>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <GraduationCap className="h-4 w-4 text-indigo-600" />
                    {d.companyName} — {d.jobRole}
                  </CardTitle>
                  <CardDescription>{d.institution?.name} • {d.ctcOrStipend} • Min CGPA: {d.minCgpa ?? 'Any'}</CardDescription>
                </div>
                <Badge>{d.registrations?.length || 0} Registered</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {(d.registrations || []).length === 0 ? (
                <p className="text-slate-500">No student registrations recorded yet.</p>
              ) : (
                (d.registrations || []).map((reg) => (
                  <div key={reg.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                    <div>
                      <p className="font-semibold">{reg.user.name} ({reg.user.email})</p>
                      <p className="text-slate-500">
                        {reg.user.studentProfile?.department || 'Dept unknown'} • CGPA: {reg.user.studentProfile?.currentCgpa ?? '—'}
                      </p>
                    </div>
                    <Select value={reg.status} onValueChange={(v) => updateRegistration(reg.id, v)}>
                      <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {['REGISTERED', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEWING', 'SELECTED', 'REJECTED'].map((st) => (
                          <SelectItem key={st} value={st}>{st}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Publish Institutional Placement Drive</DialogTitle></DialogHeader>
          <form onSubmit={publishDrive} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Company *</Label><Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
            <div className="space-y-1"><Label>Job Role *</Label><Input required value={form.jobRole} onChange={(e) => setForm({ ...form, jobRole: e.target.value })} /></div>
            <div className="space-y-1"><Label>CTC / Stipend</Label><Input placeholder="18 LPA" value={form.ctcOrStipend} onChange={(e) => setForm({ ...form, ctcOrStipend: e.target.value })} /></div>
            <div className="space-y-1"><Label>Registration Deadline *</Label><Input required type="datetime-local" value={form.registrationDeadline} onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })} /></div>
            <div className="space-y-1"><Label>Minimum CGPA</Label><Input type="number" step="0.1" value={form.minCgpa} onChange={(e) => setForm({ ...form, minCgpa: e.target.value })} /></div>
            <div className="space-y-1"><Label>Max Active Backlogs</Label><Input type="number" value={form.maxBacklogs} onChange={(e) => setForm({ ...form, maxBacklogs: e.target.value })} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Eligible Branches (comma-separated)</Label><Input value={form.branchesText} onChange={(e) => setForm({ ...form, branchesText: e.target.value })} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Announcement Notes</Label><Textarea rows={2} value={form.announcementText} onChange={(e) => setForm({ ...form, announcementText: e.target.value })} /></div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit">Publish Drive</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

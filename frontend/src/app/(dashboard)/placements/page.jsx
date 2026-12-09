'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, CheckCircle2, GraduationCap, XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { formatDateTime } from '@placepilot/backend/utils/format';

export default function CampusPlacementsPage() {
  const queryClient = useQueryClient();

  const drivesQuery = useQuery({
    queryKey: ['campus-placements'],
    queryFn: async () => {
      const res = await fetch('/api/v1/placements');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  async function registerForDrive(driveId) {
    const res = await fetch('/api/v1/placements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REGISTER', driveId }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json?.error?.message || 'Registration failed');
      return;
    }
    toast.success('Successfully registered for campus placement drive');
    queryClient.invalidateQueries({ queryKey: ['campus-placements'] });
  }

  const memberships = drivesQuery.data?.memberships || [];
  const drives = drivesQuery.data?.drives || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Placement Drives"
        description="Authorized drives hosted by your verified college placement cell with automatic eligibility evaluation."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Campus Placements' }]}
      />

      {memberships.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No verified institution linked"
          description="Select your institution code during Onboarding (e.g. NITBLR) or ask your placement coordinator to authorize your membership."
        />
      ) : drives.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No active campus placement drives"
          description="Published company drives from your institution will appear here automatically."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {drives.map((drive) => {
            const el = drive.eligibility;
            const reg = drive.myRegistration;
            return (
              <Card key={drive.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle>{drive.companyName} — {drive.jobRole}</CardTitle>
                      <CardDescription>
                        {drive.institution?.name} • {drive.ctcOrStipend || 'CTC TBA'}
                      </CardDescription>
                    </div>
                    <Badge
                      variant={
                        el.status === 'ELIGIBLE'
                          ? 'success'
                          : el.status === 'INELIGIBLE'
                          ? 'destructive'
                          : 'warning'
                      }
                    >
                      {el.status.replace('_', ' ')}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {drive.jobDescription ? <p className="text-slate-600 dark:text-slate-400">{drive.jobDescription}</p> : null}

                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {el.status === 'ELIGIBLE' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : el.status === 'INELIGIBLE' ? (
                        <XCircle className="h-4 w-4 text-rose-600" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                      )}
                      <span>{el.summary}</span>
                    </div>
                    <p className="mt-1 text-slate-500">
                      Min CGPA: {drive.minCgpa ?? 'Any'} • Max Backlogs: {drive.maxBacklogs ?? 'Any'} • Deadline: {formatDateTime(drive.registrationDeadline)}
                    </p>
                  </div>

                  {drive.announcementText ? (
                    <p className="rounded-md bg-indigo-50/60 p-2.5 text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                      Announcement: {drive.announcementText}
                    </p>
                  ) : null}

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-slate-500">{drive._count?.registrations || 0} student(s) registered</span>
                    {reg ? (
                      <Badge variant="default">Registered ({reg.status})</Badge>
                    ) : (
                      <Button
                        size="sm"
                        disabled={el.status !== 'ELIGIBLE'}
                        onClick={() => registerForDrive(drive.id)}
                      >
                        Register for Drive
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

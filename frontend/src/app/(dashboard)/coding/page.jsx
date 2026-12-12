'use client';

import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { fetchApiData } from '@/lib/api-query';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Code2, ExternalLink, Plus, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { CODING_PLATFORMS } from '@placepilot/backend/constants';
import { formatDateTime } from '@placepilot/backend/utils/format';

export default function CodingDashboardPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [activityForm, setActivityForm] = useState({ platform: 'LEETCODE', activityDate: new Date().toISOString().slice(0, 10), problemsSolved: '2', notes: '' });
  const [profileForm, setProfileForm] = useState({
    platform: 'CODEFORCES',
    username: '',
    totalSolved: '0',
    easySolved: '0',
    mediumSolved: '0',
    hardSolved: '0',
    contestRating: '',
    currentStreak: '0',
  });

  const statsQuery = useQuery({
    queryKey: ['coding-statistics'],
    queryFn: ({ signal }) => fetchApiData('/api/v1/coding/statistics', { signal }),
  });

  async function saveProfile(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/coding/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: profileForm.platform,
        username: profileForm.username,
        totalSolved: Number(profileForm.totalSolved || 0),
        easySolved: Number(profileForm.easySolved || 0),
        mediumSolved: Number(profileForm.mediumSolved || 0),
        hardSolved: Number(profileForm.hardSolved || 0),
        contestRating: profileForm.contestRating ? Number(profileForm.contestRating) : null,
        currentStreak: Number(profileForm.currentStreak || 0),
      }),
    });
    if (res.ok) {
      toast.success('Coding profile saved');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coding-statistics'] });
      invalidateDashboard(queryClient, 'summary', 'coding');
    } else {
      toast.error('Failed to save coding profile');
    }
  }

  async function syncProfile(id) {
    const res = await fetch(`/api/v1/coding/profiles/${id}/sync`, { method: 'POST' });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || 'Sync failed');
      return;
    }
    if (json.data.synced) {
      toast.success('Synchronized via official Codeforces public API');
    } else {
      toast.info(json.data.reason);
    }
    queryClient.invalidateQueries({ queryKey: ['coding-statistics'] });
    invalidateDashboard(queryClient, 'summary', 'coding');
  }

  async function logActivity(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/coding/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: activityForm.platform,
        activityDate: activityForm.activityDate,
        problemsSolved: Number(activityForm.problemsSolved),
        notes: activityForm.notes,
      }),
    });
    if (res.ok) {
      toast.success('Logged daily coding activity');
      queryClient.invalidateQueries({ queryKey: ['coding-statistics'] });
      invalidateDashboard(queryClient, 'summary', 'coding');
    }
  }

  const data = statsQuery.data;
  const totals = data?.totals || { totalSolved: 0, easySolved: 0, mediumSolved: 0, hardSolved: 0, maxStreak: 0 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unified Coding Dashboard"
        description="Track problem solving across 9 competitive & interview platforms. Data origin is transparently labeled Synced or Manual."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Coding Dashboard' }]}
        actions={
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Link / Update Platform
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Total Solved', value: totals.totalSolved },
          { label: 'Easy', value: totals.easySolved },
          { label: 'Medium', value: totals.mediumSolved },
          { label: 'Hard', value: totals.hardSolved },
          { label: 'Best Streak', value: `${totals.maxStreak}d` },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4">
              <p className="text-xs text-slate-500">{k.label}</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CODING_PLATFORMS.map((platform) => {
          const linked = (data?.profiles || []).find((p) => p.platform === platform.id);
          return (
            <Card key={platform.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Code2 className="h-4 w-4 text-indigo-600" />
                      {platform.name}
                    </CardTitle>
                    <CardDescription className="mt-0.5">
                      {linked ? `@${linked.username}` : 'Not linked'}
                    </CardDescription>
                  </div>
                  <Badge variant={linked?.syncStatus === 'SYNC_FAILED' ? 'destructive' : linked?.dataOrigin === 'SYNCED' ? 'success' : linked ? 'default' : 'outline'}>
                    {linked?.syncStatus === 'SYNC_FAILED' ? 'Sync failed' : linked ? (linked.dataOrigin === 'SYNCED' ? 'Synced' : 'Manually Entered') : 'Unavailable'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {linked?.statistics ? (
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center font-mono dark:bg-slate-950">
                    <div><span className="block text-[10px] text-slate-500">SOLVED</span><strong>{linked.statistics.totalSolved}</strong></div>
                    <div><span className="block text-[10px] text-slate-500">RATING</span><strong>{linked.statistics.contestRating || '—'}</strong></div>
                    <div><span className="block text-[10px] text-slate-500">STREAK</span><strong>{linked.statistics.currentStreak}d</strong></div>
                  </div>
                ) : (
                  <p className="text-slate-500">
                    {platform.supportsOfficialApi
                      ? 'Supports live synchronization via official public API.'
                      : 'No public sync API — link handle & record progress honestly.'}
                  </p>
                )}

                {linked?.platform === 'CODEFORCES' && linked.dataOrigin === 'SYNCED' ? (
                  <p className="text-slate-500">Solve counts cover the latest 500 public submissions.</p>
                ) : null}
                {linked?.lastSyncedAt ? (
                  <p className="text-slate-500">Last synced {formatDateTime(linked.lastSyncedAt)}</p>
                ) : null}
                {linked?.lastError ? <p className="text-rose-600">{linked.lastError}</p> : null}
                <div className="flex items-center justify-between gap-2">
                  {linked?.profileUrl ? (
                    <Button variant="outline" size="sm" asChild>
                      <a href={linked.profileUrl} target="_blank" rel="noreferrer">
                        Profile <ExternalLink className="h-3 w-3" />
                      </a>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setProfileForm((f) => ({ ...f, platform: platform.id }));
                        setModalOpen(true);
                      }}
                    >
                      Connect
                    </Button>
                  )}

                  {linked && platform.supportsOfficialApi ? (
                    <Button size="sm" onClick={() => syncProfile(linked.id)}>
                      <RefreshCw className="h-3.5 w-3.5" /> Sync Official
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Log Daily Coding Session</CardTitle>
          <CardDescription>Record verified daily practice across platforms</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={logActivity} className="grid gap-3 sm:grid-cols-4">
            <Select value={activityForm.platform} onValueChange={(v) => setActivityForm({ ...activityForm, platform: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CODING_PLATFORMS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input type="date" value={activityForm.activityDate} onChange={(e) => setActivityForm({ ...activityForm, activityDate: e.target.value })} />
            <Input type="number" min="0" placeholder="Solved count" value={activityForm.problemsSolved} onChange={(e) => setActivityForm({ ...activityForm, problemsSolved: e.target.value })} />
            <Button type="submit">Save Activity</Button>
          </form>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Link or Update Coding Profile</DialogTitle>
            <DialogDescription>Self-reported values are clearly labeled as Manually Entered.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Platform</Label>
              <Select value={profileForm.platform} onValueChange={(v) => setProfileForm({ ...profileForm, platform: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CODING_PLATFORMS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Username / Handle *</Label>
              <Input required value={profileForm.username} onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Total Solved</Label>
              <Input type="number" value={profileForm.totalSolved} onChange={(e) => setProfileForm({ ...profileForm, totalSolved: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Contest Rating</Label>
              <Input type="number" value={profileForm.contestRating} onChange={(e) => setProfileForm({ ...profileForm, contestRating: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Easy Solved</Label>
              <Input type="number" value={profileForm.easySolved} onChange={(e) => setProfileForm({ ...profileForm, easySolved: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Medium Solved</Label>
              <Input type="number" value={profileForm.mediumSolved} onChange={(e) => setProfileForm({ ...profileForm, mediumSolved: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Hard Solved</Label>
              <Input type="number" value={profileForm.hardSolved} onChange={(e) => setProfileForm({ ...profileForm, hardSolved: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Daily Streak</Label>
              <Input type="number" value={profileForm.currentStreak} onChange={(e) => setProfileForm({ ...profileForm, currentStreak: e.target.value })} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save Profile</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

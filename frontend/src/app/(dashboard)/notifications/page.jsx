'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { formatDateTime } from '@placepilot/backend/utils/format';

export default function NotificationsPage() {
  const queryClient = useQueryClient();

  const notifQuery = useQuery({
    queryKey: ['notifications-page'],
    queryFn: async () => {
      const res = await fetch('/api/v1/notifications');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  async function markAllRead() {
    await fetch('/api/v1/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'MARK_ALL_READ' }),
    });
    toast.success('All notifications marked as read');
    queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-bell'] });
  }

  async function markRead(id) {
    await fetch('/api/v1/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'MARK_READ', notificationId: id }),
    });
    queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-bell'] });
  }

  async function deleteNotif(id) {
    await fetch(`/api/v1/notifications?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
  }

  async function togglePref(pref, field, val) {
    await fetch('/api/v1/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'UPDATE_PREFERENCES',
        preferences: [{
          category: pref.category,
          inAppEnabled: field === 'inAppEnabled' ? val : pref.inAppEnabled,
          emailEnabled: field === 'emailEnabled' ? val : pref.emailEnabled,
          pushEnabled: field === 'pushEnabled' ? val : pref.pushEnabled,
        }],
      }),
    });
    queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
  }

  const items = notifQuery.data?.items || [];
  const preferences = notifQuery.data?.preferences || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        description="Event-driven alerts for interviews, deadlines, coding goals, campus drives, and account security."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Notifications' }]}
        actions={
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        }
      />

      <Tabs defaultValue="history">
        <TabsList>
          <TabsTrigger value="history">Notification History ({items.length})</TabsTrigger>
          <TabsTrigger value="preferences">Channel Preferences</TabsTrigger>
        </TabsList>

        <TabsContent value="history" className="space-y-3">
          {items.length === 0 ? (
            <EmptyState icon={Bell} title="No notifications yet" description="Reminders and security alerts will appear here." />
          ) : (
            items.map((n) => (
              <Card key={n.id} className={!n.isRead ? 'border-indigo-200 dark:border-indigo-900' : ''}>
                <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{n.category}</Badge>
                      {!n.isRead ? <Badge>Unread</Badge> : null}
                      <span className="font-mono text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</span>
                    </div>
                    <p className="text-sm font-semibold">{n.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{n.body}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {n.linkUrl ? (
                      <Button variant="outline" size="sm" asChild onClick={() => markRead(n.id)}>
                        <Link href={n.linkUrl}>Open</Link>
                      </Button>
                    ) : null}
                    <Button variant="ghost" size="icon-sm" onClick={() => deleteNotif(n.id)}>
                      <Trash2 className="h-4 w-4 text-rose-600" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="preferences">
          <Card>
            <CardHeader>
              <CardTitle>Per-Category Delivery Channels</CardTitle>
              <CardDescription>Choose where PlacePilot AI delivers each alert category</CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-slate-200 dark:divide-slate-800">
              {preferences.map((pref) => (
                <div key={pref.id} className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
                  <span className="text-sm font-medium">{pref.category.replace(/_/g, ' ')}</span>
                  <div className="flex items-center gap-6 text-xs">
                    <label className="flex items-center gap-2">
                      <Switch checked={pref.inAppEnabled} onCheckedChange={(v) => togglePref(pref, 'inAppEnabled', v)} />
                      In-App
                    </label>
                    <label className="flex items-center gap-2">
                      <Switch checked={pref.emailEnabled} onCheckedChange={(v) => togglePref(pref, 'emailEnabled', v)} />
                      Email
                    </label>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

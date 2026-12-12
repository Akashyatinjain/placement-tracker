'use client';

import { fetchApiData } from '@/lib/api-query';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BellRing, Calendar as CalendarIcon, Download, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
const calendarDateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export default function CalendarPage() {
  const queryClient = useQueryClient();
  const [view, setView] = useState('agenda');
  const [modalOpen, setModalOpen] = useState(false);
  const [isSavingEvent, setIsSavingEvent] = useState(false);
  const [deletingEventId, setDeletingEventId] = useState(null);
  const [form, setForm] = useState({
    title: '',
    eventType: 'DEADLINE',
    startAt: '',
    description: '',
    reminderOffsets: ['7d', '3d', '1d', '1h'],
  });

  const calQuery = useQuery({
    queryKey: ['calendar'],
    queryFn: ({ signal }) => fetchApiData('/api/v1/calendar?view=workspace', { signal }),
  });

  async function createEvent(e) {
    e.preventDefault();
    setIsSavingEvent(true);
    try {
      await fetchApiData('/api/v1/calendar', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          eventType: form.eventType,
          startAt: new Date(form.startAt).toISOString(),
          description: form.description || null,
          reminderOffsets: form.reminderOffsets,
        }),
      });
      toast.success('Event & automated reminders scheduled');
      setModalOpen(false);
      setForm({ title: '', eventType: 'DEADLINE', startAt: '', description: '', reminderOffsets: ['7d', '3d', '1d', '1h'] });
      await queryClient.invalidateQueries({ queryKey: ['calendar'] });
    } catch (error) {
      toast.error(error.message || 'Failed to schedule event');
    } finally {
      setIsSavingEvent(false);
    }
  }

  async function deleteEvent(id) {
    setDeletingEventId(id);
    try {
      await fetchApiData(`/api/v1/calendar?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast.success('Event and associated reminders removed');
      await queryClient.invalidateQueries({ queryKey: ['calendar'] });
    } catch (error) {
      toast.error(error.message || 'Could not delete event');
    } finally {
      setDeletingEventId(null);
    }
  }

  function toggleOffset(offset) {
    setForm((prev) => ({
      ...prev,
      reminderOffsets: prev.reminderOffsets.includes(offset)
        ? prev.reminderOffsets.filter((o) => o !== offset)
        : [...prev.reminderOffsets, offset],
    }));
  }

  const events = calQuery.data?.events || [];
  const reminders = calQuery.data?.reminders || [];

  const now = new Date();
  const today = now.toDateString();
  const weekStart = now.getTime() - 86_400_000;
  const weekEnd = now.getTime() + 7 * 86_400_000;
  const filteredEvents = view === 'agenda' ? events : events.filter((event) => {
    const date = new Date(event.startAt);
    if (view === 'day') return date.toDateString() === today;
    if (view === 'week') return date.getTime() >= weekStart && date.getTime() <= weekEnd;
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Career Calendar & Automated Reminders"
        description="Events are stored in UTC, rendered in your configured timezone, and backed by idempotent Inngest reminders."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Calendar' }]}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <a href="/api/v1/calendar/ics" download><Download className="h-4 w-4" /> Export .ICS</a>
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Add Event
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={view} onValueChange={setView}>
          <TabsList>
            <TabsTrigger value="agenda">Agenda</TabsTrigger>
            <TabsTrigger value="day">Today</TabsTrigger>
            <TabsTrigger value="week">This Week</TabsTrigger>
            <TabsTrigger value="month">This Month</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader><CardTitle>Scheduled Career Events</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {calQuery.isPending ? <p role="status" className="text-sm text-slate-500">Loading calendar…</p> : null}
            {calQuery.isError ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 p-4 text-sm text-rose-700 dark:border-rose-900 dark:text-rose-300">
                <p>Could not load calendar events. {calQuery.error?.message}</p>
                <Button size="sm" variant="outline" disabled={calQuery.isFetching} onClick={() => calQuery.refetch()}>Retry</Button>
              </div>
            ) : null}
            {!calQuery.isPending && !calQuery.isError && filteredEvents.length === 0 ? (
              <EmptyState icon={CalendarIcon} title="No events in this view" description="Add deadlines, interviews, assessments, or DSA revision sessions." />
            ) : null}
            {filteredEvents.length > 0 ? (
              filteredEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{ev.eventType}</Badge>
                      <span className="font-semibold text-sm">{ev.title}</span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-500">
                      {calendarDateTime.format(new Date(ev.startAt))}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${ev.title}`} disabled={deletingEventId === ev.id} onClick={() => deleteEvent(ev.id)}>
                    <Trash2 className="h-4 w-4 text-rose-600" />
                  </Button>
                </div>
              ))
            ) : null}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><BellRing className="h-4 w-4 text-indigo-600" /> Reminder Queue</CardTitle>
            <CardDescription>7d / 3d / 1d / 1h automated schedule</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {reminders.length === 0 ? (
              <p className="text-slate-500">No active reminders queued.</p>
            ) : (
              reminders.map((r) => (
                <div key={r.id} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-medium truncate">{r.title}</span>
                    <Badge variant={r.status === 'SENT' ? 'success' : r.status === 'CANCELLED' ? 'secondary' : 'default'}>{r.status}</Badge>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {calendarDateTime.format(new Date(r.scheduledFor))}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Calendar Event</DialogTitle></DialogHeader>
          <form onSubmit={createEvent} className="space-y-3">
            <div className="space-y-1">
              <Label>Event Title *</Label>
              <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Category</Label>
                <Select value={form.eventType} onValueChange={(v) => setForm({ ...form, eventType: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {['DEADLINE', 'INTERVIEW', 'ASSESSMENT', 'DRIVE', 'CONTEST', 'FOLLOW_UP', 'REVISION', 'GOAL'].map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Date & Time *</Label>
                <Input required type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Automated Reminder Offsets</Label>
              <div className="flex flex-wrap gap-3 text-xs">
                {['7d', '3d', '1d', '1h'].map((off) => (
                  <label key={off} className="flex items-center gap-1.5">
                    <Checkbox checked={form.reminderOffsets.includes(off)} onCheckedChange={() => toggleOffset(off)} />
                    <span>{off} before</span>
                  </label>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSavingEvent || !form.title.trim() || !form.startAt}>
                {isSavingEvent ? 'Scheduling…' : 'Schedule'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

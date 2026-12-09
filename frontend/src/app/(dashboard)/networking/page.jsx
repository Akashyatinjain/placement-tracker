'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink, Plus, Sparkles, Trash2, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { REFERRAL_STATUSES } from '@placepilot/backend/constants';

export default function NetworkingCrmPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [draftModal, setDraftModal] = useState({ open: false, text: '' });
  const [form, setForm] = useState({
    name: '',
    company: '',
    designation: '',
    email: '',
    linkedinUrl: '',
    referralStatus: 'NOT_CONTACTED',
    followUpDate: '',
    notes: '',
  });

  const netQuery = useQuery({
    queryKey: ['networking'],
    queryFn: async () => {
      const res = await fetch('/api/v1/networking');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  async function addContact(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/networking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        followUpDate: form.followUpDate ? new Date(form.followUpDate).toISOString() : null,
      }),
    });
    if (res.ok) {
      toast.success('Recruiter contact added');
      setModalOpen(false);
      setForm({ name: '', company: '', designation: '', email: '', linkedinUrl: '', referralStatus: 'NOT_CONTACTED', followUpDate: '', notes: '' });
      queryClient.invalidateQueries({ queryKey: ['networking'] });
    }
  }

  async function updateStatus(id, referralStatus) {
    const res = await fetch('/api/v1/networking', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, referralStatus }),
    });
    if (res.ok) {
      toast.success('Referral status updated');
      queryClient.invalidateQueries({ queryKey: ['networking'] });
    }
  }

  async function draftMessage(contact, purpose) {
    const res = await fetch('/api/v1/networking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'GENERATE_OUTREACH',
        recipientName: contact.name,
        company: contact.company,
        role: 'Software Engineer',
        purpose,
      }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setDraftModal({ open: true, text: json.data.draft });
    }
  }

  async function deleteContact(id) {
    await fetch(`/api/v1/networking?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['networking'] });
  }

  const contacts = netQuery.data?.contacts || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recruiter & Networking CRM"
        description="Track recruiter conversations, referral stages, and follow-up dates. No automated mass messaging."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Recruiter CRM' }]}
        actions={
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Contact
          </Button>
        }
      />

      {contacts.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No recruiter or referral contacts yet"
          description="Keep track of hiring managers, alumni referrals, and follow-up dates."
          action={<Button size="sm" onClick={() => setModalOpen(true)}>Add Contact</Button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {contacts.map((c) => (
            <Card key={c.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{c.name}</CardTitle>
                    <CardDescription>{c.designation ? `${c.designation} at ` : ''}{c.company}</CardDescription>
                  </div>
                  <Badge variant={c.referralStatus === 'REFERRAL_RECEIVED' ? 'success' : 'default'}>
                    {c.referralStatus.replace(/_/g, ' ')}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {c.notes ? <p className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950">{c.notes}</p> : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Select value={c.referralStatus} onValueChange={(v) => updateStatus(c.id, v)}>
                    <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {REFERRAL_STATUSES.map((st) => <SelectItem key={st} value={st}>{st.replace(/_/g, ' ')}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => draftMessage(c, 'REFERRAL_REQUEST')}>
                      <Sparkles className="h-3.5 w-3.5" /> Draft Outreach
                    </Button>
                    {c.linkedinUrl ? (
                      <Button variant="ghost" size="icon-sm" asChild>
                        <a href={c.linkedinUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /></a>
                      </Button>
                    ) : null}
                    <Button variant="ghost" size="icon-sm" onClick={() => deleteContact(c.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Recruiter or Referral Contact</DialogTitle></DialogHeader>
          <form onSubmit={addContact} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Name *</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1"><Label>Company *</Label><Input required value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></div>
            <div className="space-y-1"><Label>Designation</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
            <div className="space-y-1"><Label>Professional Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>LinkedIn URL</Label><Input type="url" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Conversation Notes</Label><Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save Contact</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={draftModal.open} onOpenChange={(o) => setDraftModal((p) => ({ ...p, open: o }))}>
        <DialogContent>
          <DialogHeader><DialogTitle>Outreach Message Draft (Copy & Send Manually)</DialogTitle></DialogHeader>
          <Textarea rows={8} value={draftModal.text} onChange={(e) => setDraftModal((p) => ({ ...p, text: e.target.value }))} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

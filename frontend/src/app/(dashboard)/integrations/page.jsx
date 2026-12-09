'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Mail, Plug, RefreshCw, Shield, Unplug } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/shared/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { APPLICATION_STATUS_META, APPLICATION_STATUSES } from '@placepilot/backend/constants';

const STATUS_BADGE = {
  CONNECTED: { variant: 'success', label: 'Connected' },
  MANUAL_PROFILE: { variant: 'default', label: 'Manual Profile' },
  SYNCING: { variant: 'warning', label: 'Synchronizing' },
  SYNC_FAILED: { variant: 'destructive', label: 'Sync Failed' },
  AUTH_EXPIRED: { variant: 'warning', label: 'Auth Expired' },
  REAUTH_REQUIRED: { variant: 'warning', label: 'Reauthorization Required' },
  DISCONNECTED: { variant: 'secondary', label: 'Disconnected' },
  NOT_CONFIGURED: { variant: 'outline', label: 'Not Configured' },
};

export default function IntegrationsPage() {
  const queryClient = useQueryClient();
  const [ghUser, setGhUser] = useState('');
  const [liUrl, setLiUrl] = useState('');

  const [emailInput, setEmailInput] = useState({ subject: '', sender: '', body: '' });
  const [parsedEmail, setParsedEmail] = useState(null);
  const [emailApplication, setEmailApplication] = useState({ companyName: '', jobTitle: '', status: 'APPLIED' });
  const [savingEmail, setSavingEmail] = useState(false);

  const intQuery = useQuery({
    queryKey: ['integrations'],
    queryFn: async () => {
      const res = await fetch('/api/v1/integrations');
      if (!res.ok) throw new Error('Failed to load integrations');
      return (await res.json()).data || [];
    },
  });

  async function connectManual(provider, payload) {
    const res = await fetch(`/api/v1/integrations/${provider}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json?.error?.message || 'Connection failed');
      return;
    }
    toast.success(`${provider} updated successfully`);
    queryClient.invalidateQueries({ queryKey: ['integrations'] });
  }

  async function disconnect(provider) {
    const res = await fetch(`/api/v1/integrations/${provider}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json?.error?.message || 'Disconnect requires recent authentication (last 15 mins)');
      return;
    }
    toast.success(`Disconnected ${provider}`);
    queryClient.invalidateQueries({ queryKey: ['integrations'] });
  }

  async function parseEmail(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/email-import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'PARSE', ...emailInput }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setParsedEmail(json.data);
      setEmailApplication({
        companyName: json.data.suggestedCompany || '',
        jobTitle: '',
        status: json.data.suggestedStatus,
      });
      toast.success('Email analyzed — review before confirming');
    } else {
      toast.error(json?.error?.message || 'Unable to parse email');
    }
  }

  async function confirmEmailApplication(event) {
    event.preventDefault();
    if (!parsedEmail) return;
    setSavingEmail(true);
    try {
      const response = await fetch('/api/v1/email-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...emailInput, ...emailApplication, action: 'CONFIRM_CREATE' }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error?.details?.[0]?.message || result.error?.message || 'Could not save the application');
        return;
      }
      toast.success('Application created from confirmed email update');
      setParsedEmail(null);
      setEmailInput({ subject: '', sender: '', body: '' });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
    } catch {
      toast.error('Could not save the application');
    } finally {
      setSavingEmail(false);
    }
  }

  function updateEmailInput(field, value) {
    setEmailInput((current) => ({ ...current, [field]: value }));
    setParsedEmail(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations Hub"
        description="Connect authorized external providers with minimal scopes, view real synchronization states, or use manual fallbacks."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Integrations' }]}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/integrations/developer">Open Developer Profiles</Link>
          </Button>
        }
      />

      {intQuery.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(intQuery.data || []).map((item) => {
            const st = STATUS_BADGE[item.status] || STATUS_BADGE.DISCONNECTED;
            return (
              <Card key={item.provider} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <Plug className="h-4 w-4 text-indigo-600" />
                        {item.name}
                      </CardTitle>
                      <CardDescription className="mt-1">{item.category}</CardDescription>
                    </div>
                    <Badge variant={st.variant}>{st.label}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <p className="text-slate-600 dark:text-slate-400">{item.description}</p>
                  <div className="flex items-start gap-1.5 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                    <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                    <span>Minimal scopes: {item.minimalScopes.join(', ')}</span>
                  </div>

                  {item.provider === 'github' ? (
                    <div className="flex gap-2">
                      <Input
                        placeholder={item.externalUsername || 'GitHub username'}
                        value={ghUser}
                        onChange={(e) => setGhUser(e.target.value)}
                      />
                      <Button size="sm" onClick={() => connectManual('github', { username: ghUser || item.externalUsername })}>
                        <RefreshCw className="h-3.5 w-3.5" /> Sync
                      </Button>
                    </div>
                  ) : null}

                  {item.provider === 'linkedin' ? (
                    <div className="flex gap-2">
                      <Input
                        placeholder={item.profileUrl || 'https://linkedin.com/in/handle'}
                        value={liUrl}
                        onChange={(e) => setLiUrl(e.target.value)}
                      />
                      <Button size="sm" onClick={() => connectManual('linkedin', { profileUrl: liUrl || item.profileUrl })}>
                        Save
                      </Button>
                    </div>
                  ) : null}

                  {!item.configured && item.provider !== 'github' && item.provider !== 'linkedin' ? (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      OAuth credentials not configured on server. Use ICS export or manual email import below.
                    </p>
                  ) : null}

                  {item.lastError ? <p className="text-[11px] text-rose-600">{item.lastError}</p> : null}

                  {item.status === 'CONNECTED' || item.status === 'MANUAL_PROFILE' ? (
                    <Button variant="ghost" size="sm" className="w-full text-rose-600" onClick={() => disconnect(item.provider)}>
                      <Unplug className="h-3.5 w-3.5" /> Disconnect
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Email Intelligence / Safe Manual Import */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-indigo-600" />
            Email Content Parser & Manual Import (Privacy-First)
          </CardTitle>
          <CardDescription>
            Paste an interview invitation, online assessment email, or offer note. PlacePilot extracts structured fields and always asks for your confirmation before modifying tracker records.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={parseEmail} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="em-subj">Email Subject</Label>
              <Input id="em-subj" placeholder="Interview invitation" value={emailInput.subject} onChange={(e) => updateEmailInput('subject', e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="em-from">Sender Address (Optional)</Label>
              <Input id="em-from" placeholder="recruiting@company.com" value={emailInput.sender} onChange={(e) => updateEmailInput('sender', e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="em-body">Email Content *</Label>
              <Textarea id="em-body" required rows={4} placeholder="Paste recruitment email body..." value={emailInput.body} onChange={(e) => updateEmailInput('body', e.target.value)} />
            </div>
            <Button type="submit" size="sm">Extract & Preview Proposal</Button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            {!parsedEmail ? (
              <p className="text-xs text-slate-500">Parsed company, detected status (Applied / OA / Interview / Offer / Rejection), and meeting links will appear here for confirmation.</p>
            ) : (
              <form onSubmit={confirmEmailApplication} className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <Badge>{parsedEmail.detectedCategory}</Badge>
                  <Badge variant="purple">Suggested: {parsedEmail.suggestedStatus}</Badge>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="email-company">Company</Label>
                  <Input id="email-company" required maxLength={140} value={emailApplication.companyName} onChange={(e) => setEmailApplication({ ...emailApplication, companyName: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="email-job-title">Job title</Label>
                  <Input id="email-job-title" required maxLength={160} value={emailApplication.jobTitle} onChange={(e) => setEmailApplication({ ...emailApplication, jobTitle: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="email-job-status">Application status</Label>
                  <Select value={emailApplication.status} onValueChange={(status) => setEmailApplication({ ...emailApplication, status })}>
                    <SelectTrigger id="email-job-status"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {APPLICATION_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>{APPLICATION_STATUS_META[status].label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {parsedEmail.detectedMeetingLink ? (
                  <p className="truncate text-xs text-indigo-600"><strong>Meeting Link:</strong> {parsedEmail.detectedMeetingLink}</p>
                ) : null}
                {parsedEmail.detectedDateText ? (
                  <p className="text-xs"><strong>Detected Date:</strong> {parsedEmail.detectedDateText}</p>
                ) : null}
                <Button size="sm" type="submit" disabled={savingEmail}>
                  <CheckCircle2 className="h-4 w-4" /> Confirm & Create Application
                </Button>
              </form>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

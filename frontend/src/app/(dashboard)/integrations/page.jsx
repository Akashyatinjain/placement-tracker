'use client';

import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { fetchApiData } from '@/lib/api-query';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  GitBranch,
  Loader2,
  BriefcaseBusiness,
  Mail,
  Plug,
  RefreshCw,
  Search,
  Shield,
  Unplug,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/shared/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { APPLICATION_STATUS_META, APPLICATION_STATUSES } from '@placepilot/backend/constants';
import { formatDateTime } from '@placepilot/backend/utils/format';

const STATUS_BADGE = {
  CONNECTED: { variant: 'success', label: 'Connected' },
  MANUAL_PROFILE: { variant: 'default', label: 'Manual Profile' },
  SYNCING: { variant: 'warning', label: 'Syncing' },
  SYNC_FAILED: { variant: 'destructive', label: 'Sync Failed' },
  AUTH_EXPIRED: { variant: 'warning', label: 'Auth Expired' },
  REAUTH_REQUIRED: { variant: 'warning', label: 'Reauthorization Required' },
  DISCONNECTED: { variant: 'secondary', label: 'Disconnected' },
  NOT_CONFIGURED: { variant: 'outline', label: 'Configuration Required' },
};

function getStatusMeta(item) {
  if (item.status === 'NOT_CONFIGURED' && item.manualSupported) {
    return { variant: 'outline', label: 'Manual Available' };
  }
  return STATUS_BADGE[item.status] || STATUS_BADGE.DISCONNECTED;
}

function ProviderLogo({ provider }) {
  const Logo = {
    github: GitBranch,
    linkedin: BriefcaseBusiness,
    leetcode: Code2,
    codeforces: Code2,
    google_calendar: CalendarDays,
    microsoft_calendar: CalendarDays,
    gmail: Mail,
    outlook: Mail,
  }[provider] || Plug;
  const color = provider === 'github'
    ? 'text-slate-900 dark:text-slate-100'
    : provider === 'linkedin'
      ? 'text-sky-700 dark:text-sky-400'
      : provider === 'google_calendar' || provider === 'gmail'
        ? 'text-blue-600 dark:text-blue-400'
        : 'text-indigo-600 dark:text-indigo-400';

  return (
    <span aria-hidden="true" className={`inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 ${color}`}>
      <Logo className="h-4 w-4" />
    </span>
  );
}

export default function IntegrationsPage() {
  const queryClient = useQueryClient();
  const handledOAuthReturn = useRef(false);
  const [ghUser, setGhUser] = useState('');
  const [liUrl, setLiUrl] = useState('');
  const [leetcodeUrl, setLeetcodeUrl] = useState('');
  const [codeforcesHandle, setCodeforcesHandle] = useState('');
  const [busy, setBusy] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [disconnectTarget, setDisconnectTarget] = useState(null);

  const [emailInput, setEmailInput] = useState({ subject: '', sender: '', body: '' });
  const [parsedEmail, setParsedEmail] = useState(null);
  const [emailApplication, setEmailApplication] = useState({ companyName: '', jobTitle: '', status: 'APPLIED' });
  const [parsingEmail, setParsingEmail] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);

  const intQuery = useQuery({
    queryKey: ['integrations'],
    queryFn: ({ signal }) => fetchApiData('/api/v1/integrations', { signal }),
  });

  useEffect(() => {
    if (handledOAuthReturn.current) return;
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get('oauth');
    if (!outcome) return;
    handledOAuthReturn.current = true;

    if (outcome === 'connected') {
      toast.success('GitHub connected. Sync your public profile whenever you are ready.');
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
    } else if (params.get('reason') === 'denied') {
      toast.error('GitHub access was not granted. No account was connected.');
    } else {
      toast.error('GitHub could not be connected. Retry the authorization or use manual profile sync.');
    }

    window.history.replaceState(window.history.state, '', '/integrations');
  }, [queryClient]);

  const integrations = intQuery.data || [];
  const categories = [...new Set(integrations.map((item) => item.category))].sort();
  const filteredIntegrations = integrations.filter((item) => {
    const query = searchTerm.trim().toLowerCase();
    const matchesQuery = !query ||
      `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(query);
    return matchesQuery && (categoryFilter === 'all' || item.category === categoryFilter);
  });

  function isBusy(key) {
    return Boolean(busy[key]);
  }

  function setBusyKey(key, value) {
    setBusy((current) => ({ ...current, [key]: value }));
  }

  async function connectManual(provider, payload) {
    const key = `${provider}:connect`;
    if (busy[key]) return;
    setBusyKey(key, true);
    try {
      const res = await fetch(`/api/v1/integrations/${provider}/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast.error(json?.error?.details?.[0]?.message || json?.error?.message || 'Connection failed');
        await queryClient.invalidateQueries({ queryKey: ['integrations'] });
        return;
      }
      toast.success(
        provider === 'github'
          ? 'GitHub public profile synced'
          : provider === 'linkedin'
            ? 'LinkedIn profile saved'
            : provider === 'leetcode'
              ? 'LeetCode profile link saved; stats remain manually entered'
              : provider === 'codeforces'
                ? 'Codeforces profile synced via the official API'
            : `${provider.replaceAll('_', ' ')} updated`,
      );
      await queryClient.invalidateQueries({ queryKey: ['integrations'] });
      if (provider === 'github' || provider === 'codeforces') invalidateDashboard(queryClient, 'coding');
    } catch {
      toast.error('Connection failed. Check your network connection and try again.');
    } finally {
      setBusyKey(key, false);
    }
  }

  async function disconnect(provider) {
    const key = `${provider}:disconnect`;
    if (busy[key]) return;
    setBusyKey(key, true);
    try {
      const res = await fetch(`/api/v1/integrations/${provider}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        toast.error(
          json?.error?.details?.[0]?.message ||
            json?.error?.message ||
            'Disconnect requires recent authentication (last 15 mins)',
        );
        return;
      }
      if (json.data?.providerRevoked === false) {
        toast.warning(`Disconnected ${provider.replaceAll('_', ' ')}, but GitHub could not confirm remote token revocation.`);
      } else {
        toast.success(`Disconnected ${provider.replaceAll('_', ' ')}`);
      }
      setDisconnectTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['integrations'] });
      if (provider === 'github' || provider === 'codeforces') invalidateDashboard(queryClient, 'coding');
    } catch {
      toast.error('Disconnect failed. Check your network connection and try again.');
    } finally {
      setBusyKey(key, false);
    }
  }

  function submitGitHub(event, item) {
    event.preventDefault();
    const username = ghUser.trim() || item.externalUsername;
    if (!username) {
      toast.error('Enter your GitHub username first');
      return;
    }
    connectManual('github', { username });
  }

  function submitLinkedIn(event, item) {
    event.preventDefault();
    const profileUrl = liUrl.trim() || item.profileUrl;
    if (!profileUrl) {
      toast.error('Enter your LinkedIn profile URL first');
      return;
    }
    connectManual('linkedin', { profileUrl });
  }

  function submitLeetCode(event, item) {
    event.preventDefault();
    const profileUrl = leetcodeUrl.trim() || item.profileUrl;
    if (!profileUrl) {
      toast.error('Enter your LeetCode profile URL first');
      return;
    }
    connectManual('leetcode', { profileUrl });
  }

  function submitCodeforces(event, item) {
    event.preventDefault();
    const username = codeforcesHandle.trim() || item.externalUsername;
    if (!username) {
      toast.error('Enter your Codeforces handle first');
      return;
    }
    connectManual('codeforces', { username });
  }

  async function parseEmail(e) {
    e.preventDefault();
    if (!emailInput.body.trim()) {
      toast.error('Paste the email content before extracting details');
      return;
    }
    setParsingEmail(true);
    try {
      const res = await fetch('/api/v1/email-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'PARSE', ...emailInput }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setParsedEmail(json.data);
        setEmailApplication({
          companyName: json.data.suggestedCompany || '',
          jobTitle: '',
          status: json.data.suggestedStatus,
        });
        toast.success('Email analyzed — review before confirming');
      } else {
        toast.error(json?.error?.details?.[0]?.message || json?.error?.message || 'Unable to parse email');
      }
    } catch {
      toast.error('Unable to parse email. Check your network connection and try again.');
    } finally {
      setParsingEmail(false);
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
      invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts');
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
        <Card>
          <CardContent className="flex items-center gap-3 p-6">
            <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Loading available integrations</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Checking connection status and available actions…</p>
            </div>
          </CardContent>
        </Card>
      ) : intQuery.isError ? (
        <Card className="border-rose-200 dark:border-rose-900/70">
          <CardContent className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">Could not load integrations</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {intQuery.error?.message || 'The integrations service is unavailable right now.'}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => intQuery.refetch()}
              disabled={intQuery.isFetching}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${intQuery.isFetching ? 'animate-spin' : ''}`} />
              {intQuery.isFetching ? 'Retrying' : 'Retry'}
            </Button>
          </CardContent>
        </Card>
      ) : integrations.length ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                aria-label="Search integrations"
                className="pl-9"
                placeholder="Search integrations"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label="Filter integrations by category" className="w-full sm:w-64">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {filteredIntegrations.length ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredIntegrations.map((item) => {
            const st = getStatusMeta(item);
            const connectKey = `${item.provider}:connect`;
            const disconnectKey = `${item.provider}:disconnect`;
            const connectPending = isBusy(connectKey);
            const disconnectPending = isBusy(disconnectKey);
            return (
              <Card key={item.provider} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <ProviderLogo provider={item.provider} />
                        {item.name}
                      </CardTitle>
                      <CardDescription className="mt-1">{item.category}</CardDescription>
                    </div>
                    <Badge variant={st.variant}>{st.label}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <p className="text-slate-600 dark:text-slate-400">{item.description}</p>
                  {item.minimalScopes.length ? (
                    <div className="flex items-start gap-1.5 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                      <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <span>Requested permissions: {item.minimalScopes.join(', ')}</span>
                    </div>
                  ) : null}

                  {item.provider === 'leetcode' ? (
                    <div className="space-y-2">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Profile link only. LeetCode does not provide an authorized public stats API, so PlacePilot will not scrape or invent your statistics.
                      </p>
                      <form className="flex gap-2" onSubmit={(event) => submitLeetCode(event, item)}>
                        <Input
                          aria-label="LeetCode profile URL"
                          placeholder={item.profileUrl || 'https://leetcode.com/u/handle/'}
                          value={leetcodeUrl}
                          disabled={connectPending}
                          onChange={(event) => setLeetcodeUrl(event.target.value)}
                        />
                        <Button size="sm" type="submit" disabled={connectPending}>
                          {connectPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          {connectPending ? 'Saving' : 'Save'}
                        </Button>
                      </form>
                    </div>
                  ) : null}

                  {item.provider === 'codeforces' ? (
                    <div className="space-y-2">
                      <form className="flex gap-2" onSubmit={(event) => submitCodeforces(event, item)}>
                        <Input
                          aria-label="Codeforces handle"
                          placeholder={item.externalUsername || 'Codeforces handle'}
                          value={codeforcesHandle}
                          disabled={connectPending}
                          onChange={(event) => setCodeforcesHandle(event.target.value)}
                        />
                        <Button size="sm" type="submit" disabled={connectPending}>
                          {connectPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                          {connectPending ? 'Syncing' : item.lastSyncedAt ? 'Sync Now' : 'Sync Profile'}
                        </Button>
                      </form>
                      {item.cachedSnapshot ? (
                        <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-center dark:bg-slate-950">
                          <div>
                            <span className="block text-[10px] text-slate-500">SOLVED</span>
                            <strong>{item.cachedSnapshot.totalSolved ?? 0}</strong>
                          </div>
                          <div>
                            <span className="block text-[10px] text-slate-500">RATING</span>
                            <strong>{item.cachedSnapshot.contestRating ?? '—'}</strong>
                          </div>
                        </div>
                      ) : null}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Official public API sync; solved count is based on the latest 500 submissions.
                      </p>
                    </div>
                  ) : null}

                  {item.externalUsername && item.status !== 'DISCONNECTED' ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Connected account:{' '}
                      {item.profileUrl ? (
                        <a href={item.profileUrl} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                          @{item.externalUsername}
                        </a>
                      ) : <span className="font-medium">{item.externalUsername}</span>}
                    </p>
                  ) : null}
                  {item.lastSyncedAt ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Last synced {formatDateTime(item.lastSyncedAt)}</p>
                  ) : null}

                  {item.provider === 'github' ? (
                    <div className="space-y-2">
                      {item.oauthSupported && item.configured ? (
                        <Button size="sm" className="w-full" asChild>
                          <a href={`/api/v1/integrations/${item.provider}/connect`}>
                            <GitBranch className="h-3.5 w-3.5" />
                            {item.status === 'CONNECTED' || item.status === 'AUTH_EXPIRED' || item.status === 'REAUTH_REQUIRED'
                              ? 'Reconnect GitHub'
                              : 'Connect GitHub'}
                          </a>
                        </Button>
                      ) : null}
                      <form className="flex gap-2" onSubmit={(event) => submitGitHub(event, item)}>
                        <Input
                          aria-label="GitHub username"
                          placeholder={item.externalUsername || 'GitHub username'}
                          value={ghUser}
                          disabled={connectPending}
                          onChange={(e) => setGhUser(e.target.value)}
                        />
                        <Button size="sm" type="submit" disabled={connectPending}>
                          {connectPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          {connectPending ? 'Syncing' : item.lastSyncedAt ? 'Sync Now' : 'Sync Profile'}
                        </Button>
                      </form>
                      {item.externalUsername && !item.lastSyncedAt ? (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          This account is linked. Sync to refresh your public repositories and profile details.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {item.provider === 'linkedin' ? (
                    <div className="space-y-2">
                      <form className="flex gap-2" onSubmit={(event) => submitLinkedIn(event, item)}>
                        <Input
                          aria-label="LinkedIn profile URL"
                          placeholder={item.profileUrl || 'https://linkedin.com/in/handle'}
                          value={liUrl}
                          disabled={connectPending}
                          onChange={(e) => setLiUrl(e.target.value)}
                        />
                        <Button size="sm" type="submit" disabled={connectPending}>
                          {connectPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          {connectPending ? 'Saving' : 'Save'}
                        </Button>
                      </form>
                      {item.profileUrl ? (
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          Saved profile:{' '}
                          <a
                            href={item.profileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-full items-center gap-1 truncate font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {item.profileUrl.replace(/^https:\/\/(www\.)?/, '')}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {item.provider === 'google_calendar' || item.provider === 'microsoft_calendar' ? (
                    <div className="space-y-2">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Export your interview and deadline schedule as an ICS file you can import into {item.name}.
                        {!item.configured ? ' Direct OAuth sync is not configured on this server.' : ''}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" asChild>
                          <a href="/api/v1/calendar/ics" download="placepilot-calendar.ics">
                            <Download className="h-3.5 w-3.5" /> Export .ics
                          </a>
                        </Button>
                        <Button size="sm" variant="ghost" asChild>
                          <Link href="/calendar">
                            <CalendarPlus className="h-3.5 w-3.5" /> Open calendar
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {item.provider === 'gmail' || item.provider === 'outlook' ? (
                    <div className="space-y-2">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Import interview invites with the email parser below — no mailbox access required.
                        {!item.configured ? ' Automatic mailbox sync is not configured on this server.' : ''}
                      </p>
                      <Button size="sm" variant="outline" asChild>
                        <a href="#email-import">
                          <Mail className="h-3.5 w-3.5" /> Open email parser
                        </a>
                      </Button>
                    </div>
                  ) : null}

                  {item.lastError ? (
                    <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300">
                      <p>{item.lastError}</p>
                      {item.provider === 'github' && (item.status === 'AUTH_EXPIRED' || item.status === 'REAUTH_REQUIRED') ? (
                        <p className="mt-1">Reconnect GitHub to restore synchronization.</p>
                      ) : null}
                    </div>
                  ) : null}

                  {item.status !== 'DISCONNECTED' && item.status !== 'NOT_CONFIGURED' ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-rose-600"
                      onClick={() => setDisconnectTarget(item)}
                      disabled={disconnectPending}
                    >
                      {disconnectPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Unplug className="h-3.5 w-3.5" />
                      )}
                      {disconnectPending ? 'Disconnecting' : 'Disconnect'}
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            );
              })}
            </div>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
                <Search className="h-5 w-5 text-slate-400" />
                <p className="font-medium text-slate-900 dark:text-slate-100">No matching integrations</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Try another search or category.</p>
                <Button size="sm" variant="outline" onClick={() => { setSearchTerm(''); setCategoryFilter('all'); }}>
                  Clear filters
                </Button>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
            <Plug className="h-6 w-6 text-slate-400" />
            <p className="font-medium text-slate-900 dark:text-slate-100">No integrations available</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              The integration registry returned no providers. Try refreshing the page.
            </p>
            <Button size="sm" variant="outline" onClick={() => intQuery.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Email Intelligence / Safe Manual Import */}
      <Card id="email-import" className="scroll-mt-24">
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
            <Button type="submit" size="sm" disabled={parsingEmail}>
              {parsingEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {parsingEmail ? 'Analyzing…' : 'Extract & Preview Proposal'}
            </Button>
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
                  {savingEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {savingEmail ? 'Saving…' : 'Confirm & Create Application'}
                </Button>
              </form>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(disconnectTarget)} onOpenChange={(open) => { if (!open) setDisconnectTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disconnect {disconnectTarget?.name || 'integration'}?</DialogTitle>
            <DialogDescription>
              This removes the saved connection and clears encrypted credentials from PlacePilot. You can reconnect later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisconnectTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => disconnect(disconnectTarget.provider)}
              disabled={!disconnectTarget || isBusy(`${disconnectTarget.provider}:disconnect`)}
            >
              {disconnectTarget && isBusy(`${disconnectTarget.provider}:disconnect`) ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : <Unplug className="h-4 w-4" />}
              Disconnect
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

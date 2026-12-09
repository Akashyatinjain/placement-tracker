'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BookOpen, Briefcase, ExternalLink, GitBranch, GitFork, RefreshCw, Sparkles, Star } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';

export default function DeveloperProfilesPage() {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [readmeDialog, setReadmeDialog] = useState({ open: false, repo: '', content: '' });

  // LinkedIn profile assistant state
  const [liForm, setLiForm] = useState({ recipientName: 'Hiring Manager', company: 'Atlassian', role: 'Software Engineer', purpose: 'LINKEDIN_HEADLINE', userContext: '' });
  const [liOutput, setLiOutput] = useState('');

  const intQuery = useQuery({
    queryKey: ['integrations'],
    queryFn: async () => {
      const res = await fetch('/api/v1/integrations');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data || [];
    },
  });

  const github = (intQuery.data || []).find((i) => i.provider === 'github');
  const linkedin = (intQuery.data || []).find((i) => i.provider === 'linkedin');
  const ghSnapshot = github?.cachedSnapshot;

  async function syncGitHub(e) {
    e.preventDefault();
    const target = username.trim() || github?.externalUsername;
    if (!target) return toast.error('Enter your GitHub username');
    setSyncing(true);
    try {
      const res = await fetch('/api/v1/integrations/github/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: target }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json?.error?.message || 'GitHub sync failed');
        return;
      }
      toast.success('Synced public GitHub repositories');
      queryClient.invalidateQueries({ queryKey: ['integrations'] });
    } finally {
      setSyncing(false);
    }
  }

  async function openReadme(fullName) {
    setReadmeDialog({ open: true, repo: fullName, content: 'Loading README from GitHub...' });
    const res = await fetch('/api/v1/integrations/github/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ readmeRepo: fullName }),
    });
    const json = await res.json();
    setReadmeDialog({
      open: true,
      repo: fullName,
      content: json?.data?.content || 'Unable to load README.',
    });
  }

  async function generateLinkedInSuggestion(purpose) {
    const res = await fetch('/api/v1/networking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'GENERATE_OUTREACH',
        recipientName: liForm.recipientName || 'Hiring Team',
        company: liForm.company || 'Target Company',
        role: liForm.role || 'Software Engineer',
        purpose,
        userContext: liForm.userContext,
      }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setLiOutput(json.data.draft);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Developer Profiles (GitHub & LinkedIn)"
        description="Showcase public GitHub repositories, analyze language distribution, inspect READMEs, and optimize your LinkedIn copy."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Developer Profiles' }]}
      />

      <Card>
        <CardHeader>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="flex items-center gap-2"><GitBranch className="h-4 w-4 text-indigo-600" /> GitHub Public Portfolio</CardTitle>
              <CardDescription>Uses official GitHub REST API. Private repository access remains disabled by default.</CardDescription>
            </div>
            <form onSubmit={syncGitHub} className="flex items-center gap-2">
              <Input
                placeholder={github?.externalUsername || 'GitHub handle (e.g. octocat)'}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-56"
              />
              <Button type="submit" size="sm" disabled={syncing}>
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} /> Sync Public
              </Button>
            </form>
          </div>
        </CardHeader>
        <CardContent>
          {!ghSnapshot ? (
            <EmptyState
              icon={GitBranch}
              title="No GitHub data synced yet"
              description="Enter any public GitHub username above to analyze repositories, stars, and language breakdown."
            />
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Handle</p>
                  <p className="mt-1 font-semibold">@{ghSnapshot.username}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Public Repos</p>
                  <p className="mt-1 font-mono text-xl font-bold">{ghSnapshot.publicRepos}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Total Stars</p>
                  <p className="mt-1 font-mono text-xl font-bold">{ghSnapshot.totalStars}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="text-xs text-slate-500">Followers</p>
                  <p className="mt-1 font-mono text-xl font-bold">{ghSnapshot.followers}</p>
                </div>
              </div>

              {ghSnapshot.languageDistribution?.length > 0 ? (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ghSnapshot.languageDistribution.slice(0, 8)}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="language" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Repositories" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : null}

              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {(ghSnapshot.repositories || []).slice(0, 9).map((repo) => (
                  <div key={repo.id} className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <a href={repo.htmlUrl} target="_blank" rel="noreferrer" className="font-semibold text-sm hover:text-indigo-600 flex items-center gap-1">
                          {repo.name} <ExternalLink className="h-3 w-3" />
                        </a>
                        <Badge variant="secondary">{repo.language}</Badge>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                        {repo.description || 'No description provided — consider adding impact metrics and architecture notes.'}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center gap-3 font-mono">
                        <span className="flex items-center gap-1"><Star className="h-3.5 w-3.5" /> {repo.stars}</span>
                        <span className="flex items-center gap-1"><GitFork className="h-3.5 w-3.5" /> {repo.forks}</span>
                      </span>
                      <Button variant="ghost" size="sm" onClick={() => openReadme(repo.fullName)}>
                        <BookOpen className="h-3.5 w-3.5" /> README
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Briefcase className="h-4 w-4 text-indigo-600" /> LinkedIn Identity & Profile Improvement Assistant</CardTitle>
          <CardDescription>
            {linkedin?.profileUrl
              ? `Linked profile: ${linkedin.profileUrl}`
              : 'Link your LinkedIn URL in Integrations or draft optimized profile copy from your own verified details.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Target Role</Label>
                <Input value={liForm.role} onChange={(e) => setLiForm({ ...liForm, role: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Target Company</Label>
                <Input value={liForm.company} onChange={(e) => setLiForm({ ...liForm, company: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Key Project / Achievement Context (Supplied by you)</Label>
              <Textarea rows={3} placeholder="e.g. Built a distributed webhook retry queue handling 10k events/min..." value={liForm.userContext} onChange={(e) => setLiForm({ ...liForm, userContext: e.target.value })} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => generateLinkedInSuggestion('LINKEDIN_HEADLINE')}><Sparkles className="h-3.5 w-3.5" /> Draft Headline</Button>
              <Button size="sm" variant="outline" onClick={() => generateLinkedInSuggestion('LINKEDIN_ABOUT')}>Draft About Section</Button>
              <Button size="sm" variant="outline" onClick={() => generateLinkedInSuggestion('REFERRAL_REQUEST')}>Draft Referral Request</Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Generated Copy (Review & Copy Manually)</Label>
            <Textarea rows={7} value={liOutput} onChange={(e) => setLiOutput(e.target.value)} placeholder="Select a generator button on the left..." />
          </div>
        </CardContent>
      </Card>

      <Dialog open={readmeDialog.open} onOpenChange={(o) => setReadmeDialog((p) => ({ ...p, open: o }))}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{readmeDialog.repo} — README</DialogTitle>
          </DialogHeader>
          <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs dark:border-slate-800 dark:bg-slate-950">
            {readmeDialog.content}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink, Globe, Shield } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { PageHeader } from '@/components/shared/page-header';
import { Skeleton } from '@/components/ui/skeleton';

function PortfolioForm({ initialProfile, onSaved }) {
  const [form, setForm] = useState({
    username: initialProfile?.username || '',
    isEnabled: Boolean(initialProfile?.isEnabled),
    headline: initialProfile?.headline || '',
    intro: initialProfile?.intro || '',
    showEducation: initialProfile?.showEducation ?? true,
    showSkills: initialProfile?.showSkills ?? true,
    showProjects: initialProfile?.showProjects ?? true,
    showGithub: initialProfile?.showGithub ?? true,
    showCodingStats: initialProfile?.showCodingStats ?? true,
    showLinkedin: initialProfile?.showLinkedin ?? true,
    showPublicResume: Boolean(initialProfile?.showPublicResume),
  });

  async function savePortfolio(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/portfolio', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json?.error?.message || 'Unable to update public portfolio');
      return;
    }
    toast.success('Public career portfolio preferences updated');
    onSaved();
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2"><Globe className="h-4 w-4 text-indigo-600" /> Visibility & Public Slug</CardTitle>
            <CardDescription className="mt-1 flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-emerald-600" />
              Opt-in privacy: toggling off immediately disables /profile/{form.username || 'username'}
            </CardDescription>
          </div>
          {form.isEnabled && form.username ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/profile/${form.username}`} target="_blank">
                View Public Page <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={savePortfolio} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold">Enable Public Career Profile</p>
              <p className="text-xs text-slate-500">Allow recruiters and peers with your link to view selected portfolio sections</p>
            </div>
            <Switch checked={form.isEnabled} onCheckedChange={(v) => setForm({ ...form, isEnabled: v })} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Public Username URL</Label>
              <Input placeholder="aarav-sharma" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Headline</Label>
              <Input placeholder="Final Year CSE • Backend & Next.js" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Professional Introduction</Label>
            <Textarea rows={3} value={form.intro} onChange={(e) => setForm({ ...form, intro: e.target.value })} />
          </div>

          <div className="grid gap-3 text-xs sm:grid-cols-3">
            {[
              ['showEducation', 'Show Education'],
              ['showSkills', 'Show Skills'],
              ['showProjects', 'Show Featured Projects'],
              ['showGithub', 'Show GitHub Summary'],
              ['showCodingStats', 'Show Coding Achievements'],
              ['showLinkedin', 'Show LinkedIn Link'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <span>{label}</span>
                <Switch checked={form[key]} onCheckedChange={(v) => setForm({ ...form, [key]: v })} />
              </label>
            ))}
          </div>

          <Button type="submit">Save Portfolio Preferences</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function PortfolioSettingsPage() {
  const queryClient = useQueryClient();

  const portQuery = useQuery({
    queryKey: ['portfolio-settings'],
    queryFn: async () => {
      const res = await fetch('/api/v1/portfolio');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Public Career Profile & Portfolio"
        description="Opt-in shareable portfolio page. Disabled by default; never exposes private applications, recruiter notes, or email addresses."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Portfolio' }]}
      />

      {portQuery.isLoading ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : (
        <PortfolioForm
          key={portQuery.data?.publicProfile?.updatedAt || 'new'}
          initialProfile={portQuery.data?.publicProfile}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ['portfolio-settings'] })}
        />
      )}
    </div>
  );
}

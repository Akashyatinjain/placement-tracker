'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookmarkPlus, CheckCircle2, Compass, ExternalLink, Plus, Search, ShieldCheck, XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCurrency, formatDateTime } from '@placepilot/backend/utils/format';

export default function OpportunitiesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [workMode, setWorkMode] = useState('ALL');
  const [importOpen, setImportOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    companyName: '',
    title: '',
    source: 'Official Career Page',
    sourceUrl: '',
    employmentType: 'FULL_TIME',
    category: 'OFF_CAMPUS',
    workMode: 'HYBRID',
    location: '',
    salaryMin: '',
    requiredSkillsText: '',
    description: '',
  });

  const oppsQuery = useQuery({
    queryKey: ['opportunities', search, category, workMode],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (search) p.set('search', search);
      if (category !== 'ALL') p.set('category', category);
      if (workMode !== 'ALL') p.set('workMode', workMode);
      const res = await fetch(`/api/v1/opportunities?${p.toString()}`);
      if (!res.ok) throw new Error('Failed to load opportunities');
      return (await res.json()).data || [];
    },
  });

  async function handleImport(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/opportunities/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: form.companyName,
          title: form.title,
          source: form.source,
          sourceUrl: form.sourceUrl || null,
          employmentType: form.employmentType,
          category: form.category,
          workMode: form.workMode,
          location: form.location || null,
          salaryMin: form.salaryMin ? Number(form.salaryMin) : null,
          requiredSkills: form.requiredSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
          description: form.description || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json?.error?.message || 'Unable to import opportunity');
        return;
      }
      if (json.data.duplicateDetected) {
        toast.info(json.data.message || 'Duplicate listing detected — opened existing record.');
      } else {
        toast.success('Opportunity imported and verified');
      }
      setImportOpen(false);
      queryClient.invalidateQueries({ queryKey: ['opportunities'] });
    } finally {
      setSubmitting(false);
    }
  }

  async function saveToTracker(opp) {
    const res = await fetch('/api/v1/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: opp.companyName,
        jobTitle: opp.title,
        jobDescription: opp.description,
        jobSource: opp.source,
        applicationUrl: opp.sourceUrl,
        employmentType: opp.employmentType,
        category: opp.category,
        location: opp.location,
        workMode: opp.workMode,
        salaryAmount: opp.salaryMax || opp.salaryMin || null,
        salaryCurrency: opp.salaryCurrency || 'INR',
        requiredSkills: opp.requiredSkills || [],
        deadline: opp.deadline,
        status: 'SAVED',
        opportunityId: opp.id,
      }),
    });
    if (res.ok) {
      toast.success(`Saved ${opp.companyName} — ${opp.title} to your Application Tracker`);
    } else {
      toast.error('Could not save application');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discover Opportunities"
        description="Curated & manually imported roles with SSRF-safe URL verification, duplicate detection, and explainable skill matching."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Opportunities' }]}
        actions={
          <Button size="sm" onClick={() => setImportOpen(true)}>
            <Plus className="h-4 w-4" /> Import Job URL
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search role, company, or stack..." className="pl-8" />
        </div>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Categories</SelectItem>
            <SelectItem value="ON_CAMPUS">On-Campus</SelectItem>
            <SelectItem value="OFF_CAMPUS">Off-Campus</SelectItem>
          </SelectContent>
        </Select>
        <Select value={workMode} onValueChange={setWorkMode}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Modes</SelectItem>
            <SelectItem value="REMOTE">Remote</SelectItem>
            <SelectItem value="HYBRID">Hybrid</SelectItem>
            <SelectItem value="ONSITE">Onsite</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {oppsQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-52 w-full rounded-xl" />
          <Skeleton className="h-52 w-full rounded-xl" />
        </div>
      ) : (oppsQuery.data || []).length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No opportunities match your filters"
          description="Save an external job link from LinkedIn, Indeed, Naukri, Internshala, Unstop, Wellfound, or an official career page."
          action={<Button size="sm" onClick={() => setImportOpen(true)}>Import Opportunity</Button>}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {(oppsQuery.data || []).map((opp) => (
            <Card key={opp.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle>{opp.title}</CardTitle>
                      <Badge variant="outline">{opp.category.replace('_', '-')}</Badge>
                    </div>
                    <CardDescription className="mt-1">
                      {opp.companyName} • {opp.location || opp.workMode} • Source: {opp.source}
                    </CardDescription>
                  </div>
                  <div className="text-right">
                    <Badge variant={opp.match?.skillMatchPercent >= 65 ? 'success' : 'default'} className="font-mono">
                      {opp.match?.skillMatchPercent ?? 0}% Skill Match
                    </Badge>
                    {opp.salaryMin ? (
                      <p className="mt-1 font-mono text-xs text-slate-500">
                        {formatCurrency(opp.salaryMin, opp.salaryCurrency)}+
                      </p>
                    ) : null}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {opp.description ? (
                  <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{opp.description}</p>
                ) : null}

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex flex-wrap gap-1.5">
                    {(opp.match?.matchingSkills || []).map((s) => (
                      <span key={s} className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> {s}
                      </span>
                    ))}
                    {(opp.match?.missingSkills || []).map((s) => (
                      <span key={s} className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <XCircle className="h-3 w-3" /> Missing: {s}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500">{opp.match?.reasons?.[0]} {opp.match?.disclaimer}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className="flex items-center gap-1 text-slate-500">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        {opp.createdByUserId ? 'Personal import' : opp.lastVerifiedAt ? `Verified ${formatDateTime(opp.lastVerifiedAt)}` : 'Shared listing'}
                  </span>
                  <div className="flex items-center gap-2">
                    {opp.sourceUrl ? (
                      <Button variant="outline" size="sm" asChild>
                        <a href={opp.sourceUrl} target="_blank" rel="noreferrer">
                          Original Link <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    ) : null}
                    <Button size="sm" onClick={() => saveToTracker(opp)}>
                      <BookmarkPlus className="h-3.5 w-3.5" /> Save to Tracker
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Import Job or Internship Opportunity</DialogTitle>
            <DialogDescription>
              URLs are validated against SSRF/internal hosts and checked for duplicates. Never scrapes restricted sites.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleImport} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="imp-co">Company *</Label>
              <Input id="imp-co" required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="imp-role">Role *</Label>
              <Input id="imp-role" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="imp-src">Platform / Source</Label>
              <Select value={form.source} onValueChange={(v) => setForm({ ...form, source: v })}>
                <SelectTrigger id="imp-src"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['Official Career Page', 'LinkedIn Job Link', 'Indeed', 'Naukri', 'Internshala', 'Unstop', 'Wellfound', 'Government Portal', 'Manual'].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="imp-url">Official Job URL</Label>
              <Input id="imp-url" type="url" placeholder="https://careers.company.com/..." value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="imp-loc">Location</Label>
              <Input id="imp-loc" placeholder="Bengaluru / Remote" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="imp-sal">Minimum Salary (INR)</Label>
              <Input id="imp-sal" type="number" value={form.salaryMin} onChange={(e) => setForm({ ...form, salaryMin: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="imp-skills">Required Skills (comma-separated)</Label>
              <Input id="imp-skills" placeholder="JavaScript, React, Node.js, PostgreSQL" value={form.requiredSkillsText} onChange={(e) => setForm({ ...form, requiredSkillsText: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="imp-desc">Job Description</Label>
              <Textarea id="imp-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? 'Verifying...' : 'Import Listing'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

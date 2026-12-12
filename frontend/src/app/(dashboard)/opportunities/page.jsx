'use client';

import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { BookmarkPlus, CheckCircle2, Compass, ExternalLink, Plus, Search, ShieldCheck, Trash2, XCircle } from 'lucide-react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LiveJobBoards } from '@/features/opportunities/live-job-boards';
import { JobListStatus } from '@/features/jobs/job-list-status';
import { requestJobData, savedJobsQuery, useDebouncedJobSearch } from '@/features/jobs/job-queries';
import { setOpportunitiesTab } from '@/stores/workspace-store';
import { formatCurrency, formatDateTime } from '@placepilot/backend/utils/format';

const emptyOpportunity = {
  companyName: '',
  title: '',
  source: 'Official Career Page',
  sourceUrl: '',
  employmentType: '',
  category: 'OFF_CAMPUS',
  workMode: '',
  location: '',
  salaryMin: '',
  requiredSkillsText: '',
  description: '',
};

export default function OpportunitiesPage() {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const tab = useSelector((state) => state.workspace.opportunitiesTab);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [workMode, setWorkMode] = useState('ALL');
  const [page, setPage] = useState(1);
  const [importOpen, setImportOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(emptyOpportunity);

  const oppsQuery = useQuery({
    ...savedJobsQuery({ search: useDebouncedJobSearch(search), category, workMode, page }),
    enabled: tab === 'saved',
  });

  const addToTracker = useMutation({
    mutationFn: (opportunity) => requestJobData('/api/v1/applications', {
      method: 'POST',
      body: {
        companyName: opportunity.companyName,
        jobTitle: opportunity.title,
        jobDescription: opportunity.description,
        jobSource: opportunity.source,
        applicationUrl: opportunity.sourceUrl,
        employmentType: opportunity.employmentType,
        category: opportunity.category,
        location: opportunity.location,
        workMode: opportunity.workMode,
        salaryAmount: opportunity.salaryMax ?? opportunity.salaryMin,
        salaryCurrency: opportunity.salaryCurrency,
        requiredSkills: opportunity.requiredSkills,
        deadline: opportunity.deadline,
        status: 'SAVED',
        opportunityId: opportunity.id,
      },
    }),
    onSuccess: async (_, opportunity) => {
      toast.success(`Saved ${opportunity.companyName} · ${opportunity.title} to your Application Tracker`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['applications'] }),
        invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts'),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });

  const removeSaved = useMutation({
    mutationFn: (id) => requestJobData(`/api/v1/opportunities/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast.success('Removed from saved opportunities');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['opportunities'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-opps'] }),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });

  function openImport(job = null) {
    setForm(job ? {
      ...emptyOpportunity,
      companyName: job.companyName,
      title: job.title,
      sourceUrl: job.url,
      location: job.location,
      employmentType: job.isInternship ? 'INTERNSHIP' : '',
    } : emptyOpportunity);
    setImportOpen(true);
  }

  async function handleImport(e) {
    e.preventDefault();
    if (!form.employmentType || !form.workMode) {
      toast.error('Choose the employment type and work mode from the listing.');
      return;
    }
    setSubmitting(true);
    try {
      const imported = await requestJobData('/api/v1/opportunities/import', {
        method: 'POST',
        body: {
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
        },
      });
      if (imported.duplicateDetected) toast.info(imported.message || 'Already in your opportunities.');
      else toast.success('Opportunity saved');
      setImportOpen(false);
      setSearch('');
      setCategory('ALL');
      setWorkMode('ALL');
      setPage(1);
      dispatch(setOpportunitiesTab('saved'));
      queryClient.invalidateQueries({ queryKey: ['opportunities'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-opps'] });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discover Opportunities"
        description="Find current openings from employer job boards and save roles to your placement workspace."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Opportunities' }]}
        actions={
          <Button size="sm" onClick={() => openImport()}>
            <Plus className="h-4 w-4" /> Import Job URL
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(value) => dispatch(setOpportunitiesTab(value))}>
        <TabsList>
          <TabsTrigger value="live">Live openings</TabsTrigger>
          <TabsTrigger value="saved">Saved opportunities</TabsTrigger>
        </TabsList>
        <TabsContent value="live">
          <LiveJobBoards onImport={openImport} />
        </TabsContent>
        <TabsContent value="saved" className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search role, company, or stack..." className="pl-8" />
        </div>
        <Select value={category} onValueChange={(value) => { setCategory(value); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Categories</SelectItem>
            <SelectItem value="ON_CAMPUS">On-Campus</SelectItem>
            <SelectItem value="OFF_CAMPUS">Off-Campus</SelectItem>
          </SelectContent>
        </Select>
        <Select value={workMode} onValueChange={(value) => { setWorkMode(value); setPage(1); }}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Modes</SelectItem>
            <SelectItem value="REMOTE">Remote</SelectItem>
            <SelectItem value="HYBRID">Hybrid</SelectItem>
            <SelectItem value="ONSITE">Onsite</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {oppsQuery.isPending || (oppsQuery.isError && !oppsQuery.data) ? (
        <JobListStatus query={oppsQuery} label="saved opportunities" />
      ) : (oppsQuery.data?.data || []).length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No opportunities match your filters"
          description="Save an external job link from LinkedIn, Indeed, Naukri, Internshala, Unstop, Wellfound, or an official career page."
          action={<Button size="sm" onClick={() => openImport()}>Import Opportunity</Button>}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {(oppsQuery.data?.data || []).map((opp) => (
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
                    <Button size="sm" disabled={addToTracker.isPending} onClick={() => addToTracker.mutate(opp)}>
                      <BookmarkPlus className="h-3.5 w-3.5" /> Save to Tracker
                    </Button>
                      {opp.createdByUserId ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove saved opportunity ${opp.title}`}
                          disabled={removeSaved.isPending || addToTracker.isPending}
                          onClick={() => removeSaved.mutate(opp.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : null}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
          {(page > 1 || oppsQuery.data?.meta?.hasMore) && (
            <div className="flex items-center justify-end gap-3">
              <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
              <span className="text-xs text-slate-500">Page {page}</span>
              <Button size="sm" variant="outline" disabled={!oppsQuery.data?.meta?.hasMore} onClick={() => setPage((value) => value + 1)}>Next</Button>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Import Job or Internship Opportunity</DialogTitle>
            <DialogDescription>
              Confirm the details from the employer listing before saving.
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
              <Label htmlFor="imp-job-type">Employment type</Label>
              <Select value={form.employmentType} onValueChange={(employmentType) => setForm({ ...form, employmentType })}>
                <SelectTrigger id="imp-job-type"><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="FULL_TIME">Full-time</SelectItem>
                  <SelectItem value="INTERNSHIP">Internship</SelectItem>
                  <SelectItem value="CONTRACT">Contract</SelectItem>
                  <SelectItem value="PART_TIME">Part-time</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="imp-work-mode">Work mode</Label>
              <Select value={form.workMode} onValueChange={(workMode) => setForm({ ...form, workMode })}>
                <SelectTrigger id="imp-work-mode"><SelectValue placeholder="Select mode" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ONSITE">Onsite</SelectItem>
                  <SelectItem value="HYBRID">Hybrid</SelectItem>
                  <SelectItem value="REMOTE">Remote</SelectItem>
                </SelectContent>
              </Select>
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

'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookmarkPlus, Compass, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/shared/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { liveJobsQuery } from '@/features/jobs/job-queries';
import { formatDateTime } from '@placepilot/backend/utils/format';

const initialFilters = { search: '', location: '', earlyCareer: false };

export function LiveJobBoards({ onImport }) {
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const query = useQuery({
    ...liveJobsQuery(filters),
    refetchOnWindowFocus: true,
    refetchInterval: ({ state }) => state.data?.pendingSources?.length ? 1500 : 120000,
  });
  const data = query.data;

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters({ ...draft, search: draft.search.trim(), location: draft.location.trim() });
        }}
      >
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor="live-role">Role or company</Label>
          <Input id="live-role" value={draft.search} maxLength={120} onChange={(event) => setDraft({ ...draft, search: event.target.value })} />
        </div>
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor="live-location">Location</Label>
          <Input id="live-location" placeholder="e.g. Bengaluru" value={draft.location} maxLength={120} onChange={(event) => setDraft({ ...draft, location: event.target.value })} />
        </div>
        <label className="flex h-9 items-center gap-2 text-sm">
          <Checkbox checked={draft.earlyCareer} onCheckedChange={(value) => setDraft({ ...draft, earlyCareer: value === true })} />
          Internships and early career
        </label>
        <Button type="submit" size="sm"><Search className="h-4 w-4" /> Search</Button>
      </form>

      {query.isLoading ? <Skeleton className="h-48 w-full rounded-xl" /> : null}
      {query.isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 p-4 text-sm text-rose-700 dark:border-rose-900 dark:text-rose-300">
          <p>{query.error.message}</p>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>Retry</Button>
        </div>
      ) : null}
      {data ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 dark:text-slate-400">
            <p>{data.jobs.length} of {data.total} openings · Boards checked {formatDateTime(data.checkedAt)}</p>
            <Button variant="ghost" size="sm" disabled={query.isFetching} onClick={() => query.refetch()}>
              <RefreshCw className={query.isFetching ? 'animate-spin' : ''} /> Refresh
            </Button>
          </div>
          {data.unavailableSources.length ? (
            <p role="status" className="text-sm text-amber-700 dark:text-amber-300">
              Temporarily unavailable: {data.unavailableSources.join(', ')}.
            </p>
          ) : null}
          {data.pendingSources?.length ? (
            <p role="status" className="text-sm text-slate-600 dark:text-slate-400">
              Checking more openings from {data.pendingSources.join(', ')}.
            </p>
          ) : null}
          {data.staleSources?.length ? (
            <p role="status" className="text-sm text-amber-700 dark:text-amber-300">
              Showing recently saved listings from {data.staleSources.join(', ')} while their feeds recover.
            </p>
          ) : null}
          {data.jobs.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {data.jobs.map((job) => (
                <Card key={job.id} className="flex flex-col justify-between">
                  <CardHeader>
                    <CardTitle>{job.title}</CardTitle>
                    <CardDescription>
                      {job.companyName}{job.location ? ` · ${job.location}` : ''}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap justify-end gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <a href={job.url} target="_blank" rel="noreferrer">Employer listing <ExternalLink /></a>
                    </Button>
                    <Button size="sm" onClick={() => onImport(job)}><BookmarkPlus /> Save opportunity</Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : !data.pendingSources?.length ? (
            <EmptyState icon={Compass} title="No live openings match" description="Try a broader location, role, or company." />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

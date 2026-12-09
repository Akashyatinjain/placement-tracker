'use client';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export function JobListStatus({ query, label }) {
  if (query.isPending) {
    return (
      <div role="status">
        <span className="sr-only">Loading {label}</span>
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    );
  }
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 p-4 text-sm text-rose-700 dark:border-rose-900 dark:text-rose-300">
      <p>Could not load {label}. {query.error?.message}</p>
      <Button size="sm" variant="outline" disabled={query.isFetching} onClick={() => query.refetch()}>Retry</Button>
    </div>
  );
}

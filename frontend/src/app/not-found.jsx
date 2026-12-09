import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 py-16 text-center dark:bg-slate-950">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-400">
        <Compass className="h-6 w-6" />
      </div>
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
        404 — Route Not Found
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-slate-50">
        This page could not be found
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
        Check the URL or jump back to your PlacePilot AI workspace.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Button asChild>
          <Link href="/dashboard">Open Dashboard</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Home</Link>
        </Button>
      </div>
    </div>
  );
}

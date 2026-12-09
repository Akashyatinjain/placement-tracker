import { Skeleton } from '@/components/ui/skeleton';

export default function WorkspaceLoading() {
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Loading workspace page</span>
      <Skeleton className="h-9 w-52" />
      <Skeleton className="h-5 w-3/4 max-w-lg" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}

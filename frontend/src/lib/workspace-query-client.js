import { hashKey, QueryClient } from '@tanstack/react-query';

export function createWorkspaceQueryClient(userId) {
  return new QueryClient({
    defaultOptions: {
      queries: {
        queryKeyHashFn: (queryKey) => hashKey([userId, ...queryKey]),
        staleTime: 60_000,
        gcTime: typeof window === 'undefined' ? Infinity : 15 * 60_000,
        refetchOnWindowFocus: false,
        retry: typeof window === 'undefined' ? false : (attempt, error) =>
          attempt < 1 && (!error?.status || error.status >= 500),
      },
    },
  });
}

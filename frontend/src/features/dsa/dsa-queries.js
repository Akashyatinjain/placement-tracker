import { fetchApiData } from '@/lib/api-query';

export const dsaOverviewQuery = {
  queryKey: ['dsa'],
  queryFn: ({ signal }) => fetchApiData('/api/v1/dsa', { signal, timeoutMs: 30_000 }),
};

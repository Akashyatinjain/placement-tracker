import { fetchApiData } from '@/lib/api-query';

export function applicationQuery({ search = '', status = 'ALL', category = 'ALL', archived = false, page = 1 } = {}) {
  const params = new URLSearchParams({ view: 'workspace' });
  if (search) params.set('search', search);
  if (status !== 'ALL') params.set('status', status);
  if (category !== 'ALL') params.set('category', category);
  if (archived) params.set('archived', 'true');
  if (page !== 1) params.set('page', String(page));
  return {
    queryKey: ['applications', search, status, category, archived, page],
    queryFn: ({ signal }) => fetchApiData(`/api/v1/applications?${params}`, { signal, includeMeta: true }),
  };
}

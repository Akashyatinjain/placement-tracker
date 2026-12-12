'use client';

import { useEffect, useState } from 'react';
import { fetchApiData } from '@/lib/api-query';
import { applicationQuery } from '@/features/applications/application-query';

export async function requestJobData(path, { method = 'GET', body, signal, includeMeta = false } = {}) {
  const response = await fetch(path, {
    method,
    signal,
    ...(body !== undefined ? {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.error?.details?.[0]?.message || result?.error?.message || 'The request failed. Please try again.');
  }
  return includeMeta ? result : result.data;
}

function jobQuery(queryKey, path, includeMeta = false) {
  return { queryKey, queryFn: ({ signal }) => fetchApiData(path, { signal, includeMeta }) };
}

export function liveJobsQuery({ search = '', location = '', earlyCareer = false } = {}) {
  const params = new URLSearchParams({ search, location, earlyCareer: String(earlyCareer) });
  return {
    ...jobQuery(['live-jobs', search, location, earlyCareer], `/api/v1/opportunities/live?${params}`),
    staleTime: 120_000,
  };
}

export function savedJobsQuery({ search = '', category = 'ALL', workMode = 'ALL', page = 1 } = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  if (search) params.set('search', search);
  if (category !== 'ALL') params.set('category', category);
  if (workMode !== 'ALL') params.set('workMode', workMode);
  return jobQuery(['opportunities', search, category, workMode, page], `/api/v1/opportunities?${params}`, true);
}

export function placementQuery() {
  return jobQuery(['campus-placements'], '/api/v1/placements');
}

export function interviewQuery(section = 'tracker', category = 'ALL') {
  const params = new URLSearchParams({ section });
  if (section === 'questions' && category !== 'ALL') params.set('category', category);
  return jobQuery(['interviews', section, category], `/api/v1/interviews?${params}`);
}

export function offerQuery() {
  return jobQuery(['offers'], '/api/v1/offers');
}

export function jobQueryForRoute(path, workspace) {
  switch (path) {
    case '/applications': return applicationQuery();
    case '/opportunities': return workspace.opportunitiesTab === 'saved' ? savedJobsQuery() : null;
    case '/placements': return placementQuery();
    case '/interviews': return workspace.interviewTab === 'bank'
      ? interviewQuery('questions', workspace.interviewCategory)
      : interviewQuery();
    case '/offers': return offerQuery();
    default: return null;
  }
}

export function useDebouncedJobSearch(search) {
  const [debounced, setDebounced] = useState(search.trim());
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  return debounced;
}

'use client';

import { useEffect, useState } from 'react';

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
  return { queryKey, queryFn: ({ signal }) => requestJobData(path, { signal, includeMeta }) };
}

export function applicationQuery({ search = '', status = 'ALL', category = 'ALL', archived = false, page = 1 } = {}) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (status !== 'ALL') params.set('status', status);
  if (category !== 'ALL') params.set('category', category);
  if (archived) params.set('archived', 'true');
  if (page !== 1) params.set('page', String(page));
  return jobQuery(['applications', search, status, category, archived, page], `/api/v1/applications?${params}`, true);
}

export function liveJobsQuery({ search = '', location = '', earlyCareer = false } = {}) {
  const params = new URLSearchParams({ search, location, earlyCareer: String(earlyCareer) });
  return jobQuery(['live-jobs', search, location, earlyCareer], `/api/v1/opportunities/live?${params}`);
}

export function savedJobsQuery({ search = '', category = 'ALL', workMode = 'ALL' } = {}) {
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (category !== 'ALL') params.set('category', category);
  if (workMode !== 'ALL') params.set('workMode', workMode);
  return jobQuery(['opportunities', search, category, workMode], `/api/v1/opportunities?${params}`);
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
    case '/opportunities': return workspace.opportunitiesTab === 'saved' ? savedJobsQuery() : liveJobsQuery();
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

import { after } from 'next/server';
import { GET as getLiveJobs } from '@placepilot/backend/api/v1/opportunities/live/route';

export function GET(request) {
  return getLiveJobs(request, { keepAlive: (refresh) => after(() => refresh) });
}

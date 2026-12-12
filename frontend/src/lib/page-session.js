import { cache } from 'react';
import { getSessionContext, requirePageSession as checkPageSession } from '@placepilot/backend/lib/session';

const readPageSession = cache(() => getSessionContext());

export function requirePageSession(options) {
  return checkPageSession(options, readPageSession);
}

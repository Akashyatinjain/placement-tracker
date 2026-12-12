import { after } from 'next/server';
import { GET as getNotifications } from '@placepilot/backend/api/v1/notifications/route';

export { PATCH, DELETE } from '@placepilot/backend/api/v1/notifications/route';

export function GET(request) {
  return getNotifications(request, { keepAlive: after });
}

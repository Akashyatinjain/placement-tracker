import { requirePageSession } from '@placepilot/backend/lib/session';
import { ApplicationsWorkspace } from '@/features/applications/applications-workspace';

export const metadata = {
  title: 'Applications',
};

export default async function ApplicationsPage() {
  await requirePageSession();
  return <ApplicationsWorkspace />;
}

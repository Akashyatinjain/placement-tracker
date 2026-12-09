import { requirePageSession } from '@placepilot/backend/lib/session';
import { DashboardClient } from '@/features/dashboard/dashboard-client';

export const metadata = {
  title: 'Dashboard',
};

export default async function DashboardPage() {
  const ctx = await requirePageSession();
  return <DashboardClient user={ctx.user} />;
}

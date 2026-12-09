import { requirePageSession } from '@placepilot/backend/lib/session';
import { AppShell } from '@/components/layout/app-shell';

export default async function DashboardGroupLayout({ children }) {
  const ctx = await requirePageSession();
  return <AppShell user={ctx.user}>{children}</AppShell>;
}

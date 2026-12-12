import { requirePageSession } from '@/lib/page-session';
import { AppShell } from '@/components/layout/app-shell';

export default async function DashboardGroupLayout({ children }) {
  const ctx = await requirePageSession();
  return <AppShell user={ctx.user}>{children}</AppShell>;
}

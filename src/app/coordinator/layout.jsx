import { requirePageSession } from '@/lib/session';
import { AppShell } from '@/components/layout/app-shell';
import { USER_ROLES } from '@/constants';

export default async function CoordinatorLayout({ children }) {
  const ctx = await requirePageSession({ allowedRoles: [USER_ROLES.COORDINATOR, USER_ROLES.ADMIN] });
  return <AppShell user={ctx.user}>{children}</AppShell>;
}

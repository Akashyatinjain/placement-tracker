import { requirePageSession } from '@placepilot/backend/lib/session';
import { AppShell } from '@/components/layout/app-shell';
import { USER_ROLES } from '@placepilot/backend/constants';

export default async function CoordinatorLayout({ children }) {
  const ctx = await requirePageSession({ allowedRoles: [USER_ROLES.COORDINATOR, USER_ROLES.ADMIN] });
  return <AppShell user={ctx.user}>{children}</AppShell>;
}

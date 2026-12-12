'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { toast } from 'sonner';
import {
  Award,
  BarChart3,
  Bell,
  BriefcaseBusiness,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  FileText,
  GitBranch,
  Globe,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Plug,
  Route,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { setCommandPaletteOpen, setMobileMenuOpen, toggleCommandPalette, toggleSidebar } from '@/stores/workspace-store';
import { WorkspaceProvider } from '@/components/layout/workspace-provider';
import { jobQueryForRoute } from '@/features/jobs/job-queries';
import { dashboardQuery, DEFAULT_WIDGET_VISIBILITY, summarySection } from '@/features/dashboard/dashboard-queries';
import { dsaOverviewQuery } from '@/features/dsa/dsa-queries';
import { fetchApiData } from '@/lib/api-query';
import { clearWorkspaceSession } from '@/lib/workspace-sign-out';
import { QueryProvider } from '@/components/shared/query-provider';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
const CommandPalette = dynamic(() => import('@/components/layout/command-palette').then((module) => module.CommandPalette), { ssr: false });

const NAV_GROUPS = [
  {
    title: 'Overview',
    items: [{ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Job Management',
    items: [
      { label: 'Applications', href: '/applications', icon: BriefcaseBusiness },
      { label: 'Discover Opportunities', href: '/opportunities', icon: Compass },
      { label: 'Campus Placements', href: '/placements', icon: GraduationCap },
      { label: 'Interviews', href: '/interviews', icon: MessageSquare },
      { label: 'Offers', href: '/offers', icon: Award },
    ],
  },
  {
    title: 'Career Preparation',
    items: [
      { label: 'Coding Dashboard', href: '/coding', icon: Code2 },
      { label: 'DSA Tracker', href: '/dsa', icon: ListChecks },
      { label: 'Resume Studio', href: '/resumes', icon: FileText },
      { label: 'Mock Interviews', href: '/interviews/mock', icon: Sparkles },
      { label: 'Career Roadmap', href: '/roadmap', icon: Route },
    ],
  },
  {
    title: 'Professional Network',
    items: [
      { label: 'Developer Profiles', href: '/integrations/developer', icon: GitBranch },
      { label: 'Recruiter CRM', href: '/networking', icon: Users },
      { label: 'Portfolio', href: '/portfolio', icon: Globe },
    ],
  },
  {
    title: 'Productivity',
    items: [
      { label: 'Calendar', href: '/calendar', icon: Calendar },
      { label: 'Tasks', href: '/tasks', icon: CheckSquare },
      { label: 'Analytics', href: '/analytics', icon: BarChart3 },
      { label: 'AI Assistant', href: '/assistant', icon: Sparkles },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Integrations', href: '/integrations', icon: Plug },
      { label: 'Notifications', href: '/notifications', icon: Bell },
      { label: 'Settings', href: '/settings', icon: Settings },
      { label: 'Security', href: '/settings/security', icon: Shield },
      { label: 'Help Center', href: '/help', icon: HelpCircle },
    ],
  },
];

function SidebarNavList({ roleGroups, pathname, dashboardWidgets, compact = false, onNavigate }) {
  const queryClient = useQueryClient();
  const store = useStore();
  const router = useRouter();
  const prefetchTimer = useRef(null);
  useEffect(() => () => clearTimeout(prefetchTimer.current), []);

  function prefetchOnIntent(path) {
    clearTimeout(prefetchTimer.current);
    if (path === pathname) return;
    prefetchTimer.current = setTimeout(() => {
      router.prefetch(path);
      if (path === '/dashboard') {
        const widgets = queryClient.getQueryData(['dashboard-widgets']) ?? { ...DEFAULT_WIDGET_VISIBILITY, ...dashboardWidgets };
        void queryClient.prefetchQuery(dashboardQuery(summarySection(widgets)));
        if (widgets.pipelineAndInterviews) void queryClient.prefetchQuery(dashboardQuery('pipeline'));
      } else if (path === '/dsa') {
        void queryClient.prefetchQuery(dsaOverviewQuery);
      } else {
        const query = jobQueryForRoute(path, store.getState().workspace);
        if (query) void queryClient.prefetchQuery(query);
      }
    }, 150);
  }

  return (
    <nav aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {roleGroups.map((group) => (
        <div key={group.title} className="space-y-1">
          {!compact ? (
            <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {group.title}
            </p>
          ) : null}
          {group.items.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/dashboard' &&
                pathname.startsWith(`${item.href}/`) &&
                item.href !== '/interviews');
            const exactInterviewActive = item.href === '/interviews' && pathname === '/interviews';
            const isSelected = active || exactInterviewActive;
            const prefetch = !isSelected && (item.href === '/dashboard' ||
              (item.href === '/dsa' && Boolean(queryClient.getQueryData(dsaOverviewQuery.queryKey))));

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={prefetch}
                onMouseEnter={() => prefetchOnIntent(item.href)}
                onFocus={() => prefetchOnIntent(item.href)}
                onMouseLeave={() => clearTimeout(prefetchTimer.current)}
                onBlur={() => clearTimeout(prefetchTimer.current)}
                onClick={() => {
                  clearTimeout(prefetchTimer.current);
                  onNavigate?.();
                }}
                title={compact ? item.label : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                  isSelected
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100',
                  compact && 'justify-center px-2'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!compact ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ user, children }) {
  return (
    <QueryProvider key={user.id} userId={user.id}>
      <WorkspaceProvider>
        <WorkspaceShell user={user}>{children}</WorkspaceShell>
      </WorkspaceProvider>
    </QueryProvider>
  );
}

function WorkspaceShell({ user, children }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  const dispatch = useDispatch();
  const collapsed = useSelector((state) => state.workspace.sidebarCollapsed);
  const mobileOpen = useSelector((state) => state.workspace.mobileMenuOpen);
  const paletteOpen = useSelector((state) => state.workspace.commandPaletteOpen);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        dispatch(toggleCommandPalette());
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);

  const isNotificationCenter = pathname === '/notifications';
  const notifQuery = useQuery({
    queryKey: isNotificationCenter ? ['notifications'] : ['notifications', 'menu'],
    queryFn: ({ signal }) => fetchApiData(
      isNotificationCenter ? '/api/v1/notifications' : '/api/v1/notifications?view=menu',
      { signal, priority: 'low' }
    ),
    staleTime: 60_000,
    refetchInterval: isNotificationCenter ? false : 60_000,
    refetchOnWindowFocus: true,
  });

  const unreadCount = notifQuery.data?.unreadCount || 0;
  const recentNotifs = (notifQuery.data?.items || []).slice(0, 5);

  const roleGroups = [...NAV_GROUPS];
  if (user.role === 'COORDINATOR' || user.role === 'ADMIN') {
    roleGroups.push({
      title: 'Administration',
      items: [
        { label: 'Coordinator Portal', href: '/coordinator', icon: GraduationCap },
        ...(user.role === 'ADMIN' ? [{ label: 'Admin Console', href: '/admin', icon: ShieldAlert }] : []),
      ],
    });
  }

  async function markAllNotificationsRead() {
    try {
      const res = await fetch('/api/v1/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'MARK_ALL_READ' }),
      });
      if (!res.ok) throw new Error();
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch {
      toast.error('Could not mark notifications as read');
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const { authClient } = await import('@/lib/auth-client');
      const result = await authClient.signOut();
      if (result.error) throw new Error();
      clearWorkspaceSession(queryClient, '/sign-in');
    } catch {
      setSigningOut(false);
      toast.error('Could not sign out. Please try again.');
    }
  }

  const initials = (user?.name || user?.email || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      {paletteOpen && <CommandPalette />}

      <aside
        className={cn(
          'hidden border-r border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-slate-900 lg:flex lg:flex-col',
          collapsed ? 'w-[68px]' : 'w-64'
        )}
      >
        <div className="flex h-15 items-center justify-between border-b border-slate-200 px-3.5 dark:border-slate-800">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              P
            </div>
            {!collapsed ? (
              <span className="truncate font-display text-base font-bold tracking-tight">
                PlacePilot AI
              </span>
            ) : null}
          </Link>
          <Button
            variant="ghost"
            size="icon-sm"
              onClick={() => dispatch(toggleSidebar())}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>

        <SidebarNavList roleGroups={roleGroups} pathname={pathname} dashboardWidgets={user.preferences?.dashboardWidgets} compact={collapsed} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => dispatch(setMobileMenuOpen(false))} />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex h-15 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
              <span className="font-display text-base font-bold">PlacePilot AI</span>
              <Button variant="ghost" size="icon-sm" onClick={() => dispatch(setMobileMenuOpen(false))} aria-label="Close navigation">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <SidebarNavList
              roleGroups={roleGroups}
              pathname={pathname}
              dashboardWidgets={user.preferences?.dashboardWidgets}
              compact={false}
              onNavigate={() => dispatch(setMobileMenuOpen(false))}
            />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => dispatch(setMobileMenuOpen(true))}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <button
              type="button"
              onClick={() => dispatch(setCommandPaletteOpen(true))}
              className="flex h-9 w-48 items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 sm:w-64"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                <span>Search or jump...</span>
              </span>
              <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-900 sm:inline">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Change theme">
                  {theme === 'dark' ? <Moon className="h-4 w-4" /> : theme === 'light' ? <Sun className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Theme</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setTheme('light')}><Sun className="h-4 w-4" /> Light</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('dark')}><Moon className="h-4 w-4" /> Dark</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('system')}><Monitor className="h-4 w-4" /> System</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon-sm" className="relative" aria-label="Notifications">
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 ? (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  ) : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                  <span className="text-xs font-semibold">Notifications</span>
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Mark all read
                    </button>
                  ) : null}
                </div>
                <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {notifQuery.isError ? (
                    <p role="status" className="p-4 text-center text-xs text-rose-600">Could not load notifications.</p>
                  ) : recentNotifs.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">All caught up! No notifications yet.</p>
                  ) : (
                    recentNotifs.map((n) => (
                      <Link
                        key={n.id}
                        prefetch={false}
                        href={n.linkUrl || '/notifications'}
                        className={cn(
                          'block px-4 py-2.5 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60',
                          !n.isRead && 'bg-indigo-50/40 dark:bg-indigo-950/20'
                        )}
                      >
                        <p className="font-medium text-slate-900 dark:text-slate-100">{n.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-slate-500 dark:text-slate-400">{n.body}</p>
                      </Link>
                    ))
                  )}
                </div>
                <div className="border-t border-slate-200 p-2 text-center dark:border-slate-800">
                  <Link href="/notifications" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                    View full notification center
                  </Link>
                </div>
              </PopoverContent>
            </Popover>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="User menu"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={user.image || undefined} alt={user.name} />
                    <AvatarFallback>{initials}</AvatarFallback>
                  </Avatar>
                  <div className="hidden text-left sm:block">
                    <p className="max-w-[130px] truncate text-xs font-semibold leading-none">{user.name}</p>
                    <p className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-500">{user.role}</p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="truncate font-medium text-slate-900 dark:text-slate-100">{user.name}</div>
                  <div className="truncate text-xs font-normal text-slate-500">{user.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push('/onboarding')}>Profile & Onboarding</DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push('/settings')}>Settings</DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push('/settings/security')}>Security & 2FA</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={signingOut} onClick={handleSignOut} className="text-rose-600 dark:text-rose-400">
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

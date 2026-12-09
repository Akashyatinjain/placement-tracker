'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { Command } from 'cmdk';
import {
  BarChart3,
  BriefcaseBusiness,
  Calendar,
  CheckSquare,
  Code2,
  Compass,
  FileText,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Plug,
  Route,
  Search,
  Settings,
  Shield,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { setCommandPaletteOpen, toggleCommandPalette } from '@/stores/workspace-store';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

const QUICK_ROUTES = [
  { group: 'Navigation', label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { group: 'Navigation', label: 'Job Applications', href: '/applications', icon: BriefcaseBusiness },
  { group: 'Navigation', label: 'Discover Opportunities', href: '/opportunities', icon: Compass },
  { group: 'Navigation', label: 'Campus Placements', href: '/placements', icon: GraduationCap },
  { group: 'Navigation', label: 'Interviews & Question Bank', href: '/interviews', icon: MessageSquare },
  { group: 'Navigation', label: 'Mock Interviews', href: '/interviews/mock', icon: Sparkles },
  { group: 'Navigation', label: 'Offers & Comparison', href: '/offers', icon: Wallet },
  { group: 'Career Prep', label: 'Coding Dashboard', href: '/coding', icon: Code2 },
  { group: 'Career Prep', label: 'DSA Tracker', href: '/dsa', icon: ListChecks },
  { group: 'Career Prep', label: 'Resume Studio', href: '/resumes', icon: FileText },
  { group: 'Career Prep', label: 'Career Roadmap', href: '/roadmap', icon: Route },
  { group: 'Network & Tools', label: 'Recruiter CRM', href: '/networking', icon: Users },
  { group: 'Network & Tools', label: 'Calendar & Reminders', href: '/calendar', icon: Calendar },
  { group: 'Network & Tools', label: 'Tasks & Prep Checklist', href: '/tasks', icon: CheckSquare },
  { group: 'Network & Tools', label: 'Analytics & Reports', href: '/analytics', icon: BarChart3 },
  { group: 'Network & Tools', label: 'AI Career Assistant', href: '/assistant', icon: Sparkles },
  { group: 'Account', label: 'Integrations', href: '/integrations', icon: Plug },
  { group: 'Account', label: 'Settings', href: '/settings', icon: Settings },
  { group: 'Account', label: 'Security & 2FA', href: '/settings/security', icon: Shield },
  { group: 'Account', label: 'Help Center', href: '/help', icon: HelpCircle },
];

export function CommandPalette() {
  const router = useRouter();
  const dispatch = useDispatch();
  const open = useSelector((state) => state.workspace.commandPaletteOpen);

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        dispatch(toggleCommandPalette());
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);

  function navigate(href) {
    dispatch(setCommandPaletteOpen(false));
    router.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => dispatch(setCommandPaletteOpen(isOpen))}>
      <DialogContent className="max-w-lg overflow-hidden p-0 [&>button]:hidden">
        <DialogTitle className="sr-only">Jump to a workspace page</DialogTitle>
        <DialogDescription className="sr-only">Search pages and press Enter to open the selected page.</DialogDescription>
        <Command className="bg-white dark:bg-slate-900">
          <div className="flex items-center border-b border-slate-200 px-3 dark:border-slate-800">
            <Search className="mr-2 h-4 w-4 shrink-0 text-slate-400" />
            <Command.Input
              placeholder="Jump to a module, tracker, or setting..."
              className="flex h-11 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
            />
          </div>
          <Command.List className="max-h-80 overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-sm text-slate-500">
              No matching pages found.
            </Command.Empty>
            {['Navigation', 'Career Prep', 'Network & Tools', 'Account'].map((grp) => (
              <Command.Group
                key={grp}
                heading={grp}
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-slate-400"
              >
                {QUICK_ROUTES.filter((r) => r.group === grp).map((item) => {
                  const Icon = item.icon;
                  return (
                    <Command.Item
                      key={item.href}
                      value={`${item.label} ${item.group}`}
                      onSelect={() => navigate(item.href)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 aria-selected:bg-indigo-50 aria-selected:text-indigo-700 dark:text-slate-200 dark:aria-selected:bg-indigo-950/60 dark:aria-selected:text-indigo-300"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

import Link from 'next/link';
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  Code2,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getSessionContext } from '@placepilot/backend/lib/session';

const CAPABILITIES = [
  {
    icon: BriefcaseBusiness,
    title: 'Multi-View Application Pipeline',
    description: 'Kanban drag-and-drop, bulk-action table, calendar, and company-grouped tracking with full transition timelines.',
  },
  {
    icon: Code2,
    title: 'Coding & 19-Topic DSA Hub',
    description: 'Sync authorized Codeforces stats, log platform progress transparently, and schedule spaced-repetition revisions.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Resume Studio & ATS Breakdown',
    description: 'Manage versioned PDF/DOCX files privately, compare against job descriptions, and review transparent scoring.',
  },
  {
    icon: GraduationCap,
    title: 'Campus Drives & Eligibility',
    description: 'Institution-isolated drives with strict CGPA, branch, and backlog eligibility checks — never guessing missing data.',
  },
  {
    icon: CalendarClock,
    title: 'Timezone-Aware Reminders',
    description: 'Durable 7d, 3d, 1d, and 1h deadline & interview alerts backed by Inngest jobs plus universal ICS calendar export.',
  },
  {
    icon: Sparkles,
    title: 'Context-Grounded AI Mentor',
    description: 'Ask about follow-ups, mock interviews, or 30/60/90-day roadmaps with prompt-injection defense and user consent.',
  },
];

export default async function MarketingLandingPage() {
  const sessionCtx = await getSessionContext();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#F8FAFC]/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B1120]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              P
            </div>
            <span className="font-display text-lg font-bold tracking-tight">PlacePilot AI</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex">
            <a href="#modules" className="hover:text-slate-950 dark:hover:text-white">Platform</a>
            <a href="#security" className="hover:text-slate-950 dark:hover:text-white">Security</a>
            <Link href="/help" className="hover:text-slate-950 dark:hover:text-white">Documentation</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {sessionCtx ? (
              <Button asChild>
                <Link href="/dashboard">
                  Open Workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button variant="ghost" asChild>
                  <Link href="/sign-in">Sign in</Link>
                </Button>
                <Button asChild>
                  <Link href="/sign-up">
                    Get Started
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6 lg:px-8 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Built for Campus Placements, Fresh Grads & Early-Career Engineers
              </div>

              <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
                Every application, interview, and coding milestone in one command center.
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                Replace scattered spreadsheets and browser tabs with a unified placement workspace. Track off-campus pipelines, manage ATS resume versions, practice spaced-repetition DSA, compare offers, and prepare with AI that respects your data boundaries.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" asChild>
                  <Link href={sessionCtx ? '/dashboard' : '/sign-up'}>
                    {sessionCtx ? 'Go to Dashboard' : 'Create Free Account'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/sign-in">Explore Demo Workspace</Link>
                </Button>
              </div>

              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Better Auth + TOTP 2FA & Passkeys
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Asia/Kolkata & INR Ready
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Zero Unauthorized Scraping
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Workspace Preview</p>
                    <p className="font-display text-base font-semibold">Placement Readiness Overview</p>
                  </div>
                  <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Real-Time Sync
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Pipeline Stages</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums">14 Statuses</p>
                    <p className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-400">Kanban + Audit History</p>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-xs text-slate-500 dark:text-slate-400">DSA Coverage</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums">19 Topics</p>
                    <p className="mt-1 text-[11px] text-purple-600 dark:text-purple-400">Spaced Repetition</p>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  {[
                    { label: 'Application Tracker', status: 'Kanban • Table • Calendar', color: 'bg-blue-500' },
                    { label: 'Campus Eligibility Engine', status: 'Branch • Grad Year • CGPA', color: 'bg-indigo-500' },
                    { label: 'Offer Side-by-Side Matrix', status: 'Fixed vs Variable CTC', color: 'bg-emerald-500' },
                    { label: 'Security & Privacy Guard', status: 'RBAC • Private S3 • Step-Up MFA', color: 'bg-violet-500' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs dark:border-slate-800"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <span className={`h-2 w-2 rounded-full ${item.color}`} />
                        {item.label}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{item.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="modules" className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Modular Architecture
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Built as an integrated placement operating system
              </h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.title}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 transition-colors hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <Icon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="mt-3 text-base font-semibold">{cap.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {cap.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="security" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  <Lock className="h-4 w-4" />
                  Enterprise Security By Default
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight">
                  Strict privacy boundaries between students, coordinators, and external APIs
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Your private resumes, recruiter notes, interview feedback, and OAuth tokens stay strictly encrypted and owner-scoped. Placement coordinators only see institutional drive registrations they manage.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  'Explicit OAuth Account Linking (no blind email merges)',
                  'TOTP 2FA + Passkeys enforced across all login methods',
                  'Short-lived signed URLs for private PDF/DOCX storage',
                  'SSRF-safe job URL validator & prompt-injection shields',
                ].map((point) => (
                  <div
                    key={point}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs font-medium dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <span>{point}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

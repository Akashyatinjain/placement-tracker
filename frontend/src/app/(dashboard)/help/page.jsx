import Link from 'next/link';
import { BookOpen, FileCode2, Lock, Plug, ShieldAlert } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';

const HELP_SECTIONS = [
  {
    icon: Lock,
    title: 'Authentication, 2FA & Account Linking',
    body: 'PlacePilot AI enforces explicit account linking while signed in — matching email addresses never merge accounts silently. Enabling TOTP 2FA protects password, OAuth, and magic-link logins via step-up verification.',
  },
  {
    icon: Plug,
    title: 'External Integrations & API Limits',
    body: 'GitHub and Codeforces support live official API syncs. Platforms without authorized public APIs (LeetCode, CodeChef, HackerRank, etc.) are explicitly labeled as Manually Entered — never scraped or fabricated.',
  },
  {
    icon: ShieldAlert,
    title: 'AI Safety & Resume Privacy',
    body: 'Uploaded PDF/DOCX resumes are stored privately with short-lived signed URLs. AI resume suggestions always require manual approval and never fabricate experience. External job descriptions are isolated against prompt injection.',
  },
  {
    icon: FileCode2,
    title: 'OpenAPI Contract & Calendar Feeds',
    body: 'Inspect the REST API contract at /api/v1/openapi.json and subscribe or export your placement calendar via universal ICS at /api/v1/calendar/ics.',
  },
];

export default function HelpCenterPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Help Center & Architecture Reference"
        description="Operational guides, privacy boundaries, integration rules, and API references."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Help Center' }]}
      />

      <div className="grid gap-4 md:grid-cols-2">
        {HELP_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <Card key={sec.title}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon className="h-4 w-4 text-indigo-600" />
                  {sec.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {sec.body}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><BookOpen className="h-4 w-4 text-indigo-600" /> Quick Links</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3 text-sm">
          <Link href="/api/v1/openapi.json" target="_blank" className="text-indigo-600 hover:underline">OpenAPI 3.1 Spec JSON</Link>
          <Link href="/api/v1/health" target="_blank" className="text-indigo-600 hover:underline">System Health Endpoint</Link>
          <Link href="/settings/security" className="text-indigo-600 hover:underline">Security & MFA Settings</Link>
        </CardContent>
      </Card>
    </div>
  );
}

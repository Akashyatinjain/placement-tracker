const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'PlacePilot AI REST API',
    version: '1.0.0',
    description:
      'Versioned REST API for PlacePilot AI — Smart Placement & Career Management Platform. Authentication is managed by Better Auth at /api/auth/*.',
  },
  servers: [{ url: '/api/v1', description: 'Primary API v1' }],
  paths: {
    '/health': { get: { summary: 'System health and provider capability status', tags: ['System'] } },
    '/auth/mfa/step-up': { post: { summary: 'Verify TOTP/backup code step-up MFA for current session', tags: ['Auth'] } },
    '/auth/sessions': {
      get: { summary: 'List active sessions and recent security events', tags: ['Auth'] },
      delete: { summary: 'Revoke a specific session or revoke all other sessions', tags: ['Auth'] },
    },
    '/onboarding': {
      get: { summary: 'Get current student onboarding profile & preferences', tags: ['Onboarding'] },
      post: { summary: 'Save onboarding progress or complete student onboarding', tags: ['Onboarding'] },
    },
    '/applications': {
      get: { summary: 'List applications with search, filtering, sorting, and pagination', tags: ['Applications'] },
      post: { summary: 'Create a new job application', tags: ['Applications'] },
      patch: { summary: 'Perform bulk actions on owned applications', tags: ['Applications'] },
    },
    '/applications/{id}': {
      get: { summary: 'Get full application detail including timeline, notes, documents, interviews', tags: ['Applications'] },
      patch: { summary: 'Update application fields', tags: ['Applications'] },
      delete: { summary: 'Delete an owned application', tags: ['Applications'] },
    },
    '/applications/{id}/status': {
      patch: { summary: 'Move application across Kanban statuses and record transition history', tags: ['Applications'] },
    },
    '/applications/{id}/history': { get: { summary: 'Get application status transition timeline', tags: ['Applications'] } },
    '/applications/{id}/notes': { post: { summary: 'Add note to job application', tags: ['Applications'] } },
    '/applications/export': { get: { summary: 'Export applications as sanitized CSV', tags: ['Applications'] } },
    '/applications/import': { post: { summary: 'Import applications from structured JSON/CSV rows', tags: ['Applications'] } },
    '/opportunities': { get: { summary: 'Discover opportunities with filters and match scores', tags: ['Opportunities'] } },
    '/opportunities/live': { get: { summary: 'Search current openings from public employer job boards', tags: ['Opportunities'] } },
    '/opportunities/import': { post: { summary: 'Import or manually save a job opportunity with SSRF URL verification', tags: ['Opportunities'] } },
    '/opportunities/{id}': {
      get: { summary: 'Read a visible opportunity', tags: ['Opportunities'] },
      delete: { summary: 'Remove a personally saved opportunity from the active list', tags: ['Opportunities'] },
    },
    '/opportunities/{id}/match': { post: { summary: 'Compute explainable skill & preference alignment for opportunity', tags: ['Opportunities'] } },
    '/interviews': {
      get: { summary: 'List scheduled interviews and question bank / mock history', tags: ['Interviews'] },
      post: { summary: 'Schedule an interview and auto-create calendar reminders', tags: ['Interviews'] },
    },
    '/interviews/{id}': {
      patch: { summary: 'Update interview notes, feedback, or outcome', tags: ['Interviews'] },
      delete: { summary: 'Delete an interview record', tags: ['Interviews'] },
    },
    '/coding/profiles': {
      get: { summary: 'List coding platform profiles and statistics', tags: ['Coding'] },
      post: { summary: 'Link or update a coding platform profile', tags: ['Coding'] },
    },
    '/coding/profiles/{id}/sync': { post: { summary: 'Sync supported official coding profile (e.g. Codeforces)', tags: ['Coding'] } },
    '/coding/statistics': { get: { summary: 'Get aggregated coding platform & DSA statistics', tags: ['Coding'] } },
    '/coding/activity': {
      get: { summary: 'Get coding activity log', tags: ['Coding'] },
      post: { summary: 'Record daily coding problem activity', tags: ['Coding'] },
    },
    '/dsa': {
      get: { summary: 'Get fast DSA overview (KPIs, 18-step summaries, adaptive recommendations, readiness, analytics snapshots, sheets, today revisions & study goal)', tags: ['DSA'] },
      post: { summary: 'Create custom problems, update 8-status progress + attempt history, manage sheets, rate revisions, or match external problem URLs', tags: ['DSA'] },
    },
    '/dsa/curriculum': {
      get: { summary: 'Paginated & filterable query across all 468+ A2Z steps, topics, difficulties, statuses, and platforms', tags: ['DSA'] },
    },
    '/dsa/problems/{id}': {
      get: { summary: 'Lazy-loaded full problem detail including 4-level progressive hints, approach notes, attempt timeline, and revision history', tags: ['DSA'] },
      patch: { summary: 'Save structured personal notes, approach, edge cases, complexity, reference snippet, and bookmark flag', tags: ['DSA'] },
      delete: { summary: 'Delete an owned custom problem', tags: ['DSA'] },
    },
    '/dsa/revisions': {
      get: { summary: 'Spaced-repetition queues (overdue, due today, upcoming, mastered, weak topics, review history)', tags: ['DSA'] },
      post: { summary: 'Record spaced-repetition recall rating and compute next interval dynamically', tags: ['DSA'] },
    },
    '/dsa/sheets': {
      get: { summary: 'List owned custom study sheets with difficulty/progress breakdowns', tags: ['DSA'] },
      post: { summary: 'Create, rename, duplicate, add/remove problems, add external URL problems, assign steps, or delete study sheets', tags: ['DSA'] },
    },
    '/dsa/planner': {
      get: { summary: 'Fetch DSA study goal preferences and multi-day adaptive study schedule', tags: ['DSA'] },
      put: { summary: 'Update study goals, target dates, daily minutes, and spaced-repetition intervals then regenerate schedule', tags: ['DSA'] },
      post: { summary: 'Generate schedule, toggle task item completion, or rebalance missed past tasks forward', tags: ['DSA'] },
    },
    '/dsa/readiness': { get: { summary: 'Explainable DSA readiness score breakdown with strong/weak/not-started topics', tags: ['DSA'] } },
    '/dsa/analytics': { get: { summary: '84-day coding activity heatmap, difficulty chart, weekly/monthly consistency, and curriculum phase completion', tags: ['DSA'] } },
    '/dsa/export': { get: { summary: 'Export real progress, curriculum roadmap, revisions, planner, sheets, or topic report as CSV, Markdown, or PDF', tags: ['DSA'] } },
    '/resumes': {
      get: { summary: 'List user resumes, versions, and analyses', tags: ['Resumes'] },
      post: { summary: 'Create structured resume or upload private PDF/DOCX file', tags: ['Resumes'] },
    },
    '/resumes/{id}': {
      get: { summary: 'Get resume details and short-lived private signed download URL', tags: ['Resumes'] },
      patch: { summary: 'Update structured resume content or set default', tags: ['Resumes'] },
      delete: { summary: 'Delete resume and private object storage file', tags: ['Resumes'] },
    },
    '/resumes/{id}/analyze': { post: { summary: 'Run ATS completeness, keyword gap, and AI phrasing analysis', tags: ['Resumes'] } },
    '/ai/chat': {
      get: { summary: 'List AI conversations and messages', tags: ['AI'] },
      post: { summary: 'Send context-aware career assistant prompt', tags: ['AI'] },
    },
    '/ai/mock-interview': { post: { summary: 'Start or evaluate a role-based AI mock interview', tags: ['AI'] } },
    '/ai/career-roadmap': {
      get: { summary: 'List generated career roadmaps and live skill readiness across tracks', tags: ['AI'] },
      post: { summary: 'Generate 30/60/90-day roadmap, add custom milestone, or sync week to tasks', tags: ['AI'] },
      patch: { summary: 'Update milestone completion/content, adjust hours/week, or refresh skill gap', tags: ['AI'] },
      delete: { summary: 'Delete an owned career roadmap or milestone', tags: ['AI'] },
    },
    '/ai/job-match': { post: { summary: 'Analyze profile or resume fit against a pasted job description', tags: ['AI'] } },
    '/integrations': { get: { summary: 'List user integration statuses and capabilities', tags: ['Integrations'] } },
    '/integrations/{provider}/connect': {
      get: { summary: 'Start a configured provider OAuth flow', tags: ['Integrations'] },
      post: { summary: 'Save a supported manual integration profile', tags: ['Integrations'] },
    },
    '/integrations/{provider}/callback': { get: { summary: 'Validate OAuth state and complete provider authorization', tags: ['Integrations'] } },
    '/integrations/{provider}/sync': { post: { summary: 'Sync integration snapshot', tags: ['Integrations'] } },
    '/integrations/{provider}': { delete: { summary: 'Disconnect integration and clear stored tokens', tags: ['Integrations'] } },
    '/offers': {
      get: { summary: 'List recorded job offers', tags: ['Offers'] },
      post: { summary: 'Create or update a job offer comparison record', tags: ['Offers'] },
    },
    '/networking': {
      get: { summary: 'List recruiter contacts, referrals, and networking activities', tags: ['Networking'] },
      post: { summary: 'Create recruiter contact or log outreach / referral', tags: ['Networking'] },
    },
    '/placements': {
      get: { summary: 'List campus placement drives with live eligibility evaluation', tags: ['Placements'] },
      post: { summary: 'Register for eligible drive or publish drive (Coordinator/Admin)', tags: ['Placements'] },
    },
    '/calendar': {
      get: { summary: 'List calendar events and reminders', tags: ['Calendar'] },
      post: { summary: 'Create calendar event with automated reminders', tags: ['Calendar'] },
    },
    '/calendar/ics': { get: { summary: 'Download universal ICS calendar feed', tags: ['Calendar'] } },
    '/tasks': {
      get: { summary: 'List preparation tasks and daily checklist items', tags: ['Tasks'] },
      post: { summary: 'Create or toggle task completion', tags: ['Tasks'] },
    },
    '/analytics': { get: { summary: 'Compute filtered dashboard KPIs and placement analytics', tags: ['Analytics'] } },
    '/notifications': {
      get: { summary: 'List notifications and preferences', tags: ['Notifications'] },
      patch: { summary: 'Mark notifications read or update channel preferences', tags: ['Notifications'] },
      delete: { summary: 'Delete notification', tags: ['Notifications'] },
    },
    '/portfolio': {
      get: { summary: 'Get user public career profile settings', tags: ['Portfolio'] },
      patch: { summary: 'Update opt-in public portfolio visibility & slug', tags: ['Portfolio'] },
    },
    '/settings': {
      get: { summary: 'Get account preferences, export personal data JSON', tags: ['Settings'] },
      patch: { summary: 'Update timezone, locale, currency, theme, AI consent', tags: ['Settings'] },
      delete: { summary: 'Permanently delete user account after recent authentication', tags: ['Settings'] },
    },
    '/admin': {
      get: { summary: 'Admin console data: users, institutions, audit logs, system health', tags: ['Admin'] },
      patch: { summary: 'Admin actions: update user role, suspension, create institution', tags: ['Admin'] },
    },
  },
};

export function GET() {
  return Response.json(OPENAPI_SPEC);
}

# PlacePilot AI — Smart Placement & Career Management Platform

PlacePilot AI is a production-oriented, full-stack placement and career management platform built strictly in **JavaScript & JSX** with **Next.js App Router**, **PostgreSQL + Prisma**, **Better Auth**, **Upstash Redis**, **Inngest**, **Resend**, and **Tailwind CSS**.

## Core Capabilities

- **Enterprise Authentication & Security (`Better Auth`)**: Email/password, email verification, Google/GitHub/LinkedIn/Microsoft OAuth & OIDC (configured conditionally), passwordless email magic links, WebAuthn passkeys, TOTP 2FA with recovery codes, explicit OAuth account linking (no blind email merges), device/session revocation, security event auditing, and step-up MFA enforcement across OAuth and magic-link logins.
- **Role-Based Access Control (RBAC)**: `STUDENT`, `COORDINATOR` (strictly institution-isolated without access to private student resumes, notes, or external credentials), and `ADMIN`.
- **Student Onboarding & Personalized Dashboard**: Multi-step onboarding (`Asia/Kolkata` + `INR` defaults) feeding live PostgreSQL-backed KPIs, Recharts charts, customizable widgets, and daily preparation checklists.
- **5-View Job Application Tracker**: Kanban (`@dnd-kit` drag-and-drop), bulk-action Table, List, Calendar, and Company-wise views across 14 statuses with timestamped `ApplicationStatusHistory`, CSV import/export, and dedicated application detail pages.
- **Job & Internship Discovery**: Manual URL importer with DNS/IP SSRF protection, duplicate detection, and explainable skill & preference alignment matching.
- **Integrations & Developer Profiles**: GitHub public repo sync & README inspection (private repo opt-in disabled by default), LinkedIn OIDC + profile copy assistant, Gmail/Outlook manual email parser & confirmation workflow, Google/Microsoft calendar sync + `.ics` export.
- **Coding Dashboard & 19-Topic DSA Tracker**: Transparent `Synced` (Codeforces official API) vs `Manually Entered` vs `Unavailable` labeling across 9 platforms, plus a 19-topic DSA tracker with spaced-repetition scheduling.
- **Resume Studio & AI Analysis**: Private PDF/DOCX uploads (magic-byte + MIME + size validation + short-lived signed URLs), ATS resume builder + print PDF export, and transparent ATS compatibility & JD keyword gap breakdown.
- **Interviews, Mock Interviews, Career Roadmaps & AI Assistant**: Interview round scheduling with `7d`/`3d`/`1d`/`1h` durable Inngest reminders, 15-category question bank, structured mock interview evaluation, 30/60/90-day career roadmaps, and a prompt-injection-hardened AI assistant.
- **Campus Placements, Recruiter CRM, Offer Comparison & Opt-In Portfolio**: Automatic drive eligibility engine (`ELIGIBLE`, `INELIGIBLE`, `INCOMPLETE_PROFILE`), recruiter referral tracking, fixed vs variable CTC offer comparison, and opt-in public portfolio (`/profile/[username]`).

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, JavaScript/JSX, Tailwind CSS v4, shadcn/ui (Radix JSX), Lucide React, Framer Motion, Recharts, TanStack Query, Zustand, React Hook Form, Zod, dnd-kit.
- **Backend**: Next.js Route Handlers (`/api/v1/*`), Prisma ORM (`@prisma/client`), Better Auth (`better-auth`), Upstash Redis & Ratelimit (with in-memory fallback), Inngest, Resend, AWS S3 / R2 (with private local dev storage fallback), Gemini & OpenAI provider-independent AI client.
- **Testing**: Vitest (unit & integration), Playwright (end-to-end & security).

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, and `DATA_ENCRYPTION_KEY`. Optional providers (OAuth, Redis, S3, Resend, Gemini/OpenAI, Inngest) safely degrade or disable when omitted.
3. **Run database migrations & seed demo data**:
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
4. **Start development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Repository Structure

- `frontend/` — Next.js App Router pages, components, feature workspaces, Tailwind CSS, proxy gate, thin API route bridges, and Playwright E2E tests.
- `backend/` — Prisma ORM schema/migrations/seed, Better Auth server, REST API controllers (`src/api/`), domain services/policies/validators (`src/server/`), Inngest background jobs (`src/jobs/`), and Vitest unit/integration tests.
- `docs/` — Architecture, API, and Deployment guides.

### Seeded Development Accounts

The demo seed requires a local PostgreSQL database. Run `npx prisma migrate deploy` to initialize a hosted database such as Neon.

- **Student**: `student@placepilot.dev` / `PlacePilot@2026!`
- **Coordinator**: `coordinator@placepilot.dev` / `PlacePilot@2026!`
- **Administrator**: `admin@placepilot.dev` / `PlacePilot@2026!`

## Testing

```bash
npm run lint
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
```

## Documentation Index

- [Architecture & ER Diagram](docs/ARCHITECTURE.md)
- [REST API & Auth Workflows](docs/API.md)
- [Deployment, OAuth & Operations Guide](docs/DEPLOYMENT.md)

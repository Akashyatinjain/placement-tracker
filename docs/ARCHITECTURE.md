# PlacePilot AI — System Architecture & Database ER Design

## High-Level Architecture

```mermaid
flowchart LR
  Browser["Next.js App Router (JSX + Tailwind + TanStack Query)"]
  Proxy["src/proxy.js (Cookie Gate + No-Store Headers)"]
  Auth["Better Auth (/api/auth/*)"]
  API["REST API v1 (/api/v1/* + Zod + Policies)"]
  Services["Domain Services & Integrations"]
  PG[("PostgreSQL (Prisma ORM)")]
  Redis[("Upstash Redis / Memory Fallback")]
  S3[("AWS S3 / R2 Private Storage")]
  Inngest["Inngest Background Jobs"]
  AI["Provider-Independent AI (Gemini / OpenAI)"]

  Browser --> Proxy --> Auth
  Browser --> API --> Services
  Auth --> PG
  Services --> PG
  Services --> Redis
  Services --> S3
  Services --> AI
  Inngest --> Services
```

## Entity-Relationship Overview

```mermaid
erDiagram
  User ||--o{ Session : has
  User ||--o{ Account : links
  User ||--o{ TwoFactor : protects
  User ||--o{ Passkey : authenticates
  User ||--o| StudentProfile : owns
  User ||--o{ InstitutionMembership : belongs
  Institution ||--o{ InstitutionMembership : admits
  Institution ||--o{ PlacementDrive : hosts
  PlacementDrive ||--o{ PlacementRegistration : tracks
  User ||--o{ JobApplication : manages
  JobApplication ||--o{ ApplicationStatusHistory : records
  JobApplication ||--o{ Interview : schedules
  User ||--o{ Resume : owns
  Resume ||--o{ ResumeVersion : snapshots
  Resume ||--o{ ResumeAnalysis : evaluates
  User ||--o{ CodingProfile : links
  CodingProfile ||--o| CodingStatistics : summarizes
  User ||--o{ CalendarEvent : schedules
  CalendarEvent ||--o{ Reminder : triggers
  User ||--o{ Notification : receives
```

## Folder Structure

- `prisma/` — `schema.prisma`, SQL migrations, and idempotent `seed.js`.
- `src/app/` — App Router route groups `(marketing)`, `(auth)`, `(dashboard)`, `coordinator`, `admin`, `profile/[username]`, and `api/`.
- `src/components/` — Accessible shadcn/ui JSX primitives (`ui/`), `AppShell` + `CommandPalette` (`layout/`), and shared components (`shared/`).
- `src/features/` — Client feature workspaces (`dashboard`, `applications`).
- `src/server/` — Authorization `policies/`, Zod `validators/`, domain `services/`, and external `integrations/`.
- `src/lib/` — Singletons and infrastructure wrappers (`auth.js`, `auth-client.js`, `prisma.js`, `redis.js`, `rate-limit.js`, `email.js`, `storage.js`, `encryption.js`, `errors.js`, `session.js`).
- `src/jobs/` — Inngest client and background cron/event functions.
- `tests/` — `unit/`, `integration/`, and `e2e/` test suites.

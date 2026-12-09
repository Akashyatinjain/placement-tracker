# PlacePilot AI — System Architecture & Database ER Design

## Workspace Architecture (`frontend/` + `backend/`)

PlacePilot AI is organized into two npm workspace packages:

- **`frontend/` (`@placepilot/frontend`)**: Next.js 16 App Router UI (`src/app/`), Tailwind CSS v4 & shadcn/ui JSX primitives (`src/components/`), interactive feature modules (`src/features/`), Zustand UI store (`src/stores/`), client auth SDK (`src/lib/auth-client.js`), Next.js `proxy.js`, thin API Route Handler bridges (`src/app/api/**`), and Playwright E2E tests (`tests/e2e/`).
- **`backend/` (`@placepilot/backend`)**: Prisma schema, SQL migrations & seeds (`prisma/`), Better Auth configuration (`src/lib/auth.js`), database/Redis/S3/Resend/encryption infrastructure (`src/lib/`), REST API controllers (`src/api/`), domain services & policies (`src/server/`), Inngest background jobs (`src/jobs/`), and Vitest unit & integration suites (`tests/`).

```mermaid
flowchart LR
  Browser["frontend/src/app (Next.js App Router UI)"]
  Proxy["frontend/src/proxy.js (Route Gate)"]
  Bridge["frontend/src/app/api/** (Route Bridges)"]
  Auth["backend/src/api/auth (Better Auth)"]
  API["backend/src/api/v1/** (REST Controllers)"]
  Services["backend/src/server (Services, Policies, Validators)"]
  PG[("PostgreSQL (backend/prisma)")]
  Redis[("Upstash Redis / Memory Fallback")]
  S3[("AWS S3 / R2 Private Storage")]
  Inngest["backend/src/jobs (Inngest)"]
  AI["backend/src/server/integrations/ai-provider.js"]

  Browser --> Proxy --> Bridge
  Bridge --> Auth
  Bridge --> API
  Auth --> PG
  API --> Services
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

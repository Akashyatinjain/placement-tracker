# PlacePilot AI — REST API & Authentication Workflows

## OpenAPI Specification
Live machine-readable contract available at `GET /api/v1/openapi.json`.

## Authentication Workflows (`Better Auth` at `/api/auth/*`)
1. **Email + Password**: Scrypt password hashing, email verification (`sendVerificationEmail`), single-use password reset (`revokeSessionsOnPasswordReset: true`), synthetic user responses to prevent email enumeration.
2. **Magic Links & WebAuthn Passkeys**: Passwordless sign-in via expiring single-use links or FIDO2 WebAuthn authenticators.
3. **OAuth / OIDC**: Google, GitHub, LinkedIn, and Microsoft providers activate automatically when client ID/secret variables are set.
4. **Cross-Flow MFA Enforcement**: When `user.twoFactorEnabled` is `true`, OAuth and Magic-Link sessions start with `session.twoFactorVerified = false`. Protected layouts and `assertAuthenticated()` reject access with `403 MFA_VERIFICATION_REQUIRED` until verified via `POST /api/v1/auth/mfa/step-up`.
5. **Explicit Account Linking**: `disableImplicitLinking: true` prevents merging accounts solely by email address. Users must explicitly link providers via `authClient.linkSocial()` while authenticated, and cannot remove their last remaining authentication method.

## REST Endpoints (`/api/v1/*`)
Every private endpoint validates: Session -> MFA Step-Up -> RBAC Role -> Resource Ownership -> Zod Input -> Rate Limit -> Response.

| Domain | Endpoints |
| :--- | :--- |
| Health & Spec | `GET /api/v1/health`, `GET /api/v1/openapi.json` |
| Auth & Sessions | `POST /api/v1/auth/mfa/step-up`, `GET/DELETE /api/v1/auth/sessions` |
| Onboarding & Settings | `GET/POST /api/v1/onboarding`, `GET/PATCH/DELETE /api/v1/settings` |
| Applications | `GET/POST/PATCH /api/v1/applications`, `GET/PATCH/DELETE /api/v1/applications/:id`, `PATCH /api/v1/applications/:id/status`, `GET /api/v1/applications/:id/history`, `POST /api/v1/applications/:id/notes`, `GET /api/v1/applications/export`, `POST /api/v1/applications/import` |
| Opportunities | `GET /api/v1/opportunities`, `POST /api/v1/opportunities/import`, `GET /api/v1/opportunities/:id`, `POST /api/v1/opportunities/:id/match` |
| Interviews | `GET/POST/PATCH /api/v1/interviews`, `PATCH/DELETE /api/v1/interviews/:id` |
| Coding & DSA | `GET/POST /api/v1/coding/profiles`, `POST /api/v1/coding/profiles/:id/sync`, `GET /api/v1/coding/statistics`, `GET/POST /api/v1/coding/activity`, `GET/POST /api/v1/dsa` |
| Resumes & Files | `GET/POST /api/v1/resumes`, `GET/PATCH/DELETE /api/v1/resumes/:id`, `POST /api/v1/resumes/:id/analyze`, `GET /api/v1/files/download` |
| AI Services | `GET/POST /api/v1/ai/chat`, `POST /api/v1/ai/mock-interview`, `GET/POST/PATCH /api/v1/ai/career-roadmap`, `POST /api/v1/ai/job-match` |
| Integrations & Email | `GET /api/v1/integrations`, `POST /api/v1/integrations/:provider/connect`, `POST /api/v1/integrations/:provider/sync`, `DELETE /api/v1/integrations/:provider`, `POST /api/v1/email-import` |
| Placements, CRM, Offers | `GET/POST/PATCH /api/v1/placements`, `GET /api/v1/placements/export`, `GET/POST/PATCH/DELETE /api/v1/networking`, `GET/POST/PATCH/DELETE /api/v1/offers` |
| Productivity & Admin | `GET/POST/DELETE /api/v1/calendar`, `GET /api/v1/calendar/ics`, `GET/POST/PATCH/DELETE /api/v1/tasks`, `GET /api/v1/analytics`, `GET/PATCH/DELETE /api/v1/notifications`, `GET/PATCH /api/v1/portfolio`, `GET/PATCH /api/v1/admin` |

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
| Integrations & Email | `GET /api/v1/integrations`, `GET /api/v1/integrations/:provider/connect` (OAuth redirect), `GET /api/v1/integrations/:provider/callback` (OAuth callback), `POST /api/v1/integrations/:provider/connect` (manual profile setup), `POST /api/v1/integrations/:provider/sync`, `DELETE /api/v1/integrations/:provider`, `POST /api/v1/email-import` |
| Placements, CRM, Offers | `GET/POST/PATCH /api/v1/placements`, `GET /api/v1/placements/export`, `GET/POST/PATCH/DELETE /api/v1/networking`, `GET/POST/PATCH/DELETE /api/v1/offers` |
| Productivity & Admin | `GET/POST/DELETE /api/v1/calendar`, `GET /api/v1/calendar/ics`, `GET/POST/PATCH/DELETE /api/v1/tasks`, `GET /api/v1/analytics`, `GET/PATCH/DELETE /api/v1/notifications`, `GET/PATCH /api/v1/portfolio`, `GET/PATCH /api/v1/admin` |

## Dashboard and list response options

The default requests preserve their original response shapes. The following options use the same authentication and ownership rules.

| Request | Response |
| --- | --- |
| `GET /api/v1/analytics?section=summary` | Dashboard KPI values and profile completion |
| `GET /api/v1/analytics?section=pipeline` | Up to six recent applications and five upcoming pending interviews |
| `GET /api/v1/analytics?section=charts` | Application activity by month and current status distribution |
| `GET /api/v1/analytics?section=coding` | Coding statistics and the saved GitHub summary |
| `GET /api/v1/analytics?section=tasks` | Up to six preparation tasks |
| `GET /api/v1/analytics?section=insights` | Profile completion, conversion rate, and deadline counts |
| `GET /api/v1/analytics?section=profile` | Profile completion |
| `GET /api/v1/analytics?view=report` | Filtered KPIs, metric definitions, and charts |
| `GET /api/v1/opportunities?view=dashboard` | Up to three visible saved opportunities with a skill match and its primary explanation |
| `GET /api/v1/opportunities?page=1` | Up to 50 visible saved opportunities, with `page` and `hasMore` in `meta`. Existing search filters apply. |
| `GET /api/v1/notifications?view=menu` | Up to five recent notifications and the total unread count |
| `GET /api/v1/applications?view=workspace` | Application tracker fields with the same filters, ordering, and pagination. Full records are available from the default list and the detail endpoint. |
| `GET /api/v1/calendar?view=workspace` | Event IDs, titles, types, and start times, plus the existing 40-reminder queue with display fields. The ICS export retains the full calendar. |
| `GET /api/v1/resumes?view=workspace` | Resume cards, printable draft text, file availability, version counts up to 10, and the latest ATS analysis fields. |

The analytics, saved opportunities, and notification GET responses include `Server-Timing` values for authentication and data processing. Successful private JSON responses carry `Cache-Control: no-store`.

`POST /api/v1/integrations/github/sync` accepts `{ "background": true }` for a previously linked handle. With Inngest configured, it returns HTTP 202 and `queued: true`. The worker stores the refreshed snapshot only if the integration still matches the version that was queued. Requests that link a new handle and deployments without Inngest use the existing synchronous response.

GitHub is the only provider with an OAuth connection in the integrations hub. The connect route requires an authenticated session and redirects to GitHub with `read:user`, a one-time signed state cookie, and PKCE. The callback validates the same session and state before exchanging the code server-side. Access tokens are encrypted at rest and are never returned by the integrations API. Disconnect clears local credentials and asks GitHub to revoke the app grant. Public GitHub profile sync remains available without OAuth. Codeforces profile statistics sync through its official public API. LinkedIn and LeetCode profile URLs are saved manually; neither is represented as a live profile-data sync. Calendar `.ics` export and the paste-to-import email parser also work without claiming provider API connections.

Configure a separate GitHub OAuth App for integrations using `GITHUB_INTEGRATION_CLIENT_ID` and `GITHUB_INTEGRATION_CLIENT_SECRET`; do not reuse the GitHub sign-in app because it requires a different callback URL. Set the OAuth App callback to `{BETTER_AUTH_URL}/api/v1/integrations/github/callback` and configure a unique `DATA_ENCRYPTION_KEY` in production.

Setup: create a GitHub OAuth App under Developer Settings, set its homepage to the PlacePilot URL and callback to the URL above, add the integration client ID/secret to the server environment, and restart the app. Generate an encryption key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and keep it stable across deployments; never expose or commit it.

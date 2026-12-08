# PlacePilot AI — Deployment, OAuth, Security & Operations Guide

## Production Deployment (Vercel + Neon + Upstash + R2 + Inngest + Resend)

1. **PostgreSQL (Neon)**:
   - Provision a Neon PostgreSQL database and configure `DATABASE_URL` (pooled) and `DIRECT_URL` (direct migration URL).
   - Deploy schema migrations with `npx prisma migrate deploy`.
2. **Environment Secrets**:
   - Generate strong 32+ byte random secrets for `BETTER_AUTH_SECRET` and `DATA_ENCRYPTION_KEY`.
   - Set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to your production HTTPS origin.
3. **OAuth Provider Callback URLs**:
   - **Google**: `<APP_URL>/api/auth/callback/google`
   - **GitHub**: `<APP_URL>/api/auth/callback/github`
   - **LinkedIn (OIDC)**: `<APP_URL>/api/auth/callback/linkedin`
   - **Microsoft**: `<APP_URL>/api/auth/callback/microsoft`
4. **Private Object Storage (S3 / Cloudflare R2)**:
   - Set `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT` (for R2), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. Keep buckets private; PlacePilot issues short-lived signed URLs (`180s`).
5. **Inngest Background Jobs**:
   - Register `<APP_URL>/api/inngest` inside your Inngest Cloud app and configure `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`.
6. **Optional Provider Smoke Tests & Limitations**:
   - **Codeforces**: Uses official `codeforces.com/api/user.info` & `user.status` endpoints.
   - **LeetCode / CodeChef / HackerRank / GeeksforGeeks / AtCoder / Code360 / InterviewBit**: Official public APIs are unavailable or restricted; PlacePilot stores linked handles and user-reported statistics clearly labeled `Manual`.
   - **Gmail / Outlook Mail**: Disabled unless `FEATURE_EMAIL_SYNC="true"` and verified OAuth scopes are configured. Manual email parser fallback works at all times.
   - **AI Features**: Uses Gemini (`@google/genai`) or OpenAI (`openai`) when API keys are set; falls back cleanly to deterministic context analysis when keys are omitted.

## Backup, Recovery & Security Checklist
- Automated Neon point-in-time recovery or daily `pg_dump` backups before destructive migrations.
- `FEATURE_VIRUS_SCAN_WEBHOOK` can be pointed to a ClamAV HTTP microservice for real-time AV scanning of uploaded PDF/DOCX resumes.
- Run `npm run security:audit` and CI (`github/workflows/ci.yml`) on every pull request.

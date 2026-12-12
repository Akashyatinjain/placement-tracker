import { z } from 'zod';

const DEV_AUTH_SECRET = 'dev-only-secret-change-in-production-32ch';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DIRECT_URL: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(16, 'BETTER_AUTH_SECRET must be at least 16 chars').default(DEV_AUTH_SECRET),
  BETTER_AUTH_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  DATA_ENCRYPTION_KEY: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GITHUB_INTEGRATION_CLIENT_ID: z.string().optional(),
  GITHUB_INTEGRATION_CLIENT_SECRET: z.string().optional(),
  LINKEDIN_CLIENT_ID: z.string().optional(),
  LINKEDIN_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_CLIENT_ID: z.string().optional(),
  MICROSOFT_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_TENANT_ID: z.string().default('common'),
  UPSTASH_REDIS_REST_URL: z.string().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('PlacePilot AI <noreply@placepilot.local>'),
  GEMINI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  AI_DEFAULT_PROVIDER: z.enum(['gemini', 'openai']).default('gemini'),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  INNGEST_EVENT_KEY: z.string().optional(),
  INNGEST_SIGNING_KEY: z.string().optional(),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  FEATURE_EMAIL_SYNC: z.string().default('false'),
  FEATURE_VOICE_INTERVIEW: z.string().default('false'),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV !== 'production') return;
  if (env.BETTER_AUTH_SECRET.trim().length < 32 ||
      [DEV_AUTH_SECRET, 'replace-with-at-least-32-character-random-secret'].includes(env.BETTER_AUTH_SECRET.trim())) {
    ctx.addIssue({ code: 'custom', path: ['BETTER_AUTH_SECRET'], message: 'Set a unique production secret of at least 32 characters' });
  }
  for (const name of ['BETTER_AUTH_URL', 'NEXT_PUBLIC_APP_URL']) {
    const url = new URL(env[name]);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) {
      ctx.addIssue({ code: 'custom', path: [name], message: 'Use HTTPS for production URLs' });
    }
  }
});

let cachedEnv = null;

export function getEnv() {
  if (cachedEnv) return cachedEnv;
  const raw = {
    ...process.env,
    DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5434/placepilot_dev?schema=public',
  };
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getProviderCapabilities() {
  const e = getEnv();
  return {
    googleOAuth: Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET),
    githubOAuth: Boolean(e.GITHUB_CLIENT_ID && e.GITHUB_CLIENT_SECRET),
    githubIntegrationOAuth: Boolean(e.GITHUB_INTEGRATION_CLIENT_ID && e.GITHUB_INTEGRATION_CLIENT_SECRET),
    linkedinOAuth: Boolean(e.LINKEDIN_CLIENT_ID && e.LINKEDIN_CLIENT_SECRET),
    microsoftOAuth: Boolean(e.MICROSOFT_CLIENT_ID && e.MICROSOFT_CLIENT_SECRET),
    redis: Boolean(e.UPSTASH_REDIS_REST_URL && e.UPSTASH_REDIS_REST_TOKEN),
    resend: Boolean(e.RESEND_API_KEY),
    gemini: Boolean(e.GEMINI_API_KEY),
    openai: Boolean(e.OPENAI_API_KEY),
    s3: Boolean(e.S3_BUCKET && e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY),
    inngest: Boolean(e.INNGEST_EVENT_KEY && e.INNGEST_SIGNING_KEY),
    turnstile: Boolean(e.NEXT_PUBLIC_TURNSTILE_SITE_KEY && e.TURNSTILE_SECRET_KEY),
    emailSyncEnabled: e.FEATURE_EMAIL_SYNC === 'true',
    voiceInterviewEnabled: e.FEATURE_VOICE_INTERVIEW === 'true',
  };
}

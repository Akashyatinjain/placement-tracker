import { Resend } from 'resend';
import { getEnv, getProviderCapabilities } from '@placepilot/backend/config/env';

const globalForEmail = globalThis;
if (!globalForEmail.__placepilotDevOutbox) {
  globalForEmail.__placepilotDevOutbox = [];
}

export function getDevOutbox() {
  return globalForEmail.__placepilotDevOutbox;
}

export async function sendTransactionalEmail({ to, subject, html, text }) {
  const env = getEnv();
  const caps = getProviderCapabilities();

  if (caps.resend) {
    const resend = new Resend(env.RESEND_API_KEY);
    const { data, error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
    });
    if (error) {
      throw new Error(`Email delivery failed: ${error.message}`);
    }
    return { delivered: true, provider: 'resend', id: data?.id || null };
  }

  if (env.NODE_ENV === 'production') return { delivered: false, provider: 'unconfigured', id: null };

  // Safe development/test fallback (stores in-memory preview without exposing secrets)
  const record = {
    id: `dev-mail-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    to,
    from: env.EMAIL_FROM,
    subject,
    html,
    text,
    createdAt: new Date().toISOString(),
  };
  globalForEmail.__placepilotDevOutbox.unshift(record);
  if (globalForEmail.__placepilotDevOutbox.length > 50) {
    globalForEmail.__placepilotDevOutbox.length = 50;
  }

  if (env.NODE_ENV !== 'test') {
    console.info(`[EMAIL:DEV-MODE] To=${to} | Subject="${subject}"`);
  }
  return { delivered: true, provider: 'dev-outbox', id: record.id };
}

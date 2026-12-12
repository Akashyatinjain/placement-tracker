import { inngest } from '@placepilot/backend/jobs/inngest';
import { prisma } from '@placepilot/backend/lib/prisma';
import { processDueReminders } from '@placepilot/backend/server/services/reminders';
import { connectOrSyncIntegration, refreshGitHubSnapshot } from '@placepilot/backend/server/integrations/providers';

export const processRemindersCron = inngest.createFunction(
  { id: 'process-due-reminders', retries: 3 },
  { cron: '*/10 * * * *' },
  async ({ step }) => {
    const result = await step.run('scan-and-send-due-reminders', async () => {
      return processDueReminders(new Date());
    });
    return result;
  }
);

export const scheduleReminderEvent = inngest.createFunction(
  { id: 'deliver-scheduled-reminder', retries: 3 },
  { event: 'placepilot/reminder.scheduled' },
  async ({ event, step }) => {
    const { reminderId, scheduledFor } = event.data;
    if (scheduledFor) {
      await step.sleepUntil('wait-until-reminder-time', new Date(scheduledFor));
    }
    return step.run('deliver-single-reminder', async () => {
      const rem = await prisma.reminder.findUnique({ where: { id: reminderId } });
      if (!rem || rem.status !== 'SCHEDULED') {
        return { skipped: true };
      }
      return processDueReminders(new Date(Date.now() + 1000));
    });
  }
);

export const syncIntegrationBackground = inngest.createFunction(
  { id: 'sync-integration-background', retries: 2 },
  { event: 'placepilot/integration.sync' },
  async ({ event, step }) => {
    const { userId, provider, payload, integrationId, version } = event.data;
    return step.run('execute-integration-sync', async () => {
      if (provider === 'github' && integrationId && version) {
        return refreshGitHubSnapshot(userId, integrationId, version);
      }
      return connectOrSyncIntegration(userId, provider, payload);
    });
  }
);

export const cleanupExpiredAuthTokens = inngest.createFunction(
  { id: 'cleanup-expired-verifications', retries: 1 },
  { cron: '0 3 * * *' },
  async ({ step }) => {
    return step.run('prune-expired-verifications-and-sessions', async () => {
      const now = new Date();
      const [verifications, sessions] = await Promise.all([
        prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
        prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      ]);
      return {
        prunedVerifications: verifications.count,
        prunedSessions: sessions.count,
      };
    });
  }
);

export const inngestFunctions = [
  processRemindersCron,
  scheduleReminderEvent,
  syncIntegrationBackground,
  cleanupExpiredAuthTokens,
];

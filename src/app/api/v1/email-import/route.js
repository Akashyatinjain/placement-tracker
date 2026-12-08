import { readJson } from '@/lib/request-body';
import { z } from 'zod';
import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { parseRecruitmentEmailContent } from '@/server/services/email-parser';
import { createApplication } from '@/server/services/applications';
import { getProviderCapabilities } from '@/config/env';

const parseSchema = z.object({
  action: z.enum(['PARSE', 'CONFIRM_CREATE']).default('PARSE'),
  subject: z.string().max(500).default(''),
  sender: z.string().max(200).default(''),
  body: z.string().min(5).max(15000),
  companyName: z.string().optional(),
  jobTitle: z.string().optional(),
  status: z.string().optional(),
});

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'email-import' });
    const input = parseSchema.parse(await readJson(request));

    if (input.action === 'CONFIRM_CREATE') {
      const app = await createApplication(ctx.user.id, {
        companyName: input.companyName || 'Imported Company',
        jobTitle: input.jobTitle || 'Software Role (From Email)',
        jobSource: 'Email Import',
        status: input.status || 'APPLIED',
        notesSummary: `Confirmed from imported email: ${input.subject}`,
      });
      return apiSuccess({ createdApplication: app }, undefined, 201);
    }

    const parsed = parseRecruitmentEmailContent(input);
    return apiSuccess({
      ...parsed,
      automaticSyncEnabled: getProviderCapabilities().emailSyncEnabled,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

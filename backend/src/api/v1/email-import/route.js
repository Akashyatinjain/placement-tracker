import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { parseRecruitmentEmailContent } from '@placepilot/backend/server/services/email-parser';
import { createApplication } from '@placepilot/backend/server/services/applications';
import { createApplicationSchema } from '@placepilot/backend/server/validators/applications';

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
      const application = createApplicationSchema.parse({
        companyName: input.companyName,
        jobTitle: input.jobTitle,
        jobSource: 'Email Import',
        status: input.status,
        notesSummary: `Confirmed from imported email: ${input.subject}`,
      });
      const app = await createApplication(ctx.user.id, application);
      return apiSuccess({ createdApplication: app }, undefined, 201);
    }

    const parsed = parseRecruitmentEmailContent(input);
    return apiSuccess({
      ...parsed,
      automaticSyncEnabled: false,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

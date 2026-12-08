import { z } from 'zod';
import { apiSuccess, handleApiError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { createApplication } from '@/server/services/applications';
import { createApplicationSchema } from '@/server/validators/applications';

const importSchema = z.object({
  rows: z.array(createApplicationSchema).min(1).max(100),
});

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'apps-import' });
    const { rows } = importSchema.parse(await request.json());
    const created = [];
    for (const row of rows) {
      const app = await createApplication(ctx.user.id, row);
      created.push(app);
    }
    return apiSuccess({ importedCount: created.length, items: created }, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

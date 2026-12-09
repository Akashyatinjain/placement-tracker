import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { createApplication } from '@placepilot/backend/server/services/applications';
import { createApplicationSchema } from '@placepilot/backend/server/validators/applications';

const importSchema = z.object({
  rows: z.array(createApplicationSchema).min(1).max(100),
});

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'apps-import' });
    const { rows } = importSchema.parse(await readJson(request, { maxBytes: 4 * 1024 * 1024 }));
    const created = await prisma.$transaction(async (tx) => {
      const items = [];
      for (const row of rows) items.push(await createApplication(ctx.user.id, row, tx));
      return items;
    }, { timeout: 30_000 });
    return apiSuccess({ importedCount: created.length, items: created }, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

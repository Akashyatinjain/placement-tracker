import { readJson } from '@placepilot/backend/lib/request-body';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { createApplicationNoteSchema } from '@placepilot/backend/server/validators/applications';

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'app-notes' });
    const { id } = await params;
    const app = await prisma.jobApplication.findUnique({ where: { id }, select: { userId: true } });
    if (!app) throw new NotFoundError('Application not found');
    assertOwnership(app, ctx.user.id, 'Application');

    const { content } = createApplicationNoteSchema.parse(await readJson(request));
    const note = await prisma.applicationNote.create({
      data: {
        applicationId: id,
        userId: ctx.user.id,
        content,
      },
    });
    return apiSuccess(note, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

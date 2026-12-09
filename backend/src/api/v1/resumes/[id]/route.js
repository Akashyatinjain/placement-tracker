import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { getPrivateObjectSignedUrl, deletePrivateObject } from '@placepilot/backend/lib/storage';
import { resumeSchema } from '@placepilot/backend/server/validators/career';
import { patchSchema } from '@placepilot/backend/server/validators/common';

const patchResumeSchema = patchSchema(resumeSchema).extend({
  isArchived: z.boolean().optional(),
  createVersionLabel: z.string().max(80).optional(),
});

export async function GET(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'resume-detail' });
    const { id } = await params;

    const resume = await prisma.resume.findUnique({
      where: { id },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        analyses: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });
    if (!resume) throw new NotFoundError('Resume not found');
    assertOwnership(resume, ctx.user.id, 'Resume');

    let downloadUrl = null;
    if (resume.storageKey) {
      downloadUrl = await getPrivateObjectSignedUrl({
        storageKey: resume.storageKey,
        storageProvider: resume.storageProvider || 'local-private',
        expiresInSeconds: 180,
      });
    }

    return apiSuccess({ ...resume, downloadUrl });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'resume-update' });
    const { id } = await params;
    const existing = await prisma.resume.findUnique({
      where: { id },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
    });
    if (!existing) throw new NotFoundError('Resume not found');
    assertOwnership(existing, ctx.user.id, 'Resume');

    const input = patchResumeSchema.parse(await readJson(request));

    const updated = await prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.resume.updateMany({ where: { userId: ctx.user.id }, data: { isDefault: false } });
      }

      const { createVersionLabel, ...fields } = input;
      const next = await tx.resume.update({
        where: { id },
        data: fields,
      });

      if (createVersionLabel || input.structuredData || input.plainText) {
        const lastVer = existing.versions?.[0]?.versionNumber || 0;
        await tx.resumeVersion.create({
          data: {
            resumeId: id,
            versionNumber: lastVer + 1,
            label: createVersionLabel || `v${lastVer + 1}`,
            structuredData: next.structuredData,
            plainText: next.plainText,
          },
        });
      }

      return next;
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'resume-delete' });
    const { id } = await params;
    const existing = await prisma.resume.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Resume not found');
    assertOwnership(existing, ctx.user.id, 'Resume');

    if (existing.storageKey) {
      await deletePrivateObject({
        storageKey: existing.storageKey,
        storageProvider: existing.storageProvider,
      });
    }

    await prisma.resume.delete({ where: { id } });
    return apiSuccess({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}

import { readFormData, readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, AppError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { resumeSchema } from '@placepilot/backend/server/validators/career';
import { MAX_DOCUMENT_BYTES, validateUploadedDocument, putPrivateObject, deletePrivateObject } from '@placepilot/backend/lib/storage';

const uploadMetadataSchema = z.object({
  title: z.string().trim().max(140),
  targetRole: z.string().trim().max(120),
  isDefault: z.boolean(),
});

const resumeWorkspaceSelect = {
  id: true,
  title: true,
  targetRole: true,
  template: true,
  isDefault: true,
  plainText: true,
  fileName: true,
  storageKey: true,
  versions: { orderBy: { versionNumber: 'desc' }, take: 10, select: { id: true } },
  analyses: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      estimatedAtsScore: true,
      scoreBreakdown: true,
      matchedKeywords: true,
      missingKeywords: true,
      completenessIssues: true,
    },
  },
};

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'resumes-read', includeWorkspace: false });
    const workspace = new URL(request.url).searchParams.get('view') === 'workspace';
    const resumes = await prisma.resume.findMany({
      where: { userId: ctx.user.id },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
      ...(workspace ? { select: resumeWorkspaceSelect } : {
        include: {
          versions: { orderBy: { versionNumber: 'desc' }, take: 10 },
          analyses: { orderBy: { createdAt: 'desc' }, take: 3 },
          _count: { select: { applications: { where: { userId: ctx.user.id } } } },
        },
      }),
    });
    if (!workspace) return apiSuccess(resumes);
    return apiSuccess(resumes.map(({ storageKey, versions, ...resume }) => ({
      ...resume,
      hasFile: Boolean(storageKey),
      versionCount: versions.length,
    })));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'resumes-write' });
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await readFormData(request, MAX_DOCUMENT_BYTES + 64 * 1024);
      const file = formData.get('file');
      const { title, targetRole, isDefault } = uploadMetadataSchema.parse({
        title: formData.get('title') ?? '',
        targetRole: formData.get('targetRole') ?? '',
        isDefault: formData.get('isDefault') === 'true',
      });

      if (!file || typeof file.arrayBuffer !== 'function') {
        throw new AppError('A PDF or DOCX resume file is required', 400, 'FILE_REQUIRED');
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const validated = await validateUploadedDocument({
        fileName: file.name || 'resume.pdf',
        mimeType: file.type,
        buffer,
      });

      const stored = await putPrivateObject({
        userId: ctx.user.id,
        folder: 'resumes',
        cleanName: validated.cleanName,
        mimeType: file.type,
        buffer,
      });

      const created = await prisma.$transaction(async (tx) => {
        if (isDefault) {
          await tx.resume.updateMany({ where: { userId: ctx.user.id }, data: { isDefault: false } });
        }
        return tx.resume.create({
          data: {
            userId: ctx.user.id,
            title: title || validated.cleanName.replace(/\.(pdf|docx)$/i, '') || 'Resume',
            targetRole: targetRole || null,
            isDefault,
            fileName: validated.cleanName,
            mimeType: file.type,
            sizeBytes: validated.sizeBytes,
            storageKey: stored.storageKey,
            storageProvider: stored.storageProvider,
            versions: {
              create: {
                versionNumber: 1,
                label: 'Initial Upload',
                storageKey: stored.storageKey,
              },
            },
          },
        });
      }).catch(async (error) => {
        await deletePrivateObject(stored).catch(() => {});
        throw error;
      });

      return apiSuccess(created, undefined, 201);
    }

    const input = resumeSchema.parse(await readJson(request));
    const created = await prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.resume.updateMany({ where: { userId: ctx.user.id }, data: { isDefault: false } });
      }
      return tx.resume.create({
        data: {
          userId: ctx.user.id,
          title: input.title,
          targetRole: input.targetRole || null,
          template: input.template,
          isDefault: input.isDefault,
          structuredData: input.structuredData || null,
          plainText: input.plainText || null,
          versions: {
            create: {
              versionNumber: 1,
              label: 'v1 Draft',
              structuredData: input.structuredData || null,
              plainText: input.plainText || null,
            },
          },
        },
      });
    });

    return apiSuccess(created, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

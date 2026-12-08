import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError, AppError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { resumeSchema } from '@/server/validators/career';
import { validateUploadedDocument, putPrivateObject } from '@/lib/storage';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'resumes-read' });
    const resumes = await prisma.resume.findMany({
      where: { userId: ctx.user.id },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
      include: {
        versions: { orderBy: { versionNumber: 'desc' }, take: 10 },
        analyses: { orderBy: { createdAt: 'desc' }, take: 3 },
        _count: { select: { applications: true } },
      },
    });
    return apiSuccess(resumes);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'resumes-write' });
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      const title = String(formData.get('title') || '').trim();
      const targetRole = String(formData.get('targetRole') || '').trim() || null;
      const isDefault = formData.get('isDefault') === 'true';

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
            title: title || validated.cleanName.replace(/\.(pdf|docx)$/i, ''),
            targetRole,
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
      });

      return apiSuccess(created, undefined, 201);
    }

    const input = resumeSchema.parse(await request.json());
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

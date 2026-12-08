import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError, AppError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { opportunityImportSchema } from '@/server/validators/career';
import { resolveAndVerifyPublicUrl } from '@/utils/url-safety';
import { hashSha256 } from '@/lib/encryption';

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'opps-import' });
    const input = opportunityImportSchema.parse(await request.json());

    let verifiedUrl = null;
    if (input.sourceUrl) {
      const urlCheck = await resolveAndVerifyPublicUrl(input.sourceUrl);
      if (!urlCheck.valid) {
        throw new AppError(`Unsafe or invalid job URL: ${urlCheck.reason}`, 400, 'UNSAFE_EXTERNAL_URL');
      }
      verifiedUrl = urlCheck.url;
    }

    const dedupeBasis = verifiedUrl
      ? verifiedUrl.toLowerCase()
      : `${input.companyName.toLowerCase()}|${input.title.toLowerCase()}|${(input.location || '').toLowerCase()}`;
    const dedupeKey = `opp-${hashSha256(dedupeBasis).slice(0, 24)}`;

    const existing = await prisma.jobOpportunity.findUnique({ where: { dedupeKey } });
    if (existing) {
      return apiSuccess({
        opportunity: existing,
        duplicateDetected: true,
        message: `Matched existing verified listing from ${existing.source}.`,
      });
    }

    const created = await prisma.jobOpportunity.create({
      data: {
        companyName: input.companyName,
        title: input.title,
        description: input.description || null,
        source: input.source,
        sourceUrl: verifiedUrl,
        dedupeKey,
        employmentType: input.employmentType,
        category: input.category,
        workMode: input.workMode,
        location: input.location || null,
        experienceLevel: input.experienceLevel || null,
        salaryMin: input.salaryMin ?? null,
        salaryMax: input.salaryMax ?? null,
        salaryCurrency: input.salaryCurrency,
        requiredSkills: input.requiredSkills,
        deadline: input.deadline ? new Date(input.deadline) : null,
        lastVerifiedAt: new Date(),
        createdByUserId: ctx.user.id,
      },
    });

    return apiSuccess({ opportunity: created, duplicateDetected: false }, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

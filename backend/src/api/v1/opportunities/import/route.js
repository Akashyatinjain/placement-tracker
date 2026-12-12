import { readJson } from '@placepilot/backend/lib/request-body';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, AppError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { opportunityImportSchema } from '@placepilot/backend/server/validators/career';
import { resolveAndVerifyPublicUrl } from '@placepilot/backend/utils/url-safety';
import { hashSha256 } from '@placepilot/backend/lib/encryption';

async function reuseOpportunity(existing, userId) {
  if (existing.isActive) {
    return apiSuccess({
      opportunity: existing,
      duplicateDetected: true,
      message: 'Already in your opportunities.',
    });
  }

  const opportunity = await prisma.jobOpportunity.update({
    where: { id: existing.id, createdByUserId: userId },
    data: { isActive: true },
  });
  return apiSuccess({ opportunity, duplicateDetected: false });
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'opps-import' });
    const input = opportunityImportSchema.parse(await readJson(request));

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
    const dedupeKey = `opp-${hashSha256(`${ctx.user.id}:${dedupeBasis}`)}`;

    const existing = await prisma.jobOpportunity.findFirst({ where: {
      createdByUserId: ctx.user.id,
      OR: [{ dedupeKey }, { dedupeKey: `opp-${hashSha256(dedupeBasis).slice(0, 24)}` }],
    } });
    if (existing) {
      return await reuseOpportunity(existing, ctx.user.id);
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
        createdByUserId: ctx.user.id,
      },
    }).catch((error) => {
      if (error.code === 'P2002') return null;
      throw error;
    });
    if (!created) {
      const opportunity = await prisma.jobOpportunity.findUniqueOrThrow({ where: { dedupeKey, createdByUserId: ctx.user.id } });
      return await reuseOpportunity(opportunity, ctx.user.id);
    }

    return apiSuccess({ opportunity: created, duplicateDetected: false }, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

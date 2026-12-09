import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { analyzeResumeDocument } from '@placepilot/backend/server/services/resume-analyzer';

const analyzeBodySchema = z.object({
  jobDescription: z.string().max(15000).optional().default(''),
  targetJobTitle: z.string().max(160).optional().default(''),
});

export async function POST(request, { params }) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'resume-analyze', rateLimit: 30 });
    const { id } = await params;

    const resume = await prisma.resume.findUnique({ where: { id } });
    if (!resume) throw new NotFoundError('Resume not found');
    assertOwnership(resume, ctx.user.id, 'Resume');

    const body = analyzeBodySchema.parse(await readJson(request, { optional: true }));
    const result = await analyzeResumeDocument({
      userId: ctx.user.id,
      resume,
      jobDescription: body.jobDescription,
      targetJobTitle: body.targetJobTitle || resume.targetRole || '',
    });

    const saved = await prisma.resumeAnalysis.create({
      data: {
        resumeId: id,
        userId: ctx.user.id,
        targetJobTitle: body.targetJobTitle || resume.targetRole || null,
        estimatedAtsScore: result.estimatedAtsScore,
        scoreBreakdown: result.scoreBreakdown,
        missingKeywords: result.missingKeywords,
        matchedKeywords: result.matchedKeywords,
        suggestions: result.suggestions,
        completenessIssues: result.completenessIssues,
      },
    });

    return apiSuccess(saved, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

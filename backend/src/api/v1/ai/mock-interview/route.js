import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { generateAiResponse, getAvailableAiProvider } from '@placepilot/backend/server/integrations/ai-provider';
import { wrapUntrustedBlock } from '@placepilot/backend/utils/sanitize';

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('START'),
    targetRole: z.string().trim().min(2).max(120),
    companyFocus: z.string().trim().max(120).optional().nullable(),
    mode: z.enum(['TECHNICAL', 'HR', 'BEHAVIORAL', 'ROLE_BASED']).default('TECHNICAL'),
  }),
  z.object({
    action: z.literal('EVALUATE'),
    mockInterviewId: z.string().min(1),
    answers: z.array(
      z.object({
        question: z.string().max(1000),
        answer: z.string().max(6000),
      })
    ).min(1).max(20),
  }),
]);

const evaluationZodSchema = z.object({
  correctness: z.number().min(0).max(100),
  clarity: z.number().min(0).max(100),
  relevance: z.number().min(0).max(100),
  completeness: z.number().min(0).max(100),
  overallScore: z.number().min(0).max(100),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  followUpQuestion: z.string(),
});

function buildFallbackQuestions(targetRole, mode, companyFocus) {
  const companyTag = companyFocus ? ` (tailored for ${companyFocus})` : '';
  if (mode === 'HR' || mode === 'BEHAVIORAL') {
    return [
      `Tell me about a technically ambiguous project you owned for a ${targetRole} role${companyTag} and how you aligned stakeholders.`,
      `Describe a production bug, test failure, or team disagreement you resolved under deadline pressure.`,
      `Why are you targeting ${companyFocus || 'this engineering team'} and what problem space excites you most?`,
    ];
  }
  return [
    `For a ${targetRole} position${companyTag}: explain how you would design an idempotent REST endpoint and protect it against duplicate concurrent requests.`,
    `Walk through your approach to profiling a slow database query or UI rendering bottleneck and verifying your fix.`,
    `Compare trade-offs between strong consistency and eventual consistency in a placement notifications system.`,
  ];
}

function deterministicEvaluateAnswers(answers) {
  const avgWords =
    answers.reduce((sum, a) => sum + a.answer.trim().split(/\s+/).filter(Boolean).length, 0) /
    Math.max(1, answers.length);
  const hasExamples = answers.some((a) => /\b(example|project|built|latency|index|redis|postgres|trade-off|star)\b/i.test(a.answer));
  const clarity = Math.min(92, Math.max(45, Math.round(avgWords * 1.4)));
  const completeness = Math.min(90, Math.max(40, Math.round(avgWords * 1.2) + (hasExamples ? 15 : 0)));
  const correctness = hasExamples ? 78 : 64;
  const relevance = 80;
  const overallScore = Math.round((correctness + clarity + relevance + completeness) / 4);

  return {
    correctness,
    clarity,
    relevance,
    completeness,
    overallScore,
    strengths: hasExamples
      ? ['Included concrete technical concepts or project context in your response.']
      : ['Responded directly to the prompts with structured intent.'],
    improvements: [
      'Quantify trade-offs (latency, complexity, failure modes) and use STAR structure for behavioral prompts.',
      'Explain edge cases and verification checks explicitly.',
    ],
    followUpQuestion: 'What specific failure scenario or edge case would you test first before deploying this design?',
    disclaimer: 'Practice evaluation rubric only; does not predict employer hiring decisions.',
  };
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'ai-mock-interview', rateLimit: 25 });
    const parsed = actionSchema.parse(await readJson(request));

    if (parsed.action === 'START') {
      const questions = buildFallbackQuestions(parsed.targetRole, parsed.mode, parsed.companyFocus);
      const mock = await prisma.mockInterview.create({
        data: {
          userId: ctx.user.id,
          targetRole: parsed.targetRole,
          companyFocus: parsed.companyFocus || null,
          mode: parsed.mode,
          questions,
          status: 'IN_PROGRESS',
        },
      });
      return apiSuccess(mock, undefined, 201);
    }

    const existing = await prisma.mockInterview.findUnique({ where: { id: parsed.mockInterviewId } });
    if (!existing) throw new NotFoundError('Mock interview session not found');
    assertOwnership(existing, ctx.user.id, 'Mock interview');

    let evaluation = deterministicEvaluateAnswers(parsed.answers);
    if (getAvailableAiProvider()) {
      try {
        const aiRes = await generateAiResponse({
          userId: ctx.user.id,
          feature: 'mock-interview-eval',
          systemPrompt:
            'Evaluate mock interview answers fairly on correctness, clarity, relevance, and completeness (0-100 each). Never claim to predict hiring decisions. Return JSON.',
          userPrompt: [
            `Role: ${existing.targetRole}, Mode: ${existing.mode}`,
            wrapUntrustedBlock('qa_transcript', JSON.stringify(parsed.answers)),
          ].join('\n\n'),
          zodSchema: evaluationZodSchema,
        });
        evaluation = {
          ...aiRes.data,
          disclaimer: 'Practice evaluation only; does not predict employer hiring decisions.',
        };
      } catch {
        // Keep deterministic evaluation cleanly
      }
    }

    const updated = await prisma.mockInterview.update({
      where: { id: existing.id },
      data: {
        answers: parsed.answers,
        evaluation,
        overallScore: Math.round(evaluation.overallScore),
        status: 'COMPLETED',
      },
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

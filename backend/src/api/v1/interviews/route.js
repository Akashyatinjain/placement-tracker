import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { interviewSchema } from '@placepilot/backend/server/validators/career';
import { syncSourceCalendarEvent } from '@placepilot/backend/server/services/reminders';
import { assertOwnedReference } from '@placepilot/backend/server/policies/access';
import { INTERVIEW_QUESTION_CATEGORIES } from '@placepilot/backend/constants';

const answerPatchSchema = z.object({
  questionId: z.string().min(1),
  answerText: z.string().max(10000).optional(),
  isBookmarked: z.boolean().optional(),
  confidence: z.coerce.number().int().min(1).max(5).optional(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'interviews-read' });
    const url = new URL(request.url);
    const category = url.searchParams.get('category') || '';
    const section = z.enum(['tracker', 'questions', 'mock']).nullable().parse(url.searchParams.get('section'));

    const [interviews, questions, mockInterviews] = await Promise.all([
      (!section || section === 'tracker') ? prisma.interview.findMany({
        where: { userId: ctx.user.id },
        orderBy: { scheduledAt: 'asc' },
        include: section ? undefined : {
          application: { select: { id: true, companyName: true, jobTitle: true, userId: true } },
          rounds: { orderBy: { roundOrder: 'asc' } },
        },
      }) : [],
      (!section || section === 'questions') ? prisma.interviewQuestion.findMany({
        where: category ? { category } : {},
        orderBy: [{ category: 'asc' }, { difficulty: 'asc' }],
        include: { answers: { where: { userId: ctx.user.id } } },
      }) : [],
      (!section || section === 'mock') ? prisma.mockInterview.findMany({
        where: { userId: ctx.user.id },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }) : [],
    ]);

    const questionBank = questions.map(({ answers, ...question }) => ({
      ...question,
      userAnswer: answers[0] || null,
    }));
    if (section === 'tracker') {
      return apiSuccess({ interviews: interviews.map(({ applicationId: _applicationId, ...interview }) => interview) });
    }
    if (section === 'questions') return apiSuccess({ questionBank, categories: INTERVIEW_QUESTION_CATEGORIES });
    if (section === 'mock') return apiSuccess({ mockInterviews });

    return apiSuccess({
      interviews: interviews.map(({ application, ...interview }) => ({
        ...interview,
        applicationId: application?.userId === ctx.user.id ? application.id : null,
        application: application?.userId === ctx.user.id
          ? { id: application.id, companyName: application.companyName, jobTitle: application.jobTitle }
          : null,
      })),
      questionBank,
      categories: INTERVIEW_QUESTION_CATEGORIES,
      mockInterviews,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'interviews-write' });
    const input = interviewSchema.parse(await readJson(request));

    const created = await prisma.$transaction(async (tx) => {
      await assertOwnedReference(tx.jobApplication, input.applicationId, ctx.user.id, 'Application');
      const interview = await tx.interview.create({
        data: {
          userId: ctx.user.id,
          applicationId: input.applicationId || null,
          companyName: input.companyName,
          jobRole: input.jobRole,
          roundName: input.roundName,
          interviewType: input.interviewType,
          scheduledAt: new Date(input.scheduledAt),
          timezone: input.timezone,
          durationMinutes: input.durationMinutes,
          meetingLink: input.meetingLink || null,
          interviewerInfo: input.interviewerInfo || null,
          prepNotes: input.prepNotes || null,
          feedback: input.feedback || null,
          result: input.result,
          nextAction: input.nextAction || null,
        },
      });

      if (interview.result !== 'CANCELLED') {
        await syncSourceCalendarEvent(tx, {
          userId: ctx.user.id,
          title: `${input.companyName} — ${input.roundName}`,
          description: input.prepNotes || `${input.jobRole} (${input.interviewType})`,
          eventType: 'INTERVIEW',
          startAt: new Date(input.scheduledAt),
          endAt: new Date(new Date(input.scheduledAt).getTime() + input.durationMinutes * 60000),
          sourceEntityType: 'Interview',
          sourceEntityId: interview.id,
        }, ['7d', '3d', '1d', '1h']);
      }
      return interview;
    });

    return apiSuccess(created, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'interview-answer' });
    const body = answerPatchSchema.parse(await readJson(request));
    const saved = await prisma.interviewAnswer.upsert({
      where: { userId_questionId: { userId: ctx.user.id, questionId: body.questionId } },
      update: {
        answerText: body.answerText,
        ...(typeof body.isBookmarked === 'boolean' ? { isBookmarked: body.isBookmarked } : {}),
        ...(body.confidence ? { confidence: body.confidence } : {}),
      },
      create: {
        userId: ctx.user.id,
        questionId: body.questionId,
        answerText: body.answerText ?? '',
        isBookmarked: Boolean(body.isBookmarked),
        confidence: body.confidence ?? null,
      },
    });
    return apiSuccess(saved);
  } catch (error) {
    return handleApiError(error);
  }
}

import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, AppError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { dsaProblemSchema, dsaProgressSchema } from '@placepilot/backend/server/validators/career';
import { DSA_TOPICS } from '@placepilot/backend/constants';
import { assertOwnedReference } from '@placepilot/backend/server/policies/access';

const postActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('CREATE_PROBLEM'), data: dsaProblemSchema }),
  z.object({ action: z.literal('UPDATE_PROGRESS'), data: dsaProgressSchema }),
  z.object({
    action: z.literal('CREATE_SHEET'),
    data: z.object({
      title: z.string().trim().min(2).max(120),
      description: z.string().max(400).optional(),
      dailyTarget: z.coerce.number().int().min(1).max(30).default(3),
    }),
  }),
  z.object({
    action: z.literal('DELETE_PROBLEM'),
    data: z.object({ problemId: z.string().min(1) }),
  }),
]);

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-read' });
    const url = new URL(request.url);
    const topic = url.searchParams.get('topic') || '';
    const difficulty = url.searchParams.get('difficulty') || '';
    const statusFilter = url.searchParams.get('status') || '';

    const where = {
      OR: [{ isCurated: true }, { userId: ctx.user.id }],
    };
    if (topic) where.topic = topic;
    if (difficulty) where.difficulty = z.enum(['EASY', 'MEDIUM', 'HARD']).parse(difficulty);

    const [problems, progressList, studySheets] = await Promise.all([
      prisma.codingProblem.findMany({
        where,
        orderBy: [{ topic: 'asc' }, { difficulty: 'asc' }, { title: 'asc' }],
      }),
      prisma.problemProgress.findMany({ where: { userId: ctx.user.id } }),
      prisma.studySheet.findMany({ where: { userId: ctx.user.id }, orderBy: { createdAt: 'desc' } }),
    ]);

    const progressMap = new Map(progressList.map((p) => [p.problemId, p]));
    const items = problems
      .map((prob) => ({
        ...prob,
        progress: progressMap.get(prob.id) || {
          status: 'TODO',
          timeSpentMinutes: 0,
          attempts: 0,
          isBookmarked: false,
          solutionNotes: '',
          nextRevisionDate: null,
        },
      }))
      .filter((item) => (!statusFilter ? true : item.progress.status === statusFilter));

    const now = new Date();
    const dueForRevision = items.filter(
      (i) => i.progress.nextRevisionDate && new Date(i.progress.nextRevisionDate) <= now
    );

    const topicSummary = DSA_TOPICS.map((t) => {
      const topicItems = items.filter((i) => i.topic === t);
      const solved = topicItems.filter((i) => i.progress.status === 'SOLVED').length;
      return { topic: t, total: topicItems.length, solved };
    });

    return apiSuccess({
      topics: DSA_TOPICS,
      topicSummary,
      problems: items,
      dueForRevision,
      studySheets,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-write' });
    const parsed = postActionSchema.parse(await readJson(request));

    if (parsed.action === 'CREATE_PROBLEM') {
      await assertOwnedReference(prisma.studySheet, parsed.data.studySheetId, ctx.user.id, 'Study sheet');
      const problem = await prisma.codingProblem.create({
        data: {
          userId: ctx.user.id,
          title: parsed.data.title,
          problemUrl: parsed.data.problemUrl || null,
          platform: parsed.data.platform,
          difficulty: parsed.data.difficulty,
          topic: parsed.data.topic,
          isCurated: false,
          progress: { create: {
            userId: ctx.user.id,
            studySheetId: parsed.data.studySheetId || null,
            status: 'TODO',
          } },
        },
      });
      return apiSuccess(problem, undefined, 201);
    }

    if (parsed.action === 'CREATE_SHEET') {
      const sheet = await prisma.studySheet.create({
        data: {
          userId: ctx.user.id,
          title: parsed.data.title,
          description: parsed.data.description || null,
          dailyTarget: parsed.data.dailyTarget,
        },
      });
      return apiSuccess(sheet, undefined, 201);
    }

    if (parsed.action === 'DELETE_PROBLEM') {
      const problem = await prisma.codingProblem.findUnique({ where: { id: parsed.data.problemId } });
      if (!problem || problem.isCurated || problem.userId !== ctx.user.id) {
        throw new AppError('DSA problem not accessible', 404, 'NOT_FOUND');
      }
      await prisma.codingProblem.delete({ where: { id: problem.id } });
      return apiSuccess({ id: problem.id, deleted: true });
    }

    if (parsed.action === 'UPDATE_PROGRESS') {
      const { problemId, status, timeSpentMinutes, solutionNotes, isBookmarked, studySheetId, scheduleRevision } =
        parsed.data;
      await assertOwnedReference(prisma.studySheet, studySheetId, ctx.user.id, 'Study sheet');
      const existingProblem = await prisma.codingProblem.findUnique({ where: { id: problemId } });
      if (!existingProblem || (!existingProblem.isCurated && existingProblem.userId !== ctx.user.id)) {
        throw new AppError('DSA problem not accessible', 404, 'NOT_FOUND');
      }

      const prev = await prisma.problemProgress.findUnique({
        where: { userId_problemId: { userId: ctx.user.id, problemId } },
      });

      const statusChanged = prev ? prev.status !== status : status !== 'TODO';
      const shouldSchedule = Boolean(scheduleRevision) || (status === 'SOLVED' && prev?.status !== 'SOLVED');
      const prevInterval = prev?.revisionInterval || 1;
      const nextInterval = shouldSchedule
        ? Math.min(30, prevInterval * 2)
        : status === 'SOLVED'
          ? prevInterval
          : 1;
      const nextRevisionDate = shouldSchedule
        ? new Date(Date.now() + nextInterval * 86400000)
        : prev?.nextRevisionDate || null;

      const updated = await prisma.problemProgress.upsert({
        where: { userId_problemId: { userId: ctx.user.id, problemId } },
        update: {
          status,
          ...(typeof timeSpentMinutes === 'number' ? { timeSpentMinutes } : {}),
          ...(solutionNotes !== undefined ? { solutionNotes } : {}),
          ...(typeof isBookmarked === 'boolean' ? { isBookmarked } : {}),
          ...(studySheetId !== undefined ? { studySheetId: studySheetId || null } : {}),
          ...(statusChanged ? { attempts: { increment: 1 } } : {}),
          completedAt: status === 'SOLVED' ? prev?.completedAt || new Date() : prev?.completedAt,
          revisionInterval: nextInterval,
          nextRevisionDate,
        },
        create: {
          userId: ctx.user.id,
          problemId,
          status,
          timeSpentMinutes: timeSpentMinutes || 0,
          solutionNotes: solutionNotes || null,
          isBookmarked: Boolean(isBookmarked),
          studySheetId: studySheetId || null,
          attempts: status === 'TODO' ? 0 : 1,
          completedAt: status === 'SOLVED' ? new Date() : null,
          revisionInterval: nextInterval,
          nextRevisionDate,
        },
      });

      return apiSuccess(updated);
    }

    throw new AppError('Unsupported DSA action', 400, 'BAD_REQUEST');
  } catch (error) {
    return handleApiError(error);
  }
}

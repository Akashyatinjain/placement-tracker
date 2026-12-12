import { DSA_SOLVED_STATUSES } from '@placepilot/backend/constants';
import { ForbiddenError, NotFoundError } from '@placepilot/backend/lib/errors';
import { prisma } from '@placepilot/backend/lib/prisma';
import { assertOwnedReference } from '@placepilot/backend/server/policies/access';

const SOLVED_SET = new Set(DSA_SOLVED_STATUSES);

function enrichSheetWithProgress(sheet, progressByProblemId, dueThreshold) {
  const items = sheet.sheetProblems || [];
  let solvedCount = 0;
  let easyTotal = 0;
  let easySolved = 0;
  let mediumTotal = 0;
  let mediumSolved = 0;
  let hardTotal = 0;
  let hardSolved = 0;
  let revisionDueCount = 0;

  const problems = items.map((entry) => {
    const p = entry.problem;
    const prog = progressByProblemId.get(p.id);
    const status = prog?.status || 'TODO';
    const isSolved = SOLVED_SET.has(status);
    if (isSolved) solvedCount += 1;

    if (p.difficulty === 'EASY') {
      easyTotal += 1;
      if (isSolved) easySolved += 1;
    } else if (p.difficulty === 'HARD') {
      hardTotal += 1;
      if (isSolved) hardSolved += 1;
    } else {
      mediumTotal += 1;
      if (isSolved) mediumSolved += 1;
    }

    if (
      status === 'NEEDS_REVISION' ||
      (prog?.nextRevisionDate && new Date(prog.nextRevisionDate) <= dueThreshold)
    ) {
      revisionDueCount += 1;
    }

    return {
      problemId: p.id,
      sortOrder: entry.sortOrder,
      title: p.title,
      topic: p.topic,
      stepNumber: p.stepNumber,
      difficulty: p.difficulty,
      platform: p.platform,
      problemUrl: p.problemUrl,
      status,
      isBookmarked: Boolean(prog?.isBookmarked),
      nextRevisionDate: prog?.nextRevisionDate || null,
    };
  });

  const totalProblems = items.length;
  return {
    id: sheet.id,
    title: sheet.title,
    description: sheet.description,
    dailyTarget: sheet.dailyTarget,
    createdAt: sheet.createdAt,
    updatedAt: sheet.updatedAt,
    totalProblems,
    solvedProblems: solvedCount,
    completionPercent: totalProblems > 0 ? Math.round((solvedCount / totalProblems) * 100) : 0,
    revisionDueCount,
    difficultyBreakdown: {
      easy: { total: easyTotal, solved: easySolved },
      medium: { total: mediumTotal, solved: mediumSolved },
      hard: { total: hardTotal, solved: hardSolved },
    },
    problems,
  };
}

export async function getUserStudySheets(userId) {
  const [sheets, progressRows] = await Promise.all([
    prisma.studySheet.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        sheetProblems: {
          orderBy: [{ sortOrder: 'asc' }, { addedAt: 'asc' }],
          include: {
            problem: {
              select: {
                id: true,
                title: true,
                topic: true,
                stepNumber: true,
                difficulty: true,
                platform: true,
                problemUrl: true,
              },
            },
          },
        },
      },
    }),
    prisma.problemProgress.findMany({
      where: { userId },
      select: {
        problemId: true,
        status: true,
        isBookmarked: true,
        nextRevisionDate: true,
      },
    }),
  ]);

  const progressByProblemId = new Map(progressRows.map((p) => [p.problemId, p]));
  const dueThreshold = new Date();
  return sheets.map((sheet) => enrichSheetWithProgress(sheet, progressByProblemId, dueThreshold));
}

export async function mutateStudySheet(userId, payload) {
  switch (payload.action) {
    case 'CREATE': {
      return prisma.$transaction(async (tx) => {
        const sheet = await tx.studySheet.create({
          data: {
            userId,
            title: payload.title,
            description: payload.description || null,
            dailyTarget: payload.dailyTarget ?? 3,
          },
        });
        if (payload.problemIds?.length) {
          const validProblems = await tx.codingProblem.findMany({
            where: {
              id: { in: payload.problemIds },
              OR: [{ userId: null }, { userId }],
            },
            select: { id: true },
          });
          if (validProblems.length) {
            await tx.studySheetProblem.createMany({
              data: validProblems.map((p, idx) => ({
                studySheetId: sheet.id,
                problemId: p.id,
                sortOrder: idx + 1,
              })),
              skipDuplicates: true,
            });
          }
        }
        return sheet;
      });
    }

    case 'RENAME': {
      await assertOwnedReference(prisma.studySheet, payload.studySheetId, userId, 'Study sheet');
      return prisma.studySheet.update({
        where: { id: payload.studySheetId },
        data: {
          title: payload.title,
          ...(payload.description !== undefined ? { description: payload.description } : {}),
          ...(payload.dailyTarget !== undefined ? { dailyTarget: payload.dailyTarget } : {}),
        },
      });
    }

    case 'DUPLICATE': {
      const source = await prisma.studySheet.findUnique({
        where: { id: payload.studySheetId },
        include: {
          sheetProblems: { orderBy: { sortOrder: 'asc' }, select: { problemId: true, sortOrder: true } },
        },
      });
      if (!source || source.userId !== userId) {
        throw new NotFoundError('Study sheet not found');
      }
      return prisma.$transaction(async (tx) => {
        const copy = await tx.studySheet.create({
          data: {
            userId,
            title: payload.title || `${source.title} (Copy)`,
            description: source.description,
            dailyTarget: source.dailyTarget,
          },
        });
        if (source.sheetProblems.length) {
          await tx.studySheetProblem.createMany({
            data: source.sheetProblems.map((sp) => ({
              studySheetId: copy.id,
              problemId: sp.problemId,
              sortOrder: sp.sortOrder,
            })),
            skipDuplicates: true,
          });
        }
        return copy;
      });
    }

    case 'ADD_PROBLEM': {
      await assertOwnedReference(prisma.studySheet, payload.studySheetId, userId, 'Study sheet');
      const problem = await prisma.codingProblem.findFirst({
        where: { id: payload.problemId, OR: [{ userId: null }, { userId }] },
        select: { id: true },
      });
      if (!problem) {
        throw new NotFoundError('Problem not found');
      }
      const existingCount = await prisma.studySheetProblem.count({
        where: { studySheetId: payload.studySheetId },
      });
      return prisma.studySheetProblem.upsert({
        where: {
          studySheetId_problemId: {
            studySheetId: payload.studySheetId,
            problemId: payload.problemId,
          },
        },
        update: {},
        create: {
          studySheetId: payload.studySheetId,
          problemId: payload.problemId,
          sortOrder: existingCount + 1,
        },
      });
    }

    case 'ADD_EXTERNAL_PROBLEM': {
      await assertOwnedReference(prisma.studySheet, payload.studySheetId, userId, 'Study sheet');
      return prisma.$transaction(async (tx) => {
        const problem = await tx.codingProblem.create({
          data: {
            userId,
            title: payload.title,
            problemUrl: payload.problemUrl,
            platform: payload.platform,
            difficulty: payload.difficulty,
            topic: payload.topic,
            stepNumber: payload.stepNumber ?? null,
            isCurated: false,
          },
        });
        const existingCount = await tx.studySheetProblem.count({
          where: { studySheetId: payload.studySheetId },
        });
        const membership = await tx.studySheetProblem.create({
          data: {
            studySheetId: payload.studySheetId,
            problemId: problem.id,
            sortOrder: existingCount + 1,
          },
        });
        return { problem, membership };
      });
    }

    case 'ADD_STEP': {
      await assertOwnedReference(prisma.studySheet, payload.studySheetId, userId, 'Study sheet');
      const stepProblems = await prisma.codingProblem.findMany({
        where: { isCurated: true, stepNumber: payload.stepNumber },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (stepProblems.length === 0) return { added: 0 };
      const existingCount = await prisma.studySheetProblem.count({
        where: { studySheetId: payload.studySheetId },
      });
      const res = await prisma.studySheetProblem.createMany({
        data: stepProblems.map((p, idx) => ({
          studySheetId: payload.studySheetId,
          problemId: p.id,
          sortOrder: existingCount + idx + 1,
        })),
        skipDuplicates: true,
      });
      return { added: res.count, totalInStep: stepProblems.length };
    }

    case 'REMOVE_PROBLEM': {
      await assertOwnedReference(prisma.studySheet, payload.studySheetId, userId, 'Study sheet');
      const res = await prisma.studySheetProblem.deleteMany({
        where: {
          studySheetId: payload.studySheetId,
          problemId: payload.problemId,
        },
      });
      return { removed: res.count };
    }

    case 'DELETE': {
      const existing = await prisma.studySheet.findUnique({ where: { id: payload.studySheetId } });
      if (!existing) throw new NotFoundError('Study sheet not found');
      if (existing.userId !== userId) throw new ForbiddenError('Access denied to study sheet');
      await prisma.studySheet.delete({ where: { id: payload.studySheetId } });
      return { deleted: true, id: payload.studySheetId };
    }

    default:
      throw new NotFoundError('Unsupported study sheet action');
  }
}

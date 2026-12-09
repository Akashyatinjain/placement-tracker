import { readJson } from '@placepilot/backend/lib/request-body';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { taskSchema } from '@placepilot/backend/server/validators/career';
import { patchSchema } from '@placepilot/backend/server/validators/common';
import { z } from 'zod';

const updateTaskSchema = patchSchema(taskSchema).extend({ id: z.string().min(1) });

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'tasks-read' });
    const tasks = await prisma.task.findMany({
      where: { userId: ctx.user.id },
      orderBy: [{ isCompleted: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
    });
    return apiSuccess(tasks);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'tasks-write' });
    const input = taskSchema.parse(await readJson(request));
    const task = await prisma.task.create({
      data: {
        userId: ctx.user.id,
        title: input.title,
        category: input.category,
        priority: input.priority,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        isDailyGoal: input.isDailyGoal,
        isCompleted: input.isCompleted ?? false,
        completedAt: input.isCompleted ? new Date() : null,
      },
    });
    return apiSuccess(task, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'tasks-patch' });
    const { id, ...input } = updateTaskSchema.parse(await readJson(request));
    const existing = await prisma.task.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Task not found');
    assertOwnership(existing, ctx.user.id, 'Task');

    const updated = await prisma.task.update({
      where: { id },
      data: {
        ...input,
        dueDate: input.dueDate ? new Date(input.dueDate) : input.dueDate,
        completedAt: input.isCompleted === true ? existing.completedAt || new Date() : input.isCompleted === false ? null : undefined,
      },
    });
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'tasks-del' });
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const existing = await prisma.task.findUnique({ where: { id: id || '' } });
    if (!existing) throw new NotFoundError('Task not found');
    assertOwnership(existing, ctx.user.id, 'Task');
    await prisma.task.delete({ where: { id } });
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}

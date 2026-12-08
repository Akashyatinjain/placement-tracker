import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { assertOwnership } from '@/server/policies/access';
import { taskSchema } from '@/server/validators/career';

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
    const input = taskSchema.parse(await request.json());
    const task = await prisma.task.create({
      data: {
        userId: ctx.user.id,
        title: input.title,
        category: input.category,
        priority: input.priority,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        isDailyGoal: input.isDailyGoal,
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
    const body = await request.json();
    if (!body?.id) throw new NotFoundError('Task id is required');
    const existing = await prisma.task.findUnique({ where: { id: body.id } });
    if (!existing) throw new NotFoundError('Task not found');
    assertOwnership(existing, ctx.user.id, 'Task');

    const { id, ...rest } = body;
    const input = taskSchema.partial().parse(rest);
    const updated = await prisma.task.update({
      where: { id },
      data: {
        ...input,
        dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
        completedAt: input.isCompleted === true ? new Date() : input.isCompleted === false ? null : undefined,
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

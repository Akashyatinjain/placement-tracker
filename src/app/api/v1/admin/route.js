import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { apiSuccess, handleApiError, AppError } from '@/lib/errors';
import { requireApiSession } from '@/server/services/api-context';
import { getProviderCapabilities } from '@/config/env';
import { USER_ROLES } from '@/constants';

const adminPatchSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('UPDATE_USER'),
    userId: z.string().min(1),
    role: z.enum(['STUDENT', 'COORDINATOR', 'ADMIN']).optional(),
    isSuspended: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('CREATE_INSTITUTION'),
    name: z.string().trim().min(2).max(160),
    code: z.string().trim().min(2).max(30),
    domain: z.string().trim().max(80).optional().nullable(),
    city: z.string().trim().max(80).optional().nullable(),
  }),
  z.object({
    action: z.literal('ASSIGN_COORDINATOR'),
    userId: z.string().min(1),
    institutionId: z.string().min(1),
  }),
]);

export async function GET(request) {
  try {
    await requireApiSession(request, {
      roles: [USER_ROLES.ADMIN],
      ratePrefix: 'admin-read',
    });

    const [users, institutions, auditLogs, securityEvents, opportunities] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          emailVerified: true,
          twoFactorEnabled: true,
          isSuspended: true,
          createdAt: true,
          institutionMemberships: {
            select: { institutionId: true, role: true, institution: { select: { name: true, code: true } } },
          },
        },
      }),
      prisma.institution.findMany({
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { memberships: true, drives: true } } },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { actor: { select: { name: true, email: true } } },
      }),
      prisma.securityEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.jobOpportunity.count(),
    ]);

    return apiSuccess({
      users,
      institutions,
      auditLogs,
      securityEvents,
      stats: {
        totalUsers: users.length,
        totalInstitutions: institutions.length,
        totalOpportunities: opportunities,
      },
      capabilities: getProviderCapabilities(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, {
      roles: [USER_ROLES.ADMIN],
      ratePrefix: 'admin-write',
    });
    const body = adminPatchSchema.parse(await request.json());

    if (body.action === 'UPDATE_USER') {
      if (body.userId === ctx.user.id && body.isSuspended) {
        throw new AppError('Administrators cannot suspend their own active account', 400, 'SELF_SUSPEND_FORBIDDEN');
      }
      const updated = await prisma.user.update({
        where: { id: body.userId },
        data: {
          ...(body.role ? { role: body.role } : {}),
          ...(typeof body.isSuspended === 'boolean' ? { isSuspended: body.isSuspended } : {}),
        },
        select: { id: true, name: true, email: true, role: true, isSuspended: true },
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.user.id,
          action: 'ADMIN_USER_UPDATED',
          entityType: 'User',
          entityId: body.userId,
          details: { role: body.role, isSuspended: body.isSuspended },
        },
      });
      return apiSuccess(updated);
    }

    if (body.action === 'CREATE_INSTITUTION') {
      const inst = await prisma.institution.create({
        data: {
          name: body.name,
          code: body.code.toUpperCase(),
          domain: body.domain || null,
          city: body.city || null,
          isVerified: true,
        },
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.user.id,
          action: 'INSTITUTION_CREATED',
          entityType: 'Institution',
          entityId: inst.id,
          details: { code: inst.code },
        },
      });
      return apiSuccess(inst, undefined, 201);
    }

    if (body.action === 'ASSIGN_COORDINATOR') {
      await prisma.user.update({ where: { id: body.userId }, data: { role: USER_ROLES.COORDINATOR } });
      const membership = await prisma.institutionMembership.upsert({
        where: { userId_institutionId: { userId: body.userId, institutionId: body.institutionId } },
        update: { role: USER_ROLES.COORDINATOR, isAuthorized: true },
        create: {
          userId: body.userId,
          institutionId: body.institutionId,
          role: USER_ROLES.COORDINATOR,
          isAuthorized: true,
        },
      });
      await prisma.auditLog.create({
        data: {
          actorId: ctx.user.id,
          action: 'COORDINATOR_ASSIGNED',
          entityType: 'InstitutionMembership',
          entityId: membership.id,
          details: { userId: body.userId, institutionId: body.institutionId },
        },
      });
      return apiSuccess(membership);
    }

    throw new AppError('Unsupported admin action', 400, 'BAD_REQUEST');
  } catch (error) {
    return handleApiError(error);
  }
}

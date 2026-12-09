import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, AppError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { getProviderCapabilities } from '@placepilot/backend/config/env';
import { USER_ROLES } from '@placepilot/backend/constants';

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
    domain: z.string().trim().max(80).regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i).or(z.literal('')).optional().nullable(),
    city: z.string().trim().max(80).optional().nullable(),
  }),
  z.object({
    action: z.literal('ASSIGN_COORDINATOR'),
    userId: z.string().min(1),
    institutionId: z.string().min(1),
  }),
  z.object({
    action: z.literal('UPDATE_STUDENT_MEMBERSHIP'),
    membershipId: z.string().min(1),
    isAuthorized: z.boolean(),
  }),
]);

export async function GET(request) {
  try {
    await requireApiSession(request, {
      roles: [USER_ROLES.ADMIN],
      ratePrefix: 'admin-read',
    });

    const [users, institutions, auditLogs, securityEvents, opportunities, totalUsers] = await Promise.all([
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
            select: { id: true, institutionId: true, role: true, isAuthorized: true, institution: { select: { name: true, code: true } } },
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
      prisma.user.count(),
    ]);

    return apiSuccess({
      users,
      institutions,
      auditLogs,
      securityEvents,
      stats: {
        totalUsers,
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
    const body = adminPatchSchema.parse(await readJson(request));

    if (body.action === 'UPDATE_USER') {
      if (body.userId === ctx.user.id && (body.isSuspended || (body.role && body.role !== USER_ROLES.ADMIN))) {
        throw new AppError('Administrators cannot suspend or demote their own account', 400, 'SELF_UPDATE_FORBIDDEN');
      }
      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: body.userId },
          data: { role: body.role, isSuspended: body.isSuspended },
          select: { id: true, name: true, email: true, role: true, isSuspended: true },
        });
        if (body.userId !== ctx.user.id && (body.role || body.isSuspended !== undefined)) {
          await tx.session.deleteMany({ where: { userId: user.id } });
        }
        await tx.auditLog.create({ data: {
          actorId: ctx.user.id, action: 'ADMIN_USER_UPDATED', entityType: 'User', entityId: user.id,
          details: { role: user.role, isSuspended: user.isSuspended },
        } });
        return user;
      });
      return apiSuccess(updated);
    }

    if (body.action === 'CREATE_INSTITUTION') {
      const inst = await prisma.institution.create({
        data: {
          name: body.name,
          code: body.code.toUpperCase(),
          domain: body.domain?.toLowerCase() || null,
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
      const membership = await prisma.$transaction(async (tx) => {
        const user = await tx.user.findUniqueOrThrow({ where: { id: body.userId }, select: { role: true } });
        if (user.role === USER_ROLES.STUDENT) {
          await tx.user.update({ where: { id: body.userId }, data: { role: USER_ROLES.COORDINATOR } });
          await tx.session.deleteMany({ where: { userId: body.userId } });
        }
        const { userId, institutionId } = body;
        const role = USER_ROLES.COORDINATOR;
        const row = await tx.institutionMembership.upsert({
          where: { userId_institutionId: { userId, institutionId } },
          update: { role, isAuthorized: true },
          create: { userId, institutionId, role, isAuthorized: true },
        });
        await tx.auditLog.create({ data: {
          actorId: ctx.user.id, action: 'COORDINATOR_ASSIGNED', entityType: 'InstitutionMembership',
          entityId: row.id, details: { userId, institutionId },
        } });
        return row;
      });
      return apiSuccess(membership);
    }

    if (body.action === 'UPDATE_STUDENT_MEMBERSHIP') {
      const membership = await prisma.$transaction(async (tx) => {
        const row = await tx.institutionMembership.update({
          where: { id: body.membershipId, role: USER_ROLES.STUDENT },
          data: { isAuthorized: body.isAuthorized },
        });
        await tx.auditLog.create({ data: {
          actorId: ctx.user.id, action: 'STUDENT_MEMBERSHIP_UPDATED', entityType: 'InstitutionMembership',
          entityId: row.id, details: { isAuthorized: row.isAuthorized },
        } });
        return row;
      });
      return apiSuccess(membership);
    }

    throw new AppError('Unsupported admin action', 400, 'BAD_REQUEST');
  } catch (error) {
    return handleApiError(error);
  }
}

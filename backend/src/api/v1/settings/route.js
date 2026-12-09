import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { deletePrivateObject } from '@placepilot/backend/lib/storage';

const settingsPatchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  locale: z.string().trim().min(2).max(20).optional(),
  currency: z.string().trim().min(3).max(5).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  aiDataConsent: z.boolean().optional(),
  dashboardWidgets: z.record(z.string(), z.boolean()).optional(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'settings-read' });
    const url = new URL(request.url);

    if (url.searchParams.get('export') === 'json') {
      const [
        profile,
        skills,
        applications,
        interviews,
        offers,
        resumes,
        codingProfiles,
        contacts,
        tasks,
        preferences,
      ] = await Promise.all([
        prisma.studentProfile.findUnique({ where: { userId: ctx.user.id } }),
        prisma.userSkill.findMany({ where: { userId: ctx.user.id } }),
        prisma.jobApplication.findMany({ where: { userId: ctx.user.id }, include: { statusHistory: true, notes: true } }),
        prisma.interview.findMany({ where: { userId: ctx.user.id } }),
        prisma.jobOffer.findMany({ where: { userId: ctx.user.id } }),
        prisma.resume.findMany({ where: { userId: ctx.user.id }, select: { id: true, title: true, targetRole: true, template: true, structuredData: true, createdAt: true } }),
        prisma.codingProfile.findMany({ where: { userId: ctx.user.id }, include: { statistics: true } }),
        prisma.recruiterContact.findMany({ where: { userId: ctx.user.id } }),
        prisma.task.findMany({ where: { userId: ctx.user.id } }),
        prisma.userPreference.findUnique({ where: { userId: ctx.user.id } }),
      ]);

      const exportBundle = {
        exportedAt: new Date().toISOString(),
        account: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email, role: ctx.user.role },
        preferences,
        profile,
        skills,
        applications,
        interviews,
        offers,
        resumes,
        codingProfiles,
        recruiterContacts: contacts,
        tasks,
      };

      return new NextResponse(JSON.stringify(exportBundle, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="placepilot-account-export.json"',
          'Cache-Control': 'no-store',
        },
      });
    }

    const preference = await prisma.userPreference.findUnique({ where: { userId: ctx.user.id } });
    return apiSuccess({
      user: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email, role: ctx.user.role, twoFactorEnabled: ctx.user.twoFactorEnabled },
      preference,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'settings-write' });
    const body = settingsPatchSchema.parse(await readJson(request));

    if (body.name) {
      await prisma.user.update({ where: { id: ctx.user.id }, data: { name: body.name } });
    }

    const pref = await prisma.userPreference.upsert({
      where: { userId: ctx.user.id },
      update: {
        ...(body.timezone ? { timezone: body.timezone } : {}),
        ...(body.locale ? { locale: body.locale } : {}),
        ...(body.currency ? { currency: body.currency } : {}),
        ...(body.theme ? { theme: body.theme } : {}),
        ...(typeof body.aiDataConsent === 'boolean' ? { aiDataConsent: body.aiDataConsent } : {}),
        ...(body.dashboardWidgets ? { dashboardWidgets: body.dashboardWidgets } : {}),
      },
      create: {
        userId: ctx.user.id,
        timezone: body.timezone || 'Asia/Kolkata',
        locale: body.locale || 'en-IN',
        currency: body.currency || 'INR',
        theme: body.theme || 'system',
        aiDataConsent: Boolean(body.aiDataConsent),
        dashboardWidgets: body.dashboardWidgets || undefined,
      },
    });

    return apiSuccess({ preference: pref });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request) {
  try {
    const ctx = await requireApiSession(request, {
      ratePrefix: 'account-delete',
      recentAuthMinutes: 15,
    });

    const resumes = await prisma.resume.findMany({
      where: { userId: ctx.user.id, storageKey: { not: null } },
      select: { storageKey: true, storageProvider: true },
    });

    for (const r of resumes) {
      await deletePrivateObject({ storageKey: r.storageKey, storageProvider: r.storageProvider });
    }

    await prisma.$transaction([
      prisma.auditLog.create({
        data: { action: 'ACCOUNT_SELF_DELETED', entityType: 'User', entityId: ctx.user.id },
      }),
      prisma.jobOpportunity.deleteMany({ where: { createdByUserId: ctx.user.id } }),
      prisma.codingProblem.deleteMany({ where: { userId: ctx.user.id, isCurated: false } }),
      prisma.user.delete({ where: { id: ctx.user.id } }),
    ]);
    return apiSuccess({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse } from 'next/server';
import { prisma } from '@placepilot/backend/lib/prisma';
import { ForbiddenError, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertInstitutionCoordinator } from '@placepilot/backend/server/policies/access';
import { escapeCsvCell } from '@placepilot/backend/utils/sanitize';
import { USER_ROLES } from '@placepilot/backend/constants';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, {
      roles: [USER_ROLES.COORDINATOR, USER_ROLES.ADMIN],
      ratePrefix: 'placements-export',
    });
    const url = new URL(request.url);
    let institutionId = url.searchParams.get('institutionId');

    if (!institutionId && ctx.user.role === USER_ROLES.COORDINATOR) {
      const m = await prisma.institutionMembership.findFirst({
        where: { userId: ctx.user.id, role: USER_ROLES.COORDINATOR, isAuthorized: true },
      });
      if (!m) throw new ForbiddenError('You are not an authorized placement coordinator for any institution');
      institutionId = m.institutionId;
    }

    if (institutionId) {
      await assertInstitutionCoordinator(prisma, ctx, institutionId);
    }

    const drives = await prisma.placementDrive.findMany({
      where: institutionId ? { institutionId } : {},
      include: {
        registrations: {
          include: {
            user: {
              select: {
                name: true,
                studentProfile: { select: { department: true, graduationYear: true, currentCgpa: true } },
              },
            },
          },
        },
      },
    });

    const headers = ['Company', 'Role', 'StudentName', 'Department', 'GradYear', 'CGPA', 'RegistrationStatus', 'Stage'];
    const rows = [];
    for (const d of drives) {
      for (const r of d.registrations) {
        rows.push([
          d.companyName,
          d.jobRole,
          r.user.name,
          r.user.studentProfile?.department || '',
          r.user.studentProfile?.graduationYear || '',
          r.user.studentProfile?.currentCgpa ? Number(r.user.studentProfile.currentCgpa) : '',
          r.status,
          r.currentStage || '',
        ]);
      }
    }

    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="institutional-placement-report.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

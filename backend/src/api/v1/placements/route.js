import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, AppError, ForbiddenError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { assertInstitutionCoordinator, evaluateDriveEligibility } from '@placepilot/backend/server/policies/access';
import { placementDriveSchema } from '@placepilot/backend/server/validators/career';
import { dispatchNotification } from '@placepilot/backend/server/services/notifications';
import { USER_ROLES } from '@placepilot/backend/constants';

const registerSchema = z.object({
  action: z.literal('REGISTER'),
  driveId: z.string().min(1),
});

const updateRegSchema = z.object({
  registrationId: z.string().min(1),
  status: z.enum(['REGISTERED', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEWING', 'SELECTED', 'REJECTED', 'WITHDRAWN']),
  currentStage: z.string().max(120).optional(),
  remarks: z.string().max(500).optional(),
});

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'placements-read' });
    const memberships = await prisma.institutionMembership.findMany({
      where: { userId: ctx.user.id, isAuthorized: true },
      include: { institution: true },
    });
    const instIds = memberships.map((m) => m.institutionId);
    const coordinatedIds = memberships.filter((m) => m.role === USER_ROLES.COORDINATOR).map((m) => m.institutionId);

    const isAdmin = ctx.user.role === USER_ROLES.ADMIN;
    const isCoord = ctx.user.role === USER_ROLES.COORDINATOR;

    const managedWhere = isAdmin ? {} : { institutionId: { in: isCoord ? coordinatedIds : [] } };
    const driveWhere = isAdmin ? {} : {
      OR: [managedWhere, { institutionId: { in: instIds }, isPublished: true }],
    };

    const [drives, studentProfile, myRegistrations] = await Promise.all([
      prisma.placementDrive.findMany({
        where: driveWhere,
        orderBy: { registrationDeadline: 'asc' },
        include: {
          institution: { select: { id: true, name: true, code: true } },
          _count: { select: { registrations: true } },
          ...(isCoord || isAdmin
            ? {
                registrations: {
                  ...(isAdmin ? {} : { where: { drive: managedWhere } }),
                  select: {
                    id: true,
                    status: true,
                    eligibilityStatus: true,
                    currentStage: true,
                    registeredAt: true,
                    user: {
                      select: {
                        id: true,
                        name: true,
                        email: true,
                        // Explicitly EXCLUDE private resumes, personal notes, OAuth tokens
                        studentProfile: {
                          select: {
                            department: true,
                            graduationYear: true,
                            currentCgpa: true,
                            activeBacklogs: true,
                          },
                        },
                      },
                    },
                  },
                },
              }
            : {}),
        },
      }),
      prisma.studentProfile.findUnique({ where: { userId: ctx.user.id } }),
      prisma.placementRegistration.findMany({ where: { userId: ctx.user.id } }),
    ]);

    const regMap = new Map(myRegistrations.map((r) => [r.driveId, r]));
    const now = new Date();
    const enrichedDrives = drives.map((d) => ({
      ...d,
      registrationOpen: d.isPublished && d.registrationDeadline > now,
      eligibility: evaluateDriveEligibility(d, studentProfile),
      myRegistration: regMap.get(d.id) || null,
    }));

    return apiSuccess({
      memberships,
      drives: enrichedDrives,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'placements-write' });
    const raw = await readJson(request);

    if (raw?.action === 'REGISTER') {
      const { driveId } = registerSchema.parse(raw);
      const drive = await prisma.placementDrive.findUnique({ where: { id: driveId } });
      if (!drive || !drive.isPublished) throw new NotFoundError('Placement drive not found');

      // Enforce institution isolation
      const membership = await prisma.institutionMembership.findFirst({
        where: { userId: ctx.user.id, institutionId: drive.institutionId, isAuthorized: true },
      });
      if (!membership && ctx.user.role !== USER_ROLES.ADMIN) {
        throw new ForbiddenError('You can only register for drives hosted by your authorized institution');
      }

      if (new Date(drive.registrationDeadline) < new Date()) {
        throw new AppError('Registration deadline for this drive has passed', 400, 'DEADLINE_PASSED');
      }

      const profile = await prisma.studentProfile.findUnique({ where: { userId: ctx.user.id } });
      const eligibility = evaluateDriveEligibility(drive, profile);
      if (eligibility.status !== 'ELIGIBLE') {
        throw new AppError(eligibility.summary, 400, `DRIVE_${eligibility.status}`);
      }

      const reg = await prisma.placementRegistration.upsert({
        where: { driveId_userId: { driveId, userId: ctx.user.id } },
      update: {},
        create: {
          driveId,
          userId: ctx.user.id,
          status: 'REGISTERED',
          eligibilityStatus: 'ELIGIBLE',
          currentStage: 'Registered',
        },
      });
      return apiSuccess(reg, undefined, 201);
    }

    // Creating a placement drive requires Coordinator or Admin role + authorized institution
    const input = placementDriveSchema.parse(raw);
    await assertInstitutionCoordinator(prisma, ctx, input.institutionId);

    const drive = await prisma.placementDrive.create({
      data: {
        ...input,
        createdByUserId: ctx.user.id,
        applicationLink: input.applicationLink || null,
        registrationDeadline: new Date(input.registrationDeadline),
      },
    });

    // Notify eligible students in the same institution
    if (drive.isPublished) {
      const students = await prisma.institutionMembership.findMany({
        where: { institutionId: drive.institutionId, role: USER_ROLES.STUDENT, isAuthorized: true },
        select: { userId: true },
      });
      for (const s of students.slice(0, 50)) {
        await dispatchNotification({
          userId: s.userId,
          category: 'PLACEMENT_ANNOUNCEMENT',
          title: `New Campus Drive: ${drive.companyName} — ${drive.jobRole}`,
          body: `Registration closes on ${drive.registrationDeadline.toLocaleDateString()}. Check your eligibility on Campus Placements.`,
          linkUrl: '/placements',
          dedupeKey: `drive-announce:${drive.id}:${s.userId}`,
        });
      }
    }

    return apiSuccess(drive, undefined, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request) {
  try {
    const ctx = await requireApiSession(request, {
      roles: [USER_ROLES.COORDINATOR, USER_ROLES.ADMIN],
      ratePrefix: 'placements-coord-update',
    });
    const input = updateRegSchema.parse(await readJson(request));
    const reg = await prisma.placementRegistration.findUnique({
      where: { id: input.registrationId },
      include: { drive: true },
    });
    if (!reg) throw new NotFoundError('Registration not found');

    await assertInstitutionCoordinator(prisma, ctx, reg.drive.institutionId);

    const updated = await prisma.placementRegistration.update({
      where: { id: reg.id },
      data: {
        status: input.status,
        currentStage: input.currentStage || input.status,
        remarks: input.remarks || null,
      },
    });

    await dispatchNotification({
      userId: reg.userId,
      category: 'PLACEMENT_ANNOUNCEMENT',
      title: `${reg.drive.companyName} Campus Drive Update`,
      body: `Your registration status is now ${input.status}${input.currentStage ? ` (${input.currentStage})` : ''}.`,
      linkUrl: '/placements',
    });

    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

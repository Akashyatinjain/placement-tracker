import { readJson } from '@placepilot/backend/lib/request-body';
import { prisma } from '@placepilot/backend/lib/prisma';
import { apiSuccess, handleApiError, NotFoundError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { onboardingSchema } from '@placepilot/backend/server/validators/onboarding';

function computeProfileCompletion(data) {
  const fields = [
    data.fullName,
    data.college,
    data.degree,
    data.department,
    data.graduationYear,
    data.currentCgpa,
    data.skills?.length > 0,
    data.programmingLanguages?.length > 0,
    data.preferredRoles?.length > 0,
    data.preferredLocations?.length > 0,
    data.linkedinUrl || data.githubUrl,
  ];
  const filled = fields.filter(Boolean).length;
  return Math.round((filled / fields.length) * 100);
}

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'onboarding-read' });
    const [profile, skills, careerPreference, userPreference, institutions] = await Promise.all([
      prisma.studentProfile.findUnique({ where: { userId: ctx.user.id } }),
      prisma.userSkill.findMany({ where: { userId: ctx.user.id }, orderBy: { name: 'asc' } }),
      prisma.careerPreference.findUnique({ where: { userId: ctx.user.id } }),
      prisma.userPreference.findUnique({ where: { userId: ctx.user.id } }),
      prisma.institution.findMany({
        where: { isVerified: true },
        select: { id: true, name: true, code: true, city: true },
      }),
    ]);

    return apiSuccess({
      user: {
        id: ctx.user.id,
        name: ctx.user.name,
        email: ctx.user.email,
        image: ctx.user.image,
        onboardingCompleted: ctx.user.onboardingCompleted,
      },
      profile,
      skills: skills.map((s) => s.name),
      careerPreference,
      userPreference,
      institutions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'onboarding-write' });
    const raw = await readJson(request);
    const input = onboardingSchema.parse(raw);
    const completionPercent = computeProfileCompletion(input);

    const membershipStatus = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: ctx.user.id },
        data: {
          name: input.fullName,
          ...(input.image !== undefined ? { image: input.image || null } : {}),
          onboardingCompleted: true,
        },
      });

      await tx.studentProfile.upsert({
        where: { userId: ctx.user.id },
        update: {
          fullName: input.fullName,
          college: input.college || null,
          degree: input.degree || null,
          department: input.department || null,
          academicYear: input.academicYear || null,
          graduationYear: input.graduationYear ?? null,
          currentCgpa: input.currentCgpa ?? null,
          activeBacklogs: input.activeBacklogs ?? 0,
          programmingLanguages: input.programmingLanguages,
          internshipExperience: input.internshipExperience || null,
          linkedinUrl: input.linkedinUrl || null,
          githubUrl: input.githubUrl || null,
          portfolioUrl: input.portfolioUrl || null,
          completionPercent,
        },
        create: {
          userId: ctx.user.id,
          fullName: input.fullName,
          college: input.college || null,
          degree: input.degree || null,
          department: input.department || null,
          academicYear: input.academicYear || null,
          graduationYear: input.graduationYear ?? null,
          currentCgpa: input.currentCgpa ?? null,
          activeBacklogs: input.activeBacklogs ?? 0,
          programmingLanguages: input.programmingLanguages,
          internshipExperience: input.internshipExperience || null,
          linkedinUrl: input.linkedinUrl || null,
          githubUrl: input.githubUrl || null,
          portfolioUrl: input.portfolioUrl || null,
          completionPercent,
        },
      });

      await tx.userSkill.deleteMany({ where: { userId: ctx.user.id } });
      if (input.skills.length > 0) {
        await tx.userSkill.createMany({
          data: Array.from(new Set(input.skills)).map((name) => ({
            userId: ctx.user.id,
            name,
            category: 'Technical',
            proficiency: 3,
          })),
          skipDuplicates: true,
        });
      }

      await tx.careerPreference.upsert({
        where: { userId: ctx.user.id },
        update: {
          preferredRoles: input.preferredRoles,
          preferredLocations: input.preferredLocations,
          careerInterests: input.careerInterests,
          targetCompanies: input.targetCompanies,
          expectedCtc: input.expectedCtc ?? null,
          expectedCurrency: input.expectedCurrency,
          workModes: input.workModes,
          openToOnCampus: input.openToOnCampus,
          openToOffCampus: input.openToOffCampus,
        },
        create: {
          userId: ctx.user.id,
          preferredRoles: input.preferredRoles,
          preferredLocations: input.preferredLocations,
          careerInterests: input.careerInterests,
          targetCompanies: input.targetCompanies,
          expectedCtc: input.expectedCtc ?? null,
          expectedCurrency: input.expectedCurrency,
          workModes: input.workModes,
          openToOnCampus: input.openToOnCampus,
          openToOffCampus: input.openToOffCampus,
        },
      });

      await tx.userPreference.upsert({
        where: { userId: ctx.user.id },
        update: {
          timezone: input.timezone,
          locale: input.locale,
          currency: input.currency,
        },
        create: {
          userId: ctx.user.id,
          timezone: input.timezone,
          locale: input.locale,
          currency: input.currency,
        },
      });

      if (input.institutionCode) {
        const inst = await tx.institution.findUnique({
          where: { code: input.institutionCode.toUpperCase(), isVerified: true },
          select: { id: true, domain: true },
        });
        if (!inst) throw new NotFoundError('Verified institution not found');
        const emailDomain = ctx.user.email.split('@').at(-1)?.toLowerCase();
        const membership = await tx.institutionMembership.upsert({
          where: { userId_institutionId: { userId: ctx.user.id, institutionId: inst.id } },
          update: { department: input.department || null },
          create: {
            userId: ctx.user.id,
            institutionId: inst.id,
            role: 'STUDENT',
            department: input.department || null,
            isAuthorized: Boolean(ctx.user.emailVerified && inst.domain && emailDomain === inst.domain.toLowerCase()),
          },
        });
        return membership.isAuthorized ? 'AUTHORIZED' : 'PENDING';
      }
      return null;
    });

    return apiSuccess({ completed: true, completionPercent, membershipStatus });
  } catch (error) {
    return handleApiError(error);
  }
}

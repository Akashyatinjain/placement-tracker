import { requirePageSession } from '@placepilot/backend/lib/session';
import { prisma } from '@placepilot/backend/lib/prisma';
import { OnboardingWizard } from '@/features/onboarding/onboarding-wizard';

export const metadata = {
  title: 'Onboarding',
};

export default async function OnboardingPage() {
  const ctx = await requirePageSession();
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

  const initialData = {
    user: {
      id: ctx.user.id,
      name: ctx.user.name,
      email: ctx.user.email,
    },
    profile: profile ? { ...profile, currentCgpa: profile.currentCgpa ? Number(profile.currentCgpa) : null } : null,
    skills: skills.map((s) => s.name),
    careerPreference: careerPreference
      ? { ...careerPreference, expectedCtc: careerPreference.expectedCtc ? Number(careerPreference.expectedCtc) : null }
      : null,
    userPreference,
    institutions,
  };

  return <OnboardingWizard initialData={initialData} />;
}

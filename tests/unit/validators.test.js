import { describe, it, expect } from 'vitest';
import { createApplicationSchema, changeApplicationStatusSchema } from '@/server/validators/applications';
import { onboardingSchema } from '@/server/validators/onboarding';
import { offerSchema, placementDriveSchema } from '@/server/validators/career';

describe('Domain Input Validators (Zod)', () => {
  it('validates a complete job application payload', () => {
    const res = createApplicationSchema.safeParse({
      companyName: 'Atlassian',
      jobTitle: 'Software Engineer',
      status: 'APPLIED',
      priority: 'HIGH',
      salaryAmount: 2400000,
      requiredSkills: ['Java', 'React'],
    });
    expect(res.success).toBe(true);
  });

  it('rejects empty companyName or invalid application status', () => {
    const res = createApplicationSchema.safeParse({
      companyName: '',
      jobTitle: 'SWE',
      status: 'INVALID_STATUS',
    });
    expect(res.success).toBe(false);
  });

  it('validates application status transition payload', () => {
    expect(changeApplicationStatusSchema.safeParse({ status: 'TECHNICAL_INTERVIEW', note: 'Round 1' }).success).toBe(true);
    expect(changeApplicationStatusSchema.safeParse({ status: 'BOGUS' }).success).toBe(false);
  });

  it('applies Asia/Kolkata and INR defaults during student onboarding', () => {
    const res = onboardingSchema.parse({ fullName: 'Aarav Sharma' });
    expect(res.timezone).toBe('Asia/Kolkata');
    expect(res.currency).toBe('INR');
    expect(res.locale).toBe('en-IN');
  });

  it('rejects negative offer compensation values', () => {
    const res = offerSchema.safeParse({
      companyName: 'TestCorp',
      role: 'SDE',
      annualCtc: -100,
      fixedSalary: 1000000,
    });
    expect(res.success).toBe(false);
  });

  it('validates campus placement drive schema', () => {
    const res = placementDriveSchema.safeParse({
      institutionId: 'inst-1',
      companyName: 'Razorpay',
      jobRole: 'Backend Engineer',
      eligibleBranches: ['CSE'],
      eligibleGradYears: [2027],
      minCgpa: 7.5,
      registrationDeadline: new Date().toISOString(),
    });
    expect(res.success).toBe(true);
  });
});

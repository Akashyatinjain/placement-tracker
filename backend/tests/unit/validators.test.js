import { describe, it, expect } from 'vitest';
import { createApplicationSchema, changeApplicationStatusSchema, updateApplicationSchema } from '@placepilot/backend/server/validators/applications';
import { onboardingSchema } from '@placepilot/backend/server/validators/onboarding';
import { offerSchema, placementDriveSchema } from '@placepilot/backend/server/validators/career';
import { patchSchema } from '@placepilot/backend/server/validators/common';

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

  it('only returns submitted fields for partial updates', () => {
    expect(updateApplicationSchema.parse({ notesSummary: 'Interview notes', deadline: null }))
      .toEqual({ notesSummary: 'Interview notes', deadline: null });
    expect(patchSchema(offerSchema).parse({ decisionStatus: 'ACCEPTED' })).toEqual({ decisionStatus: 'ACCEPTED' });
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

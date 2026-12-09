import { z } from 'zod';
import { CODING_PLATFORMS, REFERRAL_STATUSES } from '@placepilot/backend/constants';
import { httpUrl } from '@placepilot/backend/server/validators/common';

const platformEnum = z.enum(CODING_PLATFORMS.map((p) => p.id));

export const opportunityImportSchema = z.object({
  companyName: z.string().trim().min(1).max(140),
  title: z.string().trim().min(1).max(160),
  description: z.string().max(25000).optional().nullable(),
  source: z.string().trim().max(80).default('Manual'),
  sourceUrl: httpUrl.optional().or(z.literal('')).nullable(),
  employmentType: z.enum(['FULL_TIME', 'INTERNSHIP', 'CONTRACT', 'PART_TIME']).default('FULL_TIME'),
  category: z.enum(['ON_CAMPUS', 'OFF_CAMPUS']).default('OFF_CAMPUS'),
  workMode: z.enum(['REMOTE', 'HYBRID', 'ONSITE']).default('ONSITE'),
  location: z.string().trim().max(120).optional().nullable(),
  experienceLevel: z.string().trim().max(60).optional().nullable(),
  salaryMin: z.coerce.number().nonnegative().optional().nullable(),
  salaryMax: z.coerce.number().nonnegative().optional().nullable(),
  salaryCurrency: z.string().trim().min(3).max(5).default('INR'),
  requiredSkills: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  deadline: z.string().datetime().optional().nullable(),
});

export const interviewSchema = z.object({
  applicationId: z.string().optional().nullable(),
  companyName: z.string().trim().min(1).max(140),
  jobRole: z.string().trim().min(1).max(140),
  roundName: z.string().trim().min(1).max(100),
  interviewType: z.enum([
    'PHONE_SCREEN',
    'ONLINE_ASSESSMENT',
    'TECHNICAL',
    'SYSTEM_DESIGN',
    'HR',
    'BEHAVIORAL',
    'MANAGERIAL',
    'FINAL',
  ]).default('TECHNICAL'),
  scheduledAt: z.string().datetime(),
  timezone: z.string().trim().default('Asia/Kolkata'),
  durationMinutes: z.coerce.number().int().min(10).max(480).default(45),
  meetingLink: httpUrl.optional().or(z.literal('')).nullable(),
  interviewerInfo: z.string().max(300).optional().nullable(),
  prepNotes: z.string().max(10000).optional().nullable(),
  feedback: z.string().max(10000).optional().nullable(),
  result: z.enum(['PENDING', 'PASSED', 'FAILED', 'RESCHEDULED', 'CANCELLED']).default('PENDING'),
  nextAction: z.string().max(300).optional().nullable(),
});

export const codingProfileSchema = z.object({
  platform: platformEnum,
  username: z.string().trim().min(1).max(80),
  profileUrl: httpUrl.optional().or(z.literal('')).nullable(),
  totalSolved: z.coerce.number().int().min(0).max(50000).default(0),
  easySolved: z.coerce.number().int().min(0).max(50000).default(0),
  mediumSolved: z.coerce.number().int().min(0).max(50000).default(0),
  hardSolved: z.coerce.number().int().min(0).max(50000).default(0),
  contestRating: z.coerce.number().int().min(0).max(5000).optional().nullable(),
  contestsAttended: z.coerce.number().int().min(0).max(5000).default(0),
  currentStreak: z.coerce.number().int().min(0).max(5000).default(0),
});

export const dsaProblemSchema = z.object({
  title: z.string().trim().min(2).max(200),
  problemUrl: httpUrl.optional().or(z.literal('')).nullable(),
  platform: platformEnum.default('LEETCODE'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  topic: z.string().trim().min(2).max(80),
  studySheetId: z.string().optional().nullable(),
});

export const dsaProgressSchema = z.object({
  problemId: z.string().min(1),
  status: z.enum(['TODO', 'ATTEMPTING', 'SOLVED', 'NEEDS_REVISION']),
  timeSpentMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  solutionNotes: z.string().max(10000).optional().nullable(),
  isBookmarked: z.boolean().optional(),
  studySheetId: z.string().optional().nullable(),
  scheduleRevision: z.boolean().optional(),
});

export const resumeSchema = z.object({
  title: z.string().trim().min(2).max(140),
  targetRole: z.string().trim().max(120).optional().nullable(),
  template: z.enum(['classic-ats', 'modern-minimal', 'technical-compact']).default('classic-ats'),
  isDefault: z.boolean().default(false),
  structuredData: z.record(z.string(), z.any()).optional().nullable(),
  plainText: z.string().max(50000).optional().nullable(),
});

export const offerSchema = z.object({
  applicationId: z.string().optional().nullable(),
  companyName: z.string().trim().min(1).max(140),
  role: z.string().trim().min(1).max(140),
  annualCtc: z.coerce.number().nonnegative(),
  fixedSalary: z.coerce.number().nonnegative(),
  variableSalary: z.coerce.number().nonnegative().default(0),
  joiningBonus: z.coerce.number().nonnegative().default(0),
  stockOptionsValue: z.coerce.number().nonnegative().default(0),
  currency: z.string().trim().min(3).max(5).default('INR'),
  benefits: z.array(z.string().trim().max(80)).default([]),
  location: z.string().trim().max(120).optional().nullable(),
  employmentType: z.enum(['FULL_TIME', 'INTERNSHIP', 'CONTRACT', 'PART_TIME']).default('FULL_TIME'),
  joiningDate: z.string().datetime().optional().nullable(),
  offerExpiryDate: z.string().datetime().optional().nullable(),
  probationMonths: z.coerce.number().int().min(0).max(36).optional().nullable(),
  noticePeriodDays: z.coerce.number().int().min(0).max(365).optional().nullable(),
  bondDetails: z.string().max(500).optional().nullable(),
  decisionStatus: z.enum(['PENDING', 'ACCEPTED', 'DECLINED']).default('PENDING'),
  customScores: z.record(z.string(), z.number().min(1).max(10)).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
});

export const recruiterContactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  company: z.string().trim().min(1).max(140),
  designation: z.string().trim().max(120).optional().nullable(),
  email: z.string().email().optional().or(z.literal('')).nullable(),
  linkedinUrl: httpUrl.optional().or(z.literal('')).nullable(),
  referralStatus: z.enum(REFERRAL_STATUSES).default('NOT_CONTACTED'),
  contactedAt: z.string().datetime().optional().nullable(),
  followUpDate: z.string().datetime().optional().nullable(),
  notes: z.string().max(5000).optional().nullable(),
});

export const calendarEventSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().max(2000).optional().nullable(),
  eventType: z.enum(['DEADLINE', 'INTERVIEW', 'ASSESSMENT', 'DRIVE', 'CONTEST', 'FOLLOW_UP', 'REVISION', 'GOAL']).default('DEADLINE'),
  startAt: z.string().datetime(),
  endAt: z.string().datetime().optional().nullable(),
  allDay: z.boolean().default(false),
  reminderOffsets: z.array(z.enum(['7d', '3d', '1d', '1h'])).default(['1d']),
});

export const placementDriveSchema = z.object({
  institutionId: z.string().min(1),
  companyName: z.string().trim().min(1).max(140),
  jobRole: z.string().trim().min(1).max(140),
  jobDescription: z.string().max(15000).optional().nullable(),
  ctcOrStipend: z.string().trim().max(80).optional().nullable(),
  eligibleBranches: z.array(z.string().trim().min(1)).default([]),
  eligibleGradYears: z.array(z.coerce.number().int()).default([]),
  minCgpa: z.coerce.number().min(0).max(10).optional().nullable(),
  maxBacklogs: z.coerce.number().int().min(0).max(20).optional().nullable(),
  requiredSkills: z.array(z.string().trim().min(1)).default([]),
  registrationDeadline: z.string().datetime(),
  assessmentDetails: z.string().max(3000).optional().nullable(),
  interviewRounds: z.array(z.string().trim().min(1)).default([]),
  venue: z.string().trim().max(200).optional().nullable(),
  requiredDocuments: z.array(z.string().trim().min(1)).default([]),
  applicationLink: httpUrl.optional().or(z.literal('')).nullable(),
  announcementText: z.string().max(3000).optional().nullable(),
  isPublished: z.boolean().default(true),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: z.string().trim().max(60).default('PREP'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  dueDate: z.string().datetime().optional().nullable(),
  isDailyGoal: z.boolean().default(false),
  isCompleted: z.boolean().optional(),
});

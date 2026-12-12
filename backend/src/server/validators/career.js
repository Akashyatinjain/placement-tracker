import { z } from 'zod';
import {
  CODING_PLATFORMS,
  DSA_STATUS_LIST,
  REFERRAL_STATUSES,
  REVISION_RATING_META,
} from '@placepilot/backend/constants';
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

const dsaStatusEnum = z.enum(DSA_STATUS_LIST);
const revisionRatingEnum = z.enum(Object.keys(REVISION_RATING_META));

export const dsaProblemSchema = z.object({
  title: z.string().trim().min(2).max(200),
  problemUrl: httpUrl.optional().or(z.literal('')).nullable(),
  platform: platformEnum.default('LEETCODE'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  topic: z.string().trim().min(2).max(80),
  subtopic: z.string().trim().max(120).optional().nullable(),
  stepNumber: z.coerce.number().int().min(1).max(18).optional().nullable(),
  pattern: z.string().trim().max(120).optional().nullable(),
  estimatedMinutes: z.coerce.number().int().min(5).max(240).optional(),
  expectedTimeComplexity: z.string().trim().max(60).optional().nullable(),
  expectedSpaceComplexity: z.string().trim().max(60).optional().nullable(),
  studySheetId: z.string().optional().nullable(),
});

export const dsaProgressSchema = z.object({
  problemId: z.string().min(1),
  status: dsaStatusEnum,
  timeSpentMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  solutionNotes: z.string().max(10000).optional().nullable(),
  approachUsed: z.string().max(4000).optional().nullable(),
  mistakesMade: z.string().max(4000).optional().nullable(),
  edgeCasesNoted: z.string().max(4000).optional().nullable(),
  timeComplexityRecorded: z.string().trim().max(80).optional().nullable(),
  spaceComplexityRecorded: z.string().trim().max(80).optional().nullable(),
  codeSnippet: z.string().max(15000).optional().nullable(),
  difficultyExperienced: z.enum(['EASIER', 'AS_EXPECTED', 'HARDER', 'TOO_HARD']).optional().nullable(),
  requiredHelp: z.boolean().optional(),
  externalSubmissionUrl: httpUrl.optional().or(z.literal('')).nullable(),
  isBookmarked: z.boolean().optional(),
  studySheetId: z.string().optional().nullable(),
  scheduleRevision: z.boolean().optional(),
  recordAttempt: z.boolean().optional().default(true),
});

export const dsaNoteUpdateSchema = z.object({
  solutionNotes: z.string().max(10000).optional().nullable(),
  approachUsed: z.string().max(4000).optional().nullable(),
  mistakesMade: z.string().max(4000).optional().nullable(),
  edgeCasesNoted: z.string().max(4000).optional().nullable(),
  timeComplexityRecorded: z.string().trim().max(80).optional().nullable(),
  spaceComplexityRecorded: z.string().trim().max(80).optional().nullable(),
  codeSnippet: z.string().max(15000).optional().nullable(),
  externalSubmissionUrl: httpUrl.optional().or(z.literal('')).nullable(),
  isBookmarked: z.boolean().optional(),
});

export const dsaRevisionRateSchema = z.object({
  problemId: z.string().min(1),
  rating: revisionRatingEnum,
  notes: z.string().max(2000).optional().nullable(),
});

export const dsaSheetCreateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  dailyTarget: z.coerce.number().int().min(1).max(30).default(3),
  problemIds: z.array(z.string().min(1)).max(500).optional(),
});

export const dsaSheetActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('CREATE'),
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).optional().nullable(),
    dailyTarget: z.coerce.number().int().min(1).max(30).default(3),
    problemIds: z.array(z.string().min(1)).max(500).optional(),
  }),
  z.object({
    action: z.literal('RENAME'),
    studySheetId: z.string().min(1),
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).optional().nullable(),
    dailyTarget: z.coerce.number().int().min(1).max(30).optional(),
  }),
  z.object({
    action: z.literal('DUPLICATE'),
    studySheetId: z.string().min(1),
    title: z.string().trim().min(2).max(120).optional(),
  }),
  z.object({
    action: z.literal('ADD_PROBLEM'),
    studySheetId: z.string().min(1),
    problemId: z.string().min(1),
  }),
  z.object({
    action: z.literal('ADD_EXTERNAL_PROBLEM'),
    studySheetId: z.string().min(1),
    title: z.string().trim().min(2).max(200),
    problemUrl: httpUrl,
    platform: platformEnum.default('LEETCODE'),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
    topic: z.string().trim().min(2).max(80).default('Arrays'),
    stepNumber: z.coerce.number().int().min(1).max(18).optional().nullable(),
  }),
  z.object({
    action: z.literal('ADD_STEP'),
    studySheetId: z.string().min(1),
    stepNumber: z.coerce.number().int().min(1).max(18),
  }),
  z.object({
    action: z.literal('REMOVE_PROBLEM'),
    studySheetId: z.string().min(1),
    problemId: z.string().min(1),
  }),
  z.object({
    action: z.literal('DELETE'),
    studySheetId: z.string().min(1),
  }),
]);

export const dsaStudyGoalSchema = z.object({
  dailyTarget: z.coerce.number().int().min(1).max(25).default(3),
  weeklyTarget: z.coerce.number().int().min(1).max(150).default(18),
  dailyMinutes: z.coerce.number().int().min(15).max(720).default(90),
  targetCompletionDate: z.string().optional().nullable(),
  preferredDifficulty: z.enum(['BEGINNER_EASY', 'BALANCED', 'INTERVIEW_MEDIUM', 'CHALLENGE_HARD']).default('BALANCED'),
  preferredLanguage: z.string().trim().min(1).max(40).default('JavaScript'),
  availableDaysPerWeek: z.array(z.coerce.number().int().min(0).max(6)).min(1).max(7).default([1, 2, 3, 4, 5, 6]),
  upcomingInterviewDate: z.string().optional().nullable(),
  revisionIntervals: z.array(z.coerce.number().int().min(1).max(365)).min(3).max(8).default([2, 7, 14, 30, 60]),
});

export const dsaPlanActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('GENERATE'),
    days: z.coerce.number().int().min(1).max(30).default(7),
  }),
  z.object({
    action: z.literal('TOGGLE_ITEM'),
    itemId: z.string().min(1),
    isCompleted: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('RESCHEDULE_MISSED'),
  }),
]);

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

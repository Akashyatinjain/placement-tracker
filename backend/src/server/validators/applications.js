import { z } from 'zod';
import { APPLICATION_STATUSES } from '@placepilot/backend/constants';
import { httpUrl, patchSchema } from '@placepilot/backend/server/validators/common';

export const applicationStatusEnum = z.enum(APPLICATION_STATUSES);

export const createApplicationSchema = z.object({
  companyName: z.string().trim().min(1, 'Company name is required').max(140),
  companyLogo: httpUrl.optional().or(z.literal('')).nullable(),
  jobTitle: z.string().trim().min(1, 'Job title is required').max(160),
  jobDescription: z.string().max(25000).optional().nullable(),
  jobSource: z.string().trim().max(80).default('Direct'),
  applicationUrl: httpUrl.optional().or(z.literal('')).nullable(),
  employmentType: z.enum(['FULL_TIME', 'INTERNSHIP', 'CONTRACT', 'PART_TIME']).default('FULL_TIME'),
  category: z.enum(['ON_CAMPUS', 'OFF_CAMPUS']).default('OFF_CAMPUS'),
  location: z.string().trim().max(120).optional().nullable(),
  workMode: z.enum(['REMOTE', 'HYBRID', 'ONSITE']).default('ONSITE'),
  salaryAmount: z.coerce.number().nonnegative().max(1000000000).optional().nullable(),
  salaryCurrency: z.string().trim().min(3).max(5).default('INR'),
  requiredSkills: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  appliedAt: z.string().datetime().optional().nullable(),
  deadline: z.string().datetime().optional().nullable(),
  status: applicationStatusEnum.default('SAVED'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  recruiterName: z.string().trim().max(120).optional().nullable(),
  recruiterEmail: z.string().email().optional().or(z.literal('')).nullable(),
  referralDetails: z.string().max(1000).optional().nullable(),
  followUpDate: z.string().datetime().optional().nullable(),
  notesSummary: z.string().max(5000).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  resumeId: z.string().optional().nullable(),
  opportunityId: z.string().optional().nullable(),
});

export const updateApplicationSchema = patchSchema(createApplicationSchema).extend({
  isArchived: z.boolean().optional(),
  kanbanOrder: z.number().int().min(0).optional(),
});

export const changeApplicationStatusSchema = z.object({
  status: applicationStatusEnum,
  note: z.string().max(500).optional(),
  kanbanOrder: z.number().int().min(0).optional(),
});

export const bulkApplicationActionSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(100),
  action: z.enum(['ARCHIVE', 'UNARCHIVE', 'DELETE', 'CHANGE_STATUS']),
  status: applicationStatusEnum.optional(),
});

export const createApplicationNoteSchema = z.object({
  content: z.string().trim().min(1, 'Note content is required').max(5000),
});

import { prisma } from '@placepilot/backend/lib/prisma';
import { z } from 'zod';
import { NotFoundError, AppError } from '@placepilot/backend/lib/errors';
import { assertOwnedReference, assertOwnership, visibleOpportunities } from '@placepilot/backend/server/policies/access';
import { dispatchNotification } from '@placepilot/backend/server/services/notifications';
import { syncSourceCalendarEvent } from '@placepilot/backend/server/services/reminders';
import { escapeCsvCell } from '@placepilot/backend/utils/sanitize';
import { APPLICATION_STATUSES, APPLICATION_STATUS_META } from '@placepilot/backend/constants';

const listFilters = z.object({
  search: z.string().max(200).default(''),
  status: z.enum(APPLICATION_STATUSES).or(z.literal('')).default(''),
  category: z.enum(['ON_CAMPUS', 'OFF_CAMPUS']).or(z.literal('')).default(''),
  employmentType: z.enum(['FULL_TIME', 'INTERNSHIP', 'CONTRACT', 'PART_TIME']).or(z.literal('')).default(''),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).or(z.literal('')).default(''),
  archived: z.enum(['true', 'false']).default('false'),
  sortBy: z.string().default('updatedAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const applicationWorkspaceSelect = {
  id: true,
  companyName: true,
  jobTitle: true,
  status: true,
  priority: true,
  category: true,
  workMode: true,
  jobSource: true,
  location: true,
  salaryAmount: true,
  salaryCurrency: true,
  deadline: true,
  createdAt: true,
};

export async function listApplications(userId, query = {}) {
  const { search, status, category, employmentType, priority, archived, sortBy, sortDir, page, limit } = listFilters.parse(query);

  const where = {
    userId,
    isArchived: archived === 'true',
  };

  if (status) where.status = status;
  if (category) where.category = category;
  if (employmentType) where.employmentType = employmentType;
  if (priority) where.priority = priority;
  if (search) {
    where.OR = [
      { companyName: { contains: search, mode: 'insensitive' } },
      { jobTitle: { contains: search, mode: 'insensitive' } },
      { location: { contains: search, mode: 'insensitive' } },
      { jobSource: { contains: search, mode: 'insensitive' } },
    ];
  }

  const allowedSorts = ['updatedAt', 'createdAt', 'appliedAt', 'deadline', 'companyName', 'salaryAmount', 'priority'];
  const safeSortBy = allowedSorts.includes(sortBy) ? sortBy : 'updatedAt';
  const skip = (page - 1) * limit;
  const workspace = query.view === 'workspace';

  const [items, total] = await Promise.all([
    prisma.jobApplication.findMany({
      where,
      orderBy: [{ [safeSortBy]: sortDir }, { kanbanOrder: 'asc' }, { id: 'asc' }],
      skip,
      take: limit,
      ...(workspace ? { select: applicationWorkspaceSelect } : {
        include: {
          resume: { select: { id: true, title: true, userId: true } },
          _count: {
            select: {
              interviews: { where: { userId } },
              notes: { where: { userId } },
              documents: { where: { userId } },
            },
          },
        },
      }),
    }),
    prisma.jobApplication.count({ where }),
  ]);

  return {
    items: workspace ? items.map((item) => ({
      ...item,
      salaryAmount: item.salaryAmount?.toString() ?? null,
      deadline: item.deadline?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    })) : items.map(omitUnownedResume),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

function omitUnownedResume({ resume, ...application }) {
  if (resume?.userId !== application.userId) return { ...application, resumeId: null, resume: null };
  const { userId: _owner, ...details } = resume;
  return { ...application, resume: details };
}

export async function createApplication(userId, input, transaction) {
  async function create(tx) {
    await assertOwnedReference(tx.resume, input.resumeId, userId, 'Resume');
    await verifyOpportunity(tx, input.opportunityId, userId);
    const app = await tx.jobApplication.create({
      data: {
        userId,
        companyName: input.companyName,
        companyLogo: input.companyLogo || null,
        jobTitle: input.jobTitle,
        jobDescription: input.jobDescription || null,
        jobSource: input.jobSource || 'Direct',
        applicationUrl: input.applicationUrl || null,
        employmentType: input.employmentType,
        category: input.category,
        location: input.location || null,
        workMode: input.workMode,
        salaryAmount: input.salaryAmount ?? null,
        salaryCurrency: input.salaryCurrency || 'INR',
        requiredSkills: input.requiredSkills || [],
        appliedAt: input.appliedAt ? new Date(input.appliedAt) : input.status === 'APPLIED' ? new Date() : null,
        deadline: input.deadline ? new Date(input.deadline) : null,
        status: input.status,
        priority: input.priority,
        recruiterName: input.recruiterName || null,
        recruiterEmail: input.recruiterEmail || null,
        referralDetails: input.referralDetails || null,
        followUpDate: input.followUpDate ? new Date(input.followUpDate) : null,
        notesSummary: input.notesSummary || null,
        tags: input.tags || [],
        resumeId: input.resumeId || null,
        opportunityId: input.opportunityId || null,
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: input.status,
            note: 'Application record created',
          },
        },
      },
    });

    if (app.deadline) {
      await syncApplicationDeadline(tx, app);
    }

    return app;
  }
  return transaction ? create(transaction) : prisma.$transaction(create);
}

function syncApplicationDeadline(db, app) {
  return syncSourceCalendarEvent(db, {
    userId: app.userId, sourceEntityType: 'JobApplication', sourceEntityId: app.id,
    eventType: 'DEADLINE', startAt: app.deadline, title: `${app.companyName} — ${app.jobTitle} Deadline`,
  });
}

async function verifyOpportunity(tx, id, userId) {
  if (id && !(await tx.jobOpportunity.findUnique({ where: { id, ...visibleOpportunities(userId) }, select: { id: true } }))) {
    throw new NotFoundError('Opportunity not found');
  }
}

export async function getApplicationDetail(userId, applicationId) {
  const app = await prisma.jobApplication.findUnique({
    where: { id: applicationId, userId },
    include: {
      resume: { select: { id: true, title: true, targetRole: true, userId: true } },
      statusHistory: { orderBy: { changedAt: 'desc' } },
      notes: { where: { userId }, orderBy: { createdAt: 'desc' } },
      documents: { where: { userId }, orderBy: { createdAt: 'desc' } },
      interviews: { where: { userId }, orderBy: { scheduledAt: 'asc' } },
      assessments: { where: { userId }, orderBy: { deadline: 'asc' } },
      offers: { where: { userId } },
    },
  });
  if (!app) throw new NotFoundError('Application not found');
  return omitUnownedResume(app);
}

export async function updateApplication(userId, applicationId, input) {
  const existing = await prisma.jobApplication.findUnique({ where: { id: applicationId } });
  if (!existing) throw new NotFoundError('Application not found');
  assertOwnership(existing, userId, 'Application');

  const statusChanged = input.status && input.status !== existing.status;

  return prisma.$transaction(async (tx) => {
    await assertOwnedReference(tx.resume, input.resumeId, userId, 'Resume');
    await verifyOpportunity(tx, input.opportunityId, userId);
    const updated = await tx.jobApplication.update({
      where: { id: applicationId },
      data: {
        ...input,
        companyLogo: input.companyLogo === '' ? null : input.companyLogo,
        applicationUrl: input.applicationUrl === '' ? null : input.applicationUrl,
        recruiterEmail: input.recruiterEmail === '' ? null : input.recruiterEmail,
        resumeId: input.resumeId === '' ? null : input.resumeId,
        opportunityId: input.opportunityId === '' ? null : input.opportunityId,
        appliedAt: input.appliedAt ? new Date(input.appliedAt) : input.appliedAt === null ? null : undefined,
        deadline: input.deadline ? new Date(input.deadline) : input.deadline === null ? null : undefined,
        followUpDate: input.followUpDate ? new Date(input.followUpDate) : input.followUpDate === null ? null : undefined,
      },
    });

    if (statusChanged) {
      await tx.applicationStatusHistory.create({
        data: {
          applicationId,
          fromStatus: existing.status,
          toStatus: input.status,
          note: `Updated status to ${APPLICATION_STATUS_META[input.status]?.label || input.status}`,
        },
      });
    }

    if (input.deadline !== undefined || input.companyName !== undefined || input.jobTitle !== undefined) {
      await syncApplicationDeadline(tx, updated);
    }

    return updated;
  });
}

export async function changeApplicationStatus(userId, applicationId, { status, note, kanbanOrder }) {
  const existing = await prisma.jobApplication.findUnique({ where: { id: applicationId } });
  if (!existing) throw new NotFoundError('Application not found');
  assertOwnership(existing, userId, 'Application');

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.jobApplication.update({
      where: { id: applicationId },
      data: {
        status,
        ...(typeof kanbanOrder === 'number' ? { kanbanOrder } : {}),
        ...(status === 'APPLIED' && !existing.appliedAt ? { appliedAt: new Date() } : {}),
      },
    });

    if (existing.status !== status) {
      await tx.applicationStatusHistory.create({
        data: {
          applicationId,
          fromStatus: existing.status,
          toStatus: status,
          note: note || `Moved from ${APPLICATION_STATUS_META[existing.status]?.label || existing.status} to ${APPLICATION_STATUS_META[status]?.label || status}`,
        },
      });
    }

    return next;
  });

  if (existing.status !== status) {
    await dispatchNotification({
      userId,
      category: 'APPLICATION_UPDATE',
      title: `${existing.companyName}: ${APPLICATION_STATUS_META[status]?.label || status}`,
      body: `Status for ${existing.jobTitle} updated to ${APPLICATION_STATUS_META[status]?.label || status}.`,
      linkUrl: `/applications/${applicationId}`,
    });
  }

  return updated;
}

export async function deleteApplication(userId, applicationId) {
  const existing = await prisma.jobApplication.findUnique({ where: { id: applicationId } });
  if (!existing) throw new NotFoundError('Application not found');
  assertOwnership(existing, userId, 'Application');
  await prisma.$transaction([
    prisma.jobApplication.delete({ where: { id: applicationId, userId } }),
    prisma.calendarEvent.deleteMany({ where: { userId, sourceEntityType: 'JobApplication', sourceEntityId: applicationId } }),
  ]);
  return { deleted: true, id: applicationId };
}

export async function bulkUpdateApplications(userId, { ids, action, status }) {
  const owned = await prisma.jobApplication.findMany({
    where: { id: { in: ids }, userId },
    select: { id: true, status: true },
  });
  if (owned.length === 0) {
    throw new AppError('No accessible applications matched your selection', 404, 'NOT_FOUND');
  }
  const ownedIds = owned.map((a) => a.id);

  if (action === 'ARCHIVE') {
    await prisma.jobApplication.updateMany({ where: { id: { in: ownedIds } }, data: { isArchived: true } });
  } else if (action === 'UNARCHIVE') {
    await prisma.jobApplication.updateMany({ where: { id: { in: ownedIds } }, data: { isArchived: false } });
  } else if (action === 'DELETE') {
    await prisma.$transaction([
      prisma.jobApplication.deleteMany({ where: { id: { in: ownedIds }, userId } }),
      prisma.calendarEvent.deleteMany({ where: { userId, sourceEntityType: 'JobApplication', sourceEntityId: { in: ownedIds } } }),
    ]);
  } else if (action === 'CHANGE_STATUS') {
    if (!status) throw new AppError('Target status is required for bulk status update', 400, 'VALIDATION_ERROR');
    await prisma.$transaction(async (tx) => {
      await tx.jobApplication.updateMany({ where: { id: { in: ownedIds } }, data: { status } });
      const historyRows = owned
        .filter((a) => a.status !== status)
        .map((a) => ({
          applicationId: a.id,
          fromStatus: a.status,
          toStatus: status,
          note: 'Bulk status update',
        }));
      if (historyRows.length > 0) {
        await tx.applicationStatusHistory.createMany({ data: historyRows });
      }
    });
  }

  return { affectedCount: ownedIds.length };
}

export async function exportApplicationsCsv(userId) {
  const apps = await prisma.jobApplication.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
  });
  const headers = [
    'Company',
    'Role',
    'Status',
    'Category',
    'EmploymentType',
    'WorkMode',
    'Location',
    'Salary',
    'Currency',
    'Source',
    'AppliedAt',
    'Deadline',
    'Priority',
    'ApplicationUrl',
  ];
  const rows = apps.map((a) => [
    a.companyName,
    a.jobTitle,
    a.status,
    a.category,
    a.employmentType,
    a.workMode,
    a.location || '',
    a.salaryAmount ? Number(a.salaryAmount) : '',
    a.salaryCurrency,
    a.jobSource,
    a.appliedAt ? a.appliedAt.toISOString() : '',
    a.deadline ? a.deadline.toISOString() : '',
    a.priority,
    a.applicationUrl || '',
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

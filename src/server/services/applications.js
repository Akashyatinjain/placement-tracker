import { prisma } from '@/lib/prisma';
import { NotFoundError, AppError } from '@/lib/errors';
import { assertOwnership } from '@/server/policies/access';
import { dispatchNotification } from '@/server/services/notifications';
import { escapeCsvCell } from '@/utils/sanitize';
import { APPLICATION_STATUS_META } from '@/constants';

export async function listApplications(userId, query = {}) {
  const {
    search = '',
    status = '',
    category = '',
    employmentType = '',
    priority = '',
    archived = 'false',
    sortBy = 'updatedAt',
    sortDir = 'desc',
    page = 1,
    limit = 50,
  } = query;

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
  const safeSortDir = sortDir === 'asc' ? 'asc' : 'desc';

  const take = Math.min(200, Math.max(1, Number(limit) || 50));
  const skip = (Math.max(1, Number(page) || 1) - 1) * take;

  const [items, total] = await Promise.all([
    prisma.jobApplication.findMany({
      where,
      orderBy: [{ [safeSortBy]: safeSortDir }, { kanbanOrder: 'asc' }],
      skip,
      take,
      include: {
        resume: { select: { id: true, title: true } },
        _count: { select: { interviews: true, notes: true, documents: true } },
      },
    }),
    prisma.jobApplication.count({ where }),
  ]);

  return {
    items,
    pagination: {
      total,
      page: Math.max(1, Number(page) || 1),
      limit: take,
      totalPages: Math.max(1, Math.ceil(total / take)),
    },
  };
}

export async function createApplication(userId, input) {
  return prisma.$transaction(async (tx) => {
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
      await tx.calendarEvent.create({
        data: {
          userId,
          title: `${app.companyName} — ${app.jobTitle} Deadline`,
          eventType: 'DEADLINE',
          startAt: app.deadline,
          sourceEntityType: 'JobApplication',
          sourceEntityId: app.id,
        },
      });
    }

    return app;
  });
}

export async function getApplicationDetail(userId, applicationId) {
  const app = await prisma.jobApplication.findUnique({
    where: { id: applicationId },
    include: {
      resume: { select: { id: true, title: true, targetRole: true } },
      statusHistory: { orderBy: { changedAt: 'desc' } },
      notes: { orderBy: { createdAt: 'desc' } },
      documents: { orderBy: { createdAt: 'desc' } },
      interviews: { orderBy: { scheduledAt: 'asc' } },
      assessments: { orderBy: { deadline: 'asc' } },
      offers: true,
    },
  });
  if (!app) throw new NotFoundError('Application not found');
  assertOwnership(app, userId, 'Application');
  return app;
}

export async function updateApplication(userId, applicationId, input) {
  const existing = await prisma.jobApplication.findUnique({ where: { id: applicationId } });
  if (!existing) throw new NotFoundError('Application not found');
  assertOwnership(existing, userId, 'Application');

  const statusChanged = input.status && input.status !== existing.status;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.jobApplication.update({
      where: { id: applicationId },
      data: {
        ...input,
        companyLogo: input.companyLogo === '' ? null : input.companyLogo,
        applicationUrl: input.applicationUrl === '' ? null : input.applicationUrl,
        recruiterEmail: input.recruiterEmail === '' ? null : input.recruiterEmail,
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
  await prisma.jobApplication.delete({ where: { id: applicationId } });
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
    await prisma.jobApplication.deleteMany({ where: { id: { in: ownedIds } } });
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

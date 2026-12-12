import { prisma } from '@placepilot/backend/lib/prisma';
import { safePercent } from '@placepilot/backend/utils/format';
import { Prisma } from '@prisma/client';

export const INTERVIEW_STAGE_STATUSES = new Set([
  'SHORTLISTED',
  'TECHNICAL_INTERVIEW',
  'HR_INTERVIEW',
  'FINAL_INTERVIEW',
  'OFFER_RECEIVED',
  'OFFER_ACCEPTED',
  'OFFER_DECLINED',
]);

export const OFFER_STAGE_STATUSES = new Set(['OFFER_RECEIVED', 'OFFER_ACCEPTED', 'OFFER_DECLINED']);
export const ACTIVE_STATUSES = new Set([
  'APPLIED',
  'APPLICATION_VIEWED',
  'SHORTLISTED',
  'ONLINE_ASSESSMENT',
  'TECHNICAL_INTERVIEW',
  'HR_INTERVIEW',
  'FINAL_INTERVIEW',
]);

export async function computeAnalyticsOverview(userId, filters = {}, { includeWidgets = true } = {}) {
  const appWhere = { userId, isArchived: false };
  if (filters.from || filters.to) {
    appWhere.createdAt = {};
    if (filters.from) appWhere.createdAt.gte = new Date(filters.from);
    if (filters.to) appWhere.createdAt.lte = new Date(filters.to);
  }
  if (filters.company) {
    appWhere.companyName = { contains: filters.company, mode: 'insensitive' };
  }
  if (filters.status) appWhere.status = filters.status;
  if (filters.employmentType) appWhere.employmentType = filters.employmentType;
  if (filters.jobSource) appWhere.jobSource = filters.jobSource;

  const scope = [
    Prisma.sql`a."userId" = ${userId}`, Prisma.sql`NOT a."isArchived"`,
    ...(filters.from ? [Prisma.sql`a."createdAt" >= ${appWhere.createdAt.gte}`] : []),
    ...(filters.to ? [Prisma.sql`a."createdAt" <= ${appWhere.createdAt.lte}`] : []),
    ...(filters.company ? [Prisma.sql`a."companyName" ILIKE ${`%${filters.company}%`}`] : []),
    ...(filters.status ? [Prisma.sql`a.status = ${filters.status}::"ApplicationStatus"`] : []),
    ...(filters.employmentType ? [Prisma.sql`a."employmentType" = ${filters.employmentType}::"EmploymentType"`] : []),
    ...(filters.jobSource ? [Prisma.sql`a."jobSource" = ${filters.jobSource}`] : []),
  ];
  const now = new Date();
  const upcomingInterviewWhere = { userId, scheduledAt: { gte: now }, result: 'PENDING' };
  const deadlineWhere = { ...appWhere, deadline: { gte: now } };
  const applicationDetails = {
    statusHistory: { orderBy: { changedAt: 'asc' } },
    resume: { select: { id: true, title: true } },
  };
  const [
    applications,
    recentApplications,
    upcomingInterviews,
    upcomingInterviewsCount,
    upcomingDeadlines,
    upcomingDeadlinesCount,
    offersCount,
    codingStats,
    dsaSolvedCount,
    resumeAnalyses,
    tasks,
    githubIntegration,
    recentNotifications,
    profile,
    [{ responseDays }],
  ] = await Promise.all([
    prisma.jobApplication.findMany({
      where: appWhere,
      select: {
        status: true, createdAt: true, appliedAt: true, jobSource: true, requiredSkills: true,
        resume: { select: { id: true, title: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    includeWidgets ? prisma.jobApplication.findMany({ where: appWhere, include: applicationDetails, orderBy: { updatedAt: 'desc' }, take: 6 }) : [],
    includeWidgets ? prisma.interview.findMany({ where: upcomingInterviewWhere, orderBy: { scheduledAt: 'asc' }, take: 5 }) : [],
    prisma.interview.count({ where: upcomingInterviewWhere }),
    includeWidgets ? prisma.jobApplication.findMany({ where: deadlineWhere, include: applicationDetails, orderBy: { updatedAt: 'desc' }, take: 5 }) : [],
    prisma.jobApplication.count({ where: deadlineWhere }),
    prisma.jobOffer.count({ where: { userId } }),
    prisma.codingStatistics.findMany({
      where: { codingProfile: { userId } },
      select: {
        totalSolved: true,
        ...(includeWidgets ? {
          codingProfile: { select: { platform: true, username: true } },
          easySolved: true, mediumSolved: true, hardSolved: true, currentStreak: true, contestRating: true, dataOrigin: true,
        } : {}),
      },
    }),
    prisma.problemProgress.count({ where: { userId, status: { in: ['SOLVED', 'SOLVED_WITH_HELP', 'MASTERED'] } } }),
    prisma.resumeAnalysis.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: 20, select: { estimatedAtsScore: true },
    }),
    includeWidgets ? prisma.task.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 6 }) : [],
    includeWidgets ? prisma.connectedIntegration.findUnique({
      where: { userId_provider: { userId, provider: 'github' } },
      select: { status: true, externalUsername: true, lastSyncedAt: true, cachedSnapshot: true },
    }) : null,
    includeWidgets ? prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 6 }) : [],
    prisma.studentProfile.findUnique({ where: { userId }, select: { completionPercent: true } }),
    prisma.$queryRaw`
      SELECT AVG(EXTRACT(EPOCH FROM (response - applied)) / 86400)::double precision AS "responseDays"
      FROM (
        SELECT MIN(h."changedAt") FILTER (WHERE h."toStatus" = 'APPLIED') AS applied,
          MIN(h."changedAt") FILTER (WHERE h."toStatus" NOT IN ('SAVED', 'PLANNING_TO_APPLY', 'APPLIED')) AS response
        FROM application_status_history h
        JOIN job_applications a ON a.id = h."applicationId"
        WHERE ${Prisma.join(scope, ' AND ')}
        GROUP BY a.id
      ) history
      WHERE response >= applied
    `,
  ]);

  const submittedApps = applications.filter((a) => a.status !== 'SAVED' && a.status !== 'PLANNING_TO_APPLY');
  const activeApps = applications.filter((a) => ACTIVE_STATUSES.has(a.status));
  const shortlistedApps = applications.filter((a) => INTERVIEW_STAGE_STATUSES.has(a.status));
  const oaApps = applications.filter((a) => a.status === 'ONLINE_ASSESSMENT');
  const offerApps = applications.filter((a) => OFFER_STAGE_STATUSES.has(a.status));
  const rejectedApps = applications.filter((a) => a.status === 'REJECTED');
  const avgResponseDays = responseDays === null ? null : Math.round(responseDays * 10) / 10;

  // Status distribution
  const statusMap = new Map();
  for (const a of applications) {
    statusMap.set(a.status, (statusMap.get(a.status) || 0) + 1);
  }
  const statusDistribution = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

  // Timeline over last 8 weeks / months
  const monthlyMap = new Map();
  for (const a of applications) {
    const dt = new Date(a.appliedAt || a.createdAt);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, (monthlyMap.get(key) || 0) + 1);
  }
  const applicationsOverTime = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, count]) => ({ month, count }));

  // Source effectiveness
  const sourceStats = new Map();
  for (const a of submittedApps) {
    const src = a.jobSource || 'Direct';
    const cur = sourceStats.get(src) || { source: src, total: 0, interviews: 0, offers: 0 };
    cur.total += 1;
    if (INTERVIEW_STAGE_STATUSES.has(a.status)) cur.interviews += 1;
    if (OFFER_STAGE_STATUSES.has(a.status)) cur.offers += 1;
    sourceStats.set(src, cur);
  }
  const sourceEffectiveness = Array.from(sourceStats.values()).map((item) => ({
    ...item,
    interviewRate: safePercent(item.interviews, item.total),
  }));

  // Skill demand across saved/active applications
  const skillFreq = new Map();
  for (const a of applications) {
    for (const sk of a.requiredSkills || []) {
      const normalized = sk.trim();
      if (normalized) skillFreq.set(normalized, (skillFreq.get(normalized) || 0) + 1);
    }
  }
  const skillDemand = Array.from(skillFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([skill, demandCount]) => ({ skill, demandCount }));

  // Resume version conversion
  const resumePerf = new Map();
  for (const a of submittedApps) {
    if (!a.resume) continue;
    const cur = resumePerf.get(a.resume.id) || { resumeId: a.resume.id, title: a.resume.title, total: 0, shortlisted: 0 };
    cur.total += 1;
    if (INTERVIEW_STAGE_STATUSES.has(a.status)) cur.shortlisted += 1;
    resumePerf.set(a.resume.id, cur);
  }
  const resumeVersionPerformance = Array.from(resumePerf.values()).map((r) => ({
    ...r,
    shortlistRate: safePercent(r.shortlisted, r.total),
  }));

  const platformProblemsTotal = codingStats.reduce((sum, s) => sum + (s.totalSolved || 0), 0);
  const totalCodingSolved = Math.max(platformProblemsTotal, dsaSolvedCount);
  const avgResumeMatchScore =
    resumeAnalyses.length > 0
      ? Math.round(resumeAnalyses.reduce((s, r) => s + r.estimatedAtsScore, 0) / resumeAnalyses.length)
      : null;

  const totalOffersCount = Math.max(offerApps.length, offersCount);

  return {
    kpis: {
      totalApplications: applications.length,
      submittedApplications: submittedApps.length,
      activeApplications: activeApps.length,
      shortlistedApplications: shortlistedApps.length,
      upcomingInterviews: upcomingInterviewsCount,
      onlineAssessments: oaApps.length,
      offersReceived: totalOffersCount,
      rejectedApplications: rejectedApps.length,
      appToInterviewRate: safePercent(shortlistedApps.length, submittedApps.length),
      appToOfferRate: safePercent(totalOffersCount, submittedApps.length),
      codingProblemsSolved: totalCodingSolved,
      dsaProblemsSolved: dsaSolvedCount,
      upcomingDeadlinesCount,
      avgResumeMatchScore,
      avgResponseDays,
      profileCompletionPercent: profile?.completionPercent ?? 0,
    },
    metricDefinitions: {
      appToInterviewRate: 'Shortlisted or interview-stage applications divided by submitted applications (excludes Saved / Planning to Apply).',
      appToOfferRate: 'Offer-stage applications or recorded offers divided by submitted applications.',
      avgResponseDays: 'Mean elapsed days between APPLIED and first subsequent status transition for applications with tracked history.',
    },
    charts: {
      applicationsOverTime,
      statusDistribution,
      sourceEffectiveness,
      skillDemand,
      resumeVersionPerformance,
    },
    ...(includeWidgets ? { widgets: {
      recentApplications,
      upcomingInterviews,
      upcomingDeadlines,
      codingPlatforms: codingStats.map((s) => ({
        platform: s.codingProfile.platform,
        username: s.codingProfile.username,
        totalSolved: s.totalSolved,
        easySolved: s.easySolved,
        mediumSolved: s.mediumSolved,
        hardSolved: s.hardSolved,
        currentStreak: s.currentStreak,
        contestRating: s.contestRating,
        dataOrigin: s.dataOrigin,
      })),
      githubSummary: githubIntegration
        ? {
            status: githubIntegration.status,
            username: githubIntegration.externalUsername,
            lastSyncedAt: githubIntegration.lastSyncedAt,
            snapshot: githubIntegration.cachedSnapshot,
          }
        : null,
      dailyTasks: tasks,
      recentNotifications,
    } } : {}),
  };
}

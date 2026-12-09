import { prisma } from '@placepilot/backend/lib/prisma';
import { safePercent } from '@placepilot/backend/utils/format';

const INTERVIEW_STAGE_STATUSES = new Set([
  'SHORTLISTED',
  'TECHNICAL_INTERVIEW',
  'HR_INTERVIEW',
  'FINAL_INTERVIEW',
  'OFFER_RECEIVED',
  'OFFER_ACCEPTED',
  'OFFER_DECLINED',
]);

const OFFER_STAGE_STATUSES = new Set(['OFFER_RECEIVED', 'OFFER_ACCEPTED', 'OFFER_DECLINED']);
const ACTIVE_STATUSES = new Set([
  'APPLIED',
  'APPLICATION_VIEWED',
  'SHORTLISTED',
  'ONLINE_ASSESSMENT',
  'TECHNICAL_INTERVIEW',
  'HR_INTERVIEW',
  'FINAL_INTERVIEW',
]);

export async function computeAnalyticsOverview(userId, filters = {}) {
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

  const [
    applications,
    interviews,
    offers,
    codingStats,
    dsaSolvedCount,
    resumeAnalyses,
    tasks,
    githubIntegration,
    recentNotifications,
    profile,
  ] = await Promise.all([
    prisma.jobApplication.findMany({
      where: appWhere,
      include: {
        statusHistory: { orderBy: { changedAt: 'asc' } },
        resume: { select: { id: true, title: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.interview.findMany({ where: { userId }, orderBy: { scheduledAt: 'asc' } }),
    prisma.jobOffer.findMany({ where: { userId } }),
    prisma.codingStatistics.findMany({
      where: { codingProfile: { userId } },
      include: { codingProfile: true },
    }),
    prisma.problemProgress.count({ where: { userId, status: 'SOLVED' } }),
    prisma.resumeAnalysis.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.task.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 25 }),
    prisma.connectedIntegration.findUnique({ where: { userId_provider: { userId, provider: 'github' } } }),
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 6 }),
    prisma.studentProfile.findUnique({ where: { userId } }),
  ]);

  const now = new Date();
  const submittedApps = applications.filter((a) => a.status !== 'SAVED' && a.status !== 'PLANNING_TO_APPLY');
  const activeApps = applications.filter((a) => ACTIVE_STATUSES.has(a.status));
  const shortlistedApps = applications.filter((a) => INTERVIEW_STAGE_STATUSES.has(a.status));
  const oaApps = applications.filter((a) => a.status === 'ONLINE_ASSESSMENT');
  const offerApps = applications.filter((a) => OFFER_STAGE_STATUSES.has(a.status));
  const rejectedApps = applications.filter((a) => a.status === 'REJECTED');
  const upcomingInterviews = interviews.filter((i) => new Date(i.scheduledAt) >= now && i.result === 'PENDING');
  const upcomingDeadlines = applications.filter((a) => a.deadline && new Date(a.deadline) >= now);

  // Average application response time in days (from APPLIED to first subsequent status transition)
  const responseDays = [];
  for (const app of applications) {
    const hist = app.statusHistory || [];
    const appliedEntry = hist.find((h) => h.toStatus === 'APPLIED');
    const nextEntry = hist.find((h) => h.toStatus !== 'SAVED' && h.toStatus !== 'PLANNING_TO_APPLY' && h.toStatus !== 'APPLIED');
    if (appliedEntry && nextEntry) {
      const diffDays = (new Date(nextEntry.changedAt) - new Date(appliedEntry.changedAt)) / 86400000;
      if (diffDays >= 0) responseDays.push(diffDays);
    }
  }
  const avgResponseDays =
    responseDays.length > 0
      ? Math.round((responseDays.reduce((s, d) => s + d, 0) / responseDays.length) * 10) / 10
      : null;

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

  const totalOffersCount = Math.max(offerApps.length, offers.length);

  return {
    kpis: {
      totalApplications: applications.length,
      submittedApplications: submittedApps.length,
      activeApplications: activeApps.length,
      shortlistedApplications: shortlistedApps.length,
      upcomingInterviews: upcomingInterviews.length,
      onlineAssessments: oaApps.length,
      offersReceived: totalOffersCount,
      rejectedApplications: rejectedApps.length,
      appToInterviewRate: safePercent(shortlistedApps.length, submittedApps.length),
      appToOfferRate: safePercent(totalOffersCount, submittedApps.length),
      codingProblemsSolved: totalCodingSolved,
      dsaProblemsSolved: dsaSolvedCount,
      upcomingDeadlinesCount: upcomingDeadlines.length,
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
    widgets: {
      recentApplications: applications.slice(0, 6),
      upcomingInterviews: upcomingInterviews.slice(0, 5),
      upcomingDeadlines: upcomingDeadlines.slice(0, 5),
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
      dailyTasks: tasks.slice(0, 6),
      recentNotifications,
    },
  };
}

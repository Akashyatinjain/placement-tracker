import { prisma } from '@placepilot/backend/lib/prisma';
import { Prisma } from '@prisma/client';
import { safePercent } from '@placepilot/backend/utils/format';
import { ACTIVE_STATUSES, INTERVIEW_STAGE_STATUSES, OFFER_STAGE_STATUSES } from './analytics.js';

function applicationCounts(userId, now) {
  return Prisma.sql`
    SELECT status::text AS status, COUNT(*)::int AS count,
      COUNT(*) FILTER (WHERE deadline >= ${now})::int AS deadlines
    FROM job_applications
    WHERE "userId" = ${userId} AND NOT "isArchived"
    GROUP BY status
  `;
}

function calculateApplicationMetrics(rows) {
  const counts = new Map(rows.map(({ status, count }) => [status, count]));
  const sumStatuses = (statuses) => Array.from(statuses).reduce((sum, status) => sum + (counts.get(status) ?? 0), 0);
  const totalApplications = rows.reduce((sum, row) => sum + row.count, 0);
  const submittedApplications = totalApplications - sumStatuses(['SAVED', 'PLANNING_TO_APPLY']);
  const shortlistedApplications = sumStatuses(INTERVIEW_STAGE_STATUSES);
  return {
    totalApplications,
    submittedApplications,
    shortlistedApplications,
    activeApplications: sumStatuses(ACTIVE_STATUSES),
    onlineAssessments: counts.get('ONLINE_ASSESSMENT') ?? 0,
    appToInterviewRate: safePercent(shortlistedApplications, submittedApplications),
    upcomingDeadlinesCount: rows.reduce((sum, row) => sum + row.deadlines, 0),
    offerApplications: sumStatuses(OFFER_STAGE_STATUSES),
  };
}

async function getCompletion(userId) {
  const profile = await prisma.studentProfile.findUnique({ where: { userId }, select: { completionPercent: true } });
  return { profileCompletionPercent: profile?.completionPercent ?? 0 };
}

export async function getDashboardSummary(userId, section) {
  const now = new Date();
  if (section === 'profile') return getCompletion(userId);
  if (section === 'insights') {
    const [rows, completion] = await Promise.all([prisma.$queryRaw(applicationCounts(userId, now)), getCompletion(userId)]);
    const counts = calculateApplicationMetrics(rows);
    return { ...completion, submittedApplications: counts.submittedApplications, appToInterviewRate: counts.appToInterviewRate,
      upcomingDeadlinesCount: counts.upcomingDeadlinesCount };
  }

  const [metrics] = await prisma.$queryRaw`
    WITH application_counts AS (${applicationCounts(userId, now)})
    SELECT
      COALESCE((SELECT jsonb_agg(application_counts) FROM application_counts), '[]'::jsonb) AS applications,
      (SELECT COUNT(*)::int FROM interviews
        WHERE "userId" = ${userId} AND "scheduledAt" >= ${now} AND result = 'PENDING') AS "upcomingInterviews",
      (SELECT COUNT(*)::int FROM job_offers WHERE "userId" = ${userId}) AS offers,
      COALESCE((SELECT SUM(s."totalSolved")::double precision FROM coding_statistics s
        JOIN coding_profiles p ON p.id = s."codingProfileId" WHERE p."userId" = ${userId}), 0) AS coding,
      (SELECT COUNT(*)::int FROM problem_progress WHERE "userId" = ${userId} AND status IN ('SOLVED', 'SOLVED_WITH_HELP', 'MASTERED')) AS "dsaProblemsSolved",
      (SELECT ROUND(AVG(recent."estimatedAtsScore"))::int
        FROM (SELECT "estimatedAtsScore" FROM resume_analyses WHERE "userId" = ${userId}
          ORDER BY "createdAt" DESC LIMIT 20) recent) AS "avgResumeMatchScore",
      COALESCE((SELECT "completionPercent" FROM student_profiles WHERE "userId" = ${userId}), 0) AS "profileCompletionPercent"
  `;
  const { applications, offers, coding, ...otherMetrics } = metrics;
  const { offerApplications, ...counts } = calculateApplicationMetrics(applications);
  const offersReceived = Math.max(offerApplications, offers);
  return {
    ...counts,
    ...otherMetrics,
    offersReceived,
    appToOfferRate: safePercent(offersReceived, counts.submittedApplications),
    codingProblemsSolved: Math.max(coding, metrics.dsaProblemsSolved),
  };
}

async function getPipeline(userId) {
  const [recentApplications, upcomingInterviews] = await Promise.all([
    prisma.jobApplication.findMany({
      where: { userId, isArchived: false }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 6,
      select: { id: true, companyName: true, jobTitle: true, status: true },
    }),
    prisma.interview.findMany({
      where: { userId, result: 'PENDING', scheduledAt: { gte: new Date() } }, orderBy: { scheduledAt: 'asc' }, take: 5,
      select: { id: true, companyName: true, roundName: true, interviewType: true, scheduledAt: true },
    }),
  ]);
  return { recentApplications, upcomingInterviews };
}

async function getCharts(userId) {
  const rows = await prisma.$queryRaw`
    SELECT status::text AS status, to_char(COALESCE("appliedAt", "createdAt"), 'YYYY-MM') AS month,
      COUNT(*)::int AS count
    FROM job_applications
    WHERE "userId" = ${userId} AND NOT "isArchived"
    GROUP BY GROUPING SETS ((status), (month))
    ORDER BY MAX("updatedAt") DESC
  `;
  return {
    applicationsOverTime: rows.filter((row) => row.month)
      .map(({ month, count }) => ({ month, count })).sort((a, b) => a.month.localeCompare(b.month)),
    statusDistribution: rows.filter((row) => row.status).map(({ status, count }) => ({ status, count })),
  };
}

export const dashboardSections = {
  summary: getDashboardSummary,
  profile: getDashboardSummary,
  insights: getDashboardSummary,
  pipeline: getPipeline,
  charts: getCharts,
  async coding(userId) {
    const [stats, github] = await Promise.all([
      prisma.codingStatistics.findMany({
        where: { codingProfile: { userId } },
        select: {
          totalSolved: true, easySolved: true, mediumSolved: true, hardSolved: true, currentStreak: true,
          dataOrigin: true, codingProfile: { select: { platform: true, username: true } },
        },
      }),
      prisma.connectedIntegration.findUnique({
        where: { userId_provider: { userId, provider: 'github' } },
        select: { externalUsername: true, cachedSnapshot: true, lastSyncedAt: true },
      }),
    ]);
    const snapshot = github?.cachedSnapshot;
    return {
      codingPlatforms: stats.map(({ codingProfile, ...row }) => ({ ...codingProfile, ...row })),
      githubSummary: snapshot ? {
        username: github.externalUsername,
        lastSyncedAt: github.lastSyncedAt,
        snapshot: {
          publicRepos: snapshot.publicRepos, totalStars: snapshot.totalStars,
          languageDistribution: snapshot.languageDistribution?.slice(0, 6),
        },
      } : null,
    };
  },
  async tasks(userId) {
    return prisma.task.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, take: 6,
      select: { id: true, title: true, category: true, isCompleted: true },
    });
  },
};

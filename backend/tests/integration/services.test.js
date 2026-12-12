import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@placepilot/backend/lib/prisma';
import { auth } from '@placepilot/backend/lib/auth';
import {
  createApplication,
  changeApplicationStatus,
  getApplicationDetail,
  updateApplication,
  deleteApplication,
} from '@placepilot/backend/server/services/applications';
import { computeAnalyticsOverview } from '@placepilot/backend/server/services/analytics';
import { dashboardSections } from '@placepilot/backend/server/services/dashboard';
import { scheduleEventReminders, processDueReminders } from '@placepilot/backend/server/services/reminders';
import { dispatchNotification } from '@placepilot/backend/server/services/notifications';
import {
  addCustomRoadmapMilestone,
  generateCareerRoadmap,
  syncMilestoneToTasks,
  updateCareerRoadmapPlan,
} from '@placepilot/backend/server/services/roadmap';
import {
  assignStepProblemsToSheet,
  deleteOwnedStudySheet,
  getDsaWorkspaceData,
} from '@placepilot/backend/server/services/dsa';
import { A2Z_CURATED_PROBLEMS } from '@placepilot/backend/constants/dsa-a2z';

describe('Database & Service Integration Tests (placepilot_test)', () => {
  const userAId = `int-user-a-${Date.now()}`;
  const userBId = `int-user-b-${Date.now()}`;

  beforeAll(async () => {
    await prisma.user.createMany({
      data: [
        { id: userAId, email: `${userAId}@test.local`, name: 'Integration User A', role: 'STUDENT' },
        { id: userBId, email: `${userBId}@test.local`, name: 'Integration User B', role: 'STUDENT' },
      ],
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
    await prisma.$disconnect();
  });

  it('creates an application, records status transitions, enforces ownership, and computes analytics', async () => {
    const app = await createApplication(userAId, {
      companyName: 'TestScale Corp',
      jobTitle: 'SDE I',
      status: 'APPLIED',
      employmentType: 'FULL_TIME',
      category: 'OFF_CAMPUS',
      workMode: 'HYBRID',
      requiredSkills: ['Node.js', 'PostgreSQL'],
    });

    const moved = await changeApplicationStatus(userAId, app.id, {
      status: 'TECHNICAL_INTERVIEW',
      note: 'Passed OA',
    });
    expect(moved.status).toBe('TECHNICAL_INTERVIEW');

    const deadline = new Date(Date.now() + 48 * 3600_000).toISOString();
    await updateApplication(userAId, app.id, { deadline });
    const linkedEvent = { userId: userAId, sourceEntityType: 'JobApplication', sourceEntityId: app.id };
    const event = await prisma.calendarEvent.findFirst({ where: linkedEvent });
    expect(event.startAt.toISOString()).toBe(deadline);

    const detail = await getApplicationDetail(userAId, app.id);
    expect(detail.statusHistory.length).toBe(2);

    // User B must be blocked from accessing User A's application
    await expect(getApplicationDetail(userBId, app.id)).rejects.toThrow();

    const analytics = await computeAnalyticsOverview(userAId);
    expect(analytics.kpis.totalApplications).toBe(1);
    expect(analytics.kpis.appToInterviewRate).toBe(100);
    expect(analytics.kpis.avgResponseDays).toBe(0);

    const [summary, pipeline, charts, unrelated, report] = await Promise.all([
      dashboardSections.summary(userAId, 'summary'),
      dashboardSections.pipeline(userAId),
      dashboardSections.charts(userAId),
      dashboardSections.summary(userBId, 'summary'),
      computeAnalyticsOverview(userAId, { company: 'TESTSCALE' }, { includeWidgets: false }),
    ]);
    expect(analytics.kpis).toMatchObject(summary);
    expect(pipeline.recentApplications).toEqual([{
      id: app.id, companyName: 'TestScale Corp', jobTitle: 'SDE I', status: 'TECHNICAL_INTERVIEW',
    }]);
    expect(analytics.charts).toMatchObject(charts);
    expect(unrelated.totalApplications).toBe(0);
    expect(report.kpis).toEqual(analytics.kpis);
    expect(report.widgets).toBeUndefined();

    await deleteApplication(userAId, app.id);
    expect(await prisma.calendarEvent.findFirst({ where: linkedEvent })).toBeNull();
  });

  it('delivers reminders idempotently without duplicate notifications', async () => {
    const calEvent = await prisma.calendarEvent.create({
      data: {
        userId: userAId,
        title: 'Integration Deadline Test',
        eventType: 'DEADLINE',
        startAt: new Date(Date.now() + 25 * 60 * 60 * 1000),
      },
    });

    const reminders = await scheduleEventReminders({
      userId: userAId,
      calendarEventId: calEvent.id,
      title: calEvent.title,
      eventStartAt: calEvent.startAt,
      offsets: ['1d'],
    });
    expect(reminders.length).toBe(1);

    // Move scheduledFor into the past to simulate due time and run processor twice
    await prisma.reminder.update({
      where: { id: reminders[0].id },
      data: { scheduledFor: new Date(Date.now() - 1000) },
    });

    const firstRun = await processDueReminders(new Date());
    const secondRun = await processDueReminders(new Date());
    expect(firstRun.processed).toBeGreaterThanOrEqual(1);
    expect(secondRun.processed).toBe(0);

    const notifs = await prisma.notification.findMany({
      where: { userId: userAId, dedupeKey: `notif:${reminders[0].dedupeKey}` },
    });
    expect(notifs.length).toBe(1);
  });

  it('deduplicates repeated event-driven notifications by dedupeKey', async () => {
    const key = `dedupe-test-${Date.now()}`;
    await dispatchNotification({ userId: userAId, category: 'CODING_GOAL', title: 'Streak', body: 'Keep going', dedupeKey: key });
    await dispatchNotification({ userId: userAId, category: 'CODING_GOAL', title: 'Streak', body: 'Keep going', dedupeKey: key });

    const count = await prisma.notification.count({ where: { dedupeKey: key } });
    expect(count).toBe(1);
  });

  it('generates persisted career roadmap, rescales pace, syncs tasks idempotently, and enforces ownership', async () => {
    await prisma.userSkill.createMany({
      data: [
        { userId: userAId, name: 'Node.js', category: 'Technical', proficiency: 4 },
        { userId: userAId, name: 'PostgreSQL', category: 'Technical', proficiency: 4 },
      ],
      skipDuplicates: true,
    });

    const firstRoadmap = await generateCareerRoadmap({
      userId: userAId,
      targetRole: 'BACKEND_DEVELOPER',
      durationDays: 30,
      hoursPerWeek: 12,
    });
    expect(firstRoadmap.milestones.length).toBe(4);
    expect(firstRoadmap.isActive).toBe(true);
    expect(firstRoadmap.currentSkills).toEqual(['Node.js', 'PostgreSQL']);

    const secondRoadmap = await generateCareerRoadmap({
      userId: userAId,
      targetRole: 'FULLSTACK_DEVELOPER',
      durationDays: 60,
      hoursPerWeek: 15,
    });
    expect(secondRoadmap.milestones.length).toBe(8);
    expect(secondRoadmap.isActive).toBe(true);

    const refreshedFirst = await prisma.careerRoadmap.findUnique({ where: { id: firstRoadmap.id } });
    expect(refreshedFirst.isActive).toBe(false);

    // Ownership check on roadmap modification
    await expect(
      updateCareerRoadmapPlan({ userId: userBId, roadmapId: secondRoadmap.id, hoursPerWeek: 24 })
    ).rejects.toThrow();

    // Rescale pace and verify incomplete milestones adapt
    const adjusted = await updateCareerRoadmapPlan({
      userId: userAId,
      roadmapId: secondRoadmap.id,
      hoursPerWeek: 24,
      refreshSkillGap: true,
    });
    expect(adjusted.hoursPerWeek).toBe(24);
    expect(adjusted.milestones[0].dsaGoal).toContain('8');

    // Add custom milestone and idempotently sync tasks
    const customMs = await addCustomRoadmapMilestone({
      userId: userAId,
      roadmapId: secondRoadmap.id,
      input: {
        weekNumber: 9,
        title: 'Production Reliability & Load Testing',
        description: 'Run k6 benchmarks and trace slow queries',
        topics: ['Observability', 'SQL EXPLAIN'],
        projects: ['Publish benchmark report'],
        dsaGoal: 'Solve 4 heap & graph drills',
      },
    });
    expect(customMs.weekNumber).toBe(9);

    const firstSync = await syncMilestoneToTasks({ userId: userAId, milestoneId: customMs.id });
    const repeatSync = await syncMilestoneToTasks({ userId: userAId, milestoneId: customMs.id });
    expect(firstSync.createdCount).toBe(2);
    expect(repeatSync.createdCount).toBe(0);
    expect(repeatSync.alreadySyncedCount).toBe(2);
  });

  it('auto-seeds A2Z DSA curriculum, recommends starter problems, assigns steps to sheets, and isolates ownership', async () => {
    const workspace = await getDsaWorkspaceData(userAId);
    expect(workspace.steps.length).toBe(18);
    expect(workspace.summary.curatedTotal).toBe(A2Z_CURATED_PROBLEMS.length);
    expect(workspace.recommendations.items.length).toBeGreaterThanOrEqual(3);
    expect(workspace.recommendations.items[0].stepNumber).toBe(1);

    const sheet = await prisma.studySheet.create({
      data: { userId: userAId, title: 'Step 2 Sorting Sprint', dailyTarget: 2 },
    });

    await expect(
      assignStepProblemsToSheet({ userId: userBId, sheetId: sheet.id, stepNumber: 2 })
    ).rejects.toThrow();

    const assigned = await assignStepProblemsToSheet({ userId: userAId, sheetId: sheet.id, stepNumber: 2 });
    expect(assigned.assignedCount).toBeGreaterThanOrEqual(5);

    const afterAssign = await getDsaWorkspaceData(userAId);
    const createdSheet = afterAssign.studySheets.find((s) => s.id === sheet.id);
    expect(createdSheet.totalProblems).toBe(assigned.assignedCount);

    await expect(deleteOwnedStudySheet({ userId: userBId, sheetId: sheet.id })).rejects.toThrow();
    await deleteOwnedStudySheet({ userId: userAId, sheetId: sheet.id });
    expect(await prisma.studySheet.findUnique({ where: { id: sheet.id } })).toBeNull();
  });

  it('registers user via Better Auth handler and enforces non-admin role', async () => {
    const email = `ba.int.${Date.now()}@test.local`;
    const res = await auth.handler(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
        body: JSON.stringify({ name: 'BA Int User', email, password: 'StrongPassword123!' }),
      })
    );
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.user?.email).toBe(email);

    const dbUser = await prisma.user.findUnique({ where: { email } });
    expect(dbUser?.role).toBe('STUDENT');
    await prisma.user.delete({ where: { email } });
  });
});

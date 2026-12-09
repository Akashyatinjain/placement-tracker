import { CAREER_TRACKS } from '@placepilot/backend/constants';
import { prisma } from '@placepilot/backend/lib/prisma';

export async function generateCareerRoadmap({ userId, targetRole, durationDays = 60, hoursPerWeek = 15 }) {
  const track =
    CAREER_TRACKS.find(
      (t) => t.id === targetRole || t.name.toLowerCase() === String(targetRole || '').toLowerCase()
    ) || CAREER_TRACKS[2];

  const userSkills = await prisma.userSkill.findMany({
    where: { userId },
    select: { name: true },
  });
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    select: { programmingLanguages: true },
  });

  const owned = new Set([
    ...userSkills.map((s) => s.name.trim().toLowerCase()),
    ...(profile?.programmingLanguages || []).map((l) => l.trim().toLowerCase()),
  ]);

  const currentSkills = [];
  const missingSkills = [];
  for (const skill of track.coreSkills) {
    const norm = skill.toLowerCase();
    const has = Array.from(owned).some((o) => o === norm || o.includes(norm) || norm.includes(o));
    if (has) currentSkills.push(skill);
    else missingSkills.push(skill);
  }

  const totalWeeks = durationDays === 30 ? 4 : durationDays === 90 ? 12 : 8;
  const focusQueue = missingSkills.length > 0 ? missingSkills : track.coreSkills;

  const milestonesData = [];
  for (let w = 1; w <= totalWeeks; w += 1) {
    const skillChunk = [
      focusQueue[(w - 1) % focusQueue.length],
      focusQueue[w % focusQueue.length],
    ].filter((v, i, arr) => v && arr.indexOf(v) === i);

    let phaseTitle = `Core Foundations: ${skillChunk.join(' & ')}`;
    let dsaGoal = `Solve ${Math.max(4, Math.round(hoursPerWeek / 3))} medium DSA problems`;
    let projects = [`Build focused mini-module demonstrating ${skillChunk[0]}`];

    if (w > Math.ceil(totalWeeks * 0.65)) {
      phaseTitle = `Mock Interviews & Capstone Polish (${skillChunk[0]})`;
      dsaGoal = `Complete 2 timed OA simulations + spaced repetition review`;
      projects = [`Deploy capstone project for ${track.name} with README & automated tests`];
    } else if (w > Math.ceil(totalWeeks * 0.35)) {
      phaseTitle = `Applied Architecture & Deep Dive: ${skillChunk.join(' & ')}`;
      projects = [`Integrate ${skillChunk.join(' + ')} into portfolio project`];
    }

    milestonesData.push({
      weekNumber: w,
      title: phaseTitle,
      description: `Allocated ~${hoursPerWeek} hrs/week covering ${skillChunk.join(', ')}, system fundamentals, and interview drills.`,
      topics: skillChunk,
      projects,
      dsaGoal,
      sortOrder: w,
    });
  }

  const roadmap = await prisma.careerRoadmap.create({
    data: {
      userId,
      targetRole: track.name,
      durationDays,
      currentSkills,
      missingSkills,
      hoursPerWeek,
      milestones: {
        create: milestonesData,
      },
    },
    include: {
      milestones: { orderBy: { weekNumber: 'asc' } },
    },
  });

  return roadmap;
}

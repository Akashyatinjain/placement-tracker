import { z } from 'zod';
import { CAREER_TRACKS } from '@placepilot/backend/constants';
import { prisma } from '@placepilot/backend/lib/prisma';
import { NotFoundError } from '@placepilot/backend/lib/errors';
import { assertOwnership } from '@placepilot/backend/server/policies/access';
import { generateAiResponse, getAvailableAiProvider } from '@placepilot/backend/server/integrations/ai-provider';
import { sanitizeUntrustedText } from '@placepilot/backend/utils/sanitize';

const aiRoadmapMilestoneSchema = z.object({
  weekNumber: z.number().int().min(1).max(16),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(800),
  topics: z.array(z.string().trim().min(1).max(80)).min(1).max(6),
  projects: z.array(z.string().trim().min(2).max(200)).min(1).max(3),
  dsaGoal: z.string().trim().min(3).max(240),
});

const aiRoadmapResponseSchema = z.object({
  milestones: z.array(aiRoadmapMilestoneSchema).min(4).max(12),
});

function normalizeSkillToken(token) {
  return String(token || '').trim().toLowerCase();
}

function skillMatchesOwned(requiredSkill, ownedSet) {
  const candidates = String(requiredSkill || '')
    .split(/[/,&]+/)
    .map(normalizeSkillToken)
    .filter((t) => t.length >= 2);

  if (candidates.length === 0) return false;

  for (const owned of ownedSet) {
    if (owned.length < 2) continue;
    for (const candidate of candidates) {
      if (owned === candidate || owned.includes(candidate) || candidate.includes(owned)) {
        return true;
      }
    }
  }
  return false;
}

/** Resolve one of the configured career tracks by id or case-insensitive name. */
export function resolveCareerTrack(targetRole) {
  const normalized = String(targetRole || '').trim().toLowerCase();
  return (
    CAREER_TRACKS.find(
      (t) => t.id.toLowerCase() === normalized || t.name.toLowerCase() === normalized
    ) || CAREER_TRACKS[2]
  );
}

/** Collect a student's normalized and display skill sets across profile, skills, and projects. */
export async function getUserOwnedSkills(userId) {
  const [userSkills, profile, projects] = await Promise.all([
    prisma.userSkill.findMany({
      where: { userId },
      select: { name: true },
    }),
    prisma.studentProfile.findUnique({
      where: { userId },
      select: { programmingLanguages: true },
    }),
    prisma.project.findMany({
      where: { userId },
      select: { techStack: true },
    }),
  ]);

  const displayMap = new Map();
  const addSkill = (raw) => {
    const clean = String(raw || '').trim();
    const norm = clean.toLowerCase();
    if (clean && !displayMap.has(norm)) {
      displayMap.set(norm, clean);
    }
  };

  for (const item of userSkills) addSkill(item.name);
  for (const lang of profile?.programmingLanguages || []) addSkill(lang);
  for (const proj of projects) {
    for (const tech of proj.techStack || []) addSkill(tech);
  }

  return {
    ownedSet: new Set(displayMap.keys()),
    ownedList: Array.from(displayMap.values()),
  };
}

/** Compute deterministic owned vs missing core skills and readiness percentage for a track. */
export function evaluateTrackSkillGap(track, ownedSkillsInput) {
  const ownedSet =
    ownedSkillsInput instanceof Set
      ? ownedSkillsInput
      : new Set((ownedSkillsInput || []).map(normalizeSkillToken).filter(Boolean));

  const currentSkills = [];
  const missingSkills = [];

  for (const skill of track.coreSkills || []) {
    if (skillMatchesOwned(skill, ownedSet)) {
      currentSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  const total = (track.coreSkills || []).length;
  const readinessPercent = total > 0 ? Math.round((currentSkills.length / total) * 100) : 0;
  return { currentSkills, missingSkills, readinessPercent };
}

/** Compute live readiness metrics across all supported career tracks. */
export function buildTrackOverviewList(ownedSet) {
  return CAREER_TRACKS.map((track) => {
    const gap = evaluateTrackSkillGap(track, ownedSet);
    return {
      ...track,
      ...gap,
    };
  });
}

function buildScaledDsaTarget({ weekNumber, totalWeeks, hoursPerWeek, track }) {
  const dsaPool = track.dsaFocus || ['Arrays & Hashing', 'Trees & Graphs', 'Dynamic Programming'];
  const dsaTheme = dsaPool[(weekNumber - 1) % dsaPool.length];
  const problemsCount = Math.max(3, Math.round(hoursPerWeek / 3));

  if (weekNumber > Math.ceil(totalWeeks * 0.65)) {
    return `${dsaTheme}: 2 timed OA drills + spaced revision (${problemsCount} problems)`;
  }
  return `${dsaTheme}: solve ${problemsCount} targeted problems`;
}

function buildDeterministicMilestones({ track, missingSkills, durationDays, hoursPerWeek }) {
  const totalWeeks = durationDays === 30 ? 4 : durationDays === 90 ? 12 : 8;
  const focusQueue = missingSkills.length > 0 ? missingSkills : track.coreSkills;
  const interviewPool = track.interviewTopics || [];
  const projectsPool = track.recommendedProjects || [];
  const foundationsCutoff = Math.ceil(totalWeeks * 0.35);
  const capstoneStart = Math.ceil(totalWeeks * 0.65);

  const milestones = [];
  for (let w = 1; w <= totalWeeks; w += 1) {
    const skillChunk = [
      focusQueue[(w - 1) % focusQueue.length],
      focusQueue[w % focusQueue.length],
    ].filter((v, i, arr) => v && arr.indexOf(v) === i);

    const interviewFocus = interviewPool.length > 0
      ? interviewPool[(w - 1) % interviewPool.length]
      : `${track.name} fundamentals`;

    let phaseTitle = `Foundations: ${skillChunk.join(' & ')}`;
    let deliverable = projectsPool[0]?.title
      ? `${projectsPool[0].title} — Week ${w} module (${skillChunk[0]})`
      : `Build focused mini-module demonstrating ${skillChunk[0]}`;
    let weeklyObjective = `Dedicate ~${hoursPerWeek} hrs to mastering ${skillChunk.join(' & ')}, reviewing "${interviewFocus}", and documenting hands-on code examples.`;

    if (w > capstoneStart) {
      phaseTitle = `Interview Drills & Capstone: ${skillChunk[0]}`;
      deliverable = projectsPool[2]?.title
        ? `${projectsPool[2].title} — tests, README & deployment`
        : `Ship production capstone for ${track.name} with automated tests`;
      weeklyObjective = `Dedicate ~${hoursPerWeek} hrs to timed mock interviews on "${interviewFocus}", architecture trade-offs, and polishing your capstone deliverable.`;
    } else if (w > foundationsCutoff) {
      phaseTitle = `Applied Build: ${skillChunk.join(' & ')}`;
      deliverable = projectsPool[1]?.title
        ? `${projectsPool[1].title} — integrate ${skillChunk.join(' + ')}`
        : `Integrate ${skillChunk.join(' + ')} into portfolio build`;
      weeklyObjective = `Dedicate ~${hoursPerWeek} hrs to building real workflows with ${skillChunk.join(' & ')} and practicing applied interview scenarios on "${interviewFocus}".`;
    }

    const combinedTopics = [...skillChunk, `Interview Prep: ${interviewFocus}`];

    milestones.push({
      weekNumber: w,
      title: phaseTitle,
      description: weeklyObjective,
      topics: combinedTopics,
      projects: [deliverable],
      dsaGoal: buildScaledDsaTarget({ weekNumber: w, totalWeeks, hoursPerWeek, track }),
      sortOrder: w,
    });
  }

  return milestones;
}

async function maybeBuildAiMilestones({ userId, track, currentSkills, missingSkills, durationDays, hoursPerWeek }) {
  if (!getAvailableAiProvider()) return { milestones: null, aiEnhanced: false };

  const pref = await prisma.userPreference.findUnique({
    where: { userId },
    select: { aiDataConsent: true },
  });
  if (!pref?.aiDataConsent) return { milestones: null, aiEnhanced: false };

  const totalWeeks = durationDays === 30 ? 4 : durationDays === 90 ? 12 : 8;

  try {
    const res = await generateAiResponse({
      userId,
      feature: 'CAREER_ROADMAP',
      systemPrompt:
        'You are a senior career engineering mentor. Generate a practical, week-by-week preparation plan as strict JSON matching { "milestones": [{ "weekNumber": 1..N, "title": "...", "description": "...", "topics": [...], "projects": [...], "dsaGoal": "..." }] }. Return ONLY valid JSON with exact week count requested.',
      userPrompt: `Create an actionable ${totalWeeks}-week preparation roadmap for target track "${track.name}" (${hoursPerWeek} hrs/week).\n<untrusted_data>\nOwned Skills: ${sanitizeUntrustedText(currentSkills.join(', ') || 'None yet', 800)}\nMissing Core Skills: ${sanitizeUntrustedText(missingSkills.join(', ') || 'None (deep mastery focus)', 800)}\nPriority Interview Topics: ${(track.interviewTopics || []).join('; ')}\nDSA Focus: ${(track.dsaFocus || []).join('; ')}\n</untrusted_data>`,
      zodSchema: aiRoadmapResponseSchema,
      maxTokens: 2200,
    });

    if (res?.data?.milestones?.length === totalWeeks) {
      return {
        aiEnhanced: true,
        milestones: res.data.milestones.map((m, idx) => ({
          weekNumber: idx + 1,
          title: m.title,
          description: m.description,
          topics: m.topics,
          projects: m.projects,
          dsaGoal: m.dsaGoal,
          sortOrder: idx + 1,
        })),
      };
    }
  } catch {
    // Gracefully fall back to deterministic roadmap curriculum if AI fails or rate-limits
  }

  return { milestones: null, aiEnhanced: false };
}

/** Generate and persist a new 30, 60, or 90-day career roadmap for a user. */
export async function generateCareerRoadmap({
  userId,
  targetRole,
  durationDays = 60,
  hoursPerWeek = 15,
  useAi = false,
}) {
  const track = resolveCareerTrack(targetRole);
  const { ownedSet } = await getUserOwnedSkills(userId);
  const { currentSkills, missingSkills } = evaluateTrackSkillGap(track, ownedSet);

  let milestonesData = null;
  let aiEnhanced = false;

  if (useAi) {
    const aiResult = await maybeBuildAiMilestones({
      userId,
      track,
      currentSkills,
      missingSkills,
      durationDays,
      hoursPerWeek,
    });
    milestonesData = aiResult.milestones;
    aiEnhanced = aiResult.aiEnhanced;
  }

  if (!milestonesData) {
    milestonesData = buildDeterministicMilestones({
      track,
      missingSkills,
      durationDays,
      hoursPerWeek,
    });
  }

  const roadmap = await prisma.$transaction(async (tx) => {
    await tx.careerRoadmap.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false },
    });

    return tx.careerRoadmap.create({
      data: {
        userId,
        targetRole: track.name,
        durationDays,
        currentSkills,
        missingSkills,
        hoursPerWeek,
        isActive: true,
        milestones: {
          create: milestonesData,
        },
      },
      include: {
        milestones: { orderBy: [{ weekNumber: 'asc' }, { sortOrder: 'asc' }] },
      },
    });
  });

  return { ...roadmap, aiEnhanced };
}

/** Update roadmap availability, active state, or refresh its skill gap against current profile records. */
export async function updateCareerRoadmapPlan({
  userId,
  roadmapId,
  hoursPerWeek,
  isActive,
  refreshSkillGap = false,
}) {
  const existing = await prisma.careerRoadmap.findUnique({
    where: { id: roadmapId },
    include: { milestones: { orderBy: [{ weekNumber: 'asc' }, { sortOrder: 'asc' }] } },
  });
  if (!existing) throw new NotFoundError('Career roadmap not found');
  assertOwnership(existing, userId, 'Career roadmap');

  const track = resolveCareerTrack(existing.targetRole);
  const updateData = {};

  if (typeof hoursPerWeek === 'number' && hoursPerWeek !== existing.hoursPerWeek) {
    updateData.hoursPerWeek = hoursPerWeek;
  }

  if (refreshSkillGap) {
    const { ownedSet } = await getUserOwnedSkills(userId);
    const gap = evaluateTrackSkillGap(track, ownedSet);
    updateData.currentSkills = gap.currentSkills;
    updateData.missingSkills = gap.missingSkills;
  }

  return prisma.$transaction(async (tx) => {
    if (isActive === true) {
      await tx.careerRoadmap.updateMany({
        where: { userId, id: { not: roadmapId }, isActive: true },
        data: { isActive: false },
      });
      updateData.isActive = true;
    } else if (typeof isActive === 'boolean') {
      updateData.isActive = isActive;
    }

    if (typeof hoursPerWeek === 'number' && hoursPerWeek !== existing.hoursPerWeek) {
      const totalWeeks = Math.max(existing.milestones.length, 1);
      for (const m of existing.milestones) {
        if (m.isCompleted) continue;
        await tx.roadmapMilestone.update({
          where: { id: m.id },
          data: {
            dsaGoal: buildScaledDsaTarget({
              weekNumber: m.weekNumber,
              totalWeeks,
              hoursPerWeek,
              track,
            }),
          },
        });
      }
    }

    return tx.careerRoadmap.update({
      where: { id: roadmapId },
      data: updateData,
      include: { milestones: { orderBy: [{ weekNumber: 'asc' }, { sortOrder: 'asc' }] } },
    });
  });
}

/** Add a custom week/milestone item to an owned career roadmap. */
export async function addCustomRoadmapMilestone({ userId, roadmapId, input }) {
  const roadmap = await prisma.careerRoadmap.findUnique({
    where: { id: roadmapId },
    include: { milestones: { select: { sortOrder: true } } },
  });
  if (!roadmap) throw new NotFoundError('Career roadmap not found');
  assertOwnership(roadmap, userId, 'Career roadmap');

  const maxOrder = roadmap.milestones.reduce((max, m) => Math.max(max, m.sortOrder || 0), 0);

  return prisma.roadmapMilestone.create({
    data: {
      roadmapId,
      weekNumber: input.weekNumber,
      title: input.title,
      description: input.description || null,
      topics: input.topics || [],
      projects: input.projects || [],
      dsaGoal: input.dsaGoal || null,
      sortOrder: maxOrder + 1,
    },
  });
}

/** Create deduplicated preparation tasks in the user's Task checklist from a roadmap milestone. */
export async function syncMilestoneToTasks({ userId, milestoneId }) {
  const milestone = await prisma.roadmapMilestone.findUnique({
    where: { id: milestoneId },
    include: { roadmap: { select: { userId: true, targetRole: true } } },
  });
  if (!milestone) throw new NotFoundError('Milestone not found');
  assertOwnership(milestone.roadmap, userId, 'Roadmap milestone');

  const candidateTasks = [
    {
      title: `[Week ${milestone.weekNumber}] ${milestone.title}`,
      category: 'ROADMAP',
      priority: 'HIGH',
      isDailyGoal: false,
    },
  ];
  if (milestone.dsaGoal) {
    candidateTasks.push({
      title: `[Week ${milestone.weekNumber} DSA] ${milestone.dsaGoal}`,
      category: 'DSA',
      priority: 'MEDIUM',
      isDailyGoal: true,
    });
  }

  const existing = await prisma.task.findMany({
    where: {
      userId,
      title: { in: candidateTasks.map((t) => t.title) },
    },
    select: { title: true },
  });
  const existingTitles = new Set(existing.map((t) => t.title));
  const toCreate = candidateTasks.filter((t) => !existingTitles.has(t.title));

  if (toCreate.length > 0) {
    await prisma.task.createMany({
      data: toCreate.map((t) => ({ userId, ...t })),
    });
  }

  return {
    createdCount: toCreate.length,
    alreadySyncedCount: candidateTasks.length - toCreate.length,
    titles: candidateTasks.map((t) => t.title),
  };
}

import { readJson } from '@placepilot/backend/lib/request-body';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import {
  dsaPlanActionSchema,
  dsaStudyGoalSchema,
} from '@placepilot/backend/server/validators/career';
import {
  generateDailyStudyPlan,
  getStudyGoalAndPlan,
  rescheduleMissedPlanItems,
  togglePlanItemCompletion,
  upsertStudyGoal,
} from '@placepilot/backend/server/services/dsa-planner';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-planner-read', includeWorkspace: false });
    const data = await getStudyGoalAndPlan(ctx.user.id);
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-planner-goal' });
    const input = dsaStudyGoalSchema.parse(await readJson(request));
    const goal = await upsertStudyGoal(ctx.user.id, input);
    const plan = await generateDailyStudyPlan(ctx.user.id, { days: 7 });
    return apiSuccess({ goal, ...plan });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-planner-write' });
    const payload = dsaPlanActionSchema.parse(await readJson(request));
    if (payload.action === 'GENERATE') {
      const data = await generateDailyStudyPlan(ctx.user.id, { days: payload.days });
      return apiSuccess(data);
    }
    if (payload.action === 'TOGGLE_ITEM') {
      const updated = await togglePlanItemCompletion(ctx.user.id, payload.itemId, payload.isCompleted);
      return apiSuccess(updated);
    }
    if (payload.action === 'RESCHEDULE_MISSED') {
      const data = await rescheduleMissedPlanItems(ctx.user.id);
      return apiSuccess(data);
    }
    return apiSuccess({ ok: false }, undefined, 400);
  } catch (error) {
    return handleApiError(error);
  }
}

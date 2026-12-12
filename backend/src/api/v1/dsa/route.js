import { z } from 'zod';
import { readJson } from '@placepilot/backend/lib/request-body';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import {
  dsaProblemSchema,
  dsaProgressSchema,
  dsaRevisionRateSchema,
  dsaSheetCreateSchema,
} from '@placepilot/backend/server/validators/career';
import {
  assignStepProblemsToSheet,
  createCustomProblem,
  deleteOwnedCustomProblem,
  getDsaOverviewData,
  recordProblemProgress,
} from '@placepilot/backend/server/services/dsa';
import { mutateStudySheet } from '@placepilot/backend/server/services/dsa-sheets';
import { recordRevisionRating } from '@placepilot/backend/server/services/dsa-revisions';
import { matchExternalSubmissionToCatalog } from '@placepilot/backend/server/integrations/providers';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('CREATE_PROBLEM'), ...dsaProblemSchema.shape }),
  z.object({ action: z.literal('UPDATE_PROGRESS'), ...dsaProgressSchema.shape }),
  z.object({ action: z.literal('CREATE_SHEET'), ...dsaSheetCreateSchema.shape }),
  z.object({ action: z.literal('DELETE_PROBLEM'), problemId: z.string().min(1) }),
  z.object({ action: z.literal('DELETE_SHEET'), studySheetId: z.string().min(1) }),
  z.object({
    action: z.literal('ADD_STEP_TO_SHEET'),
    studySheetId: z.string().min(1),
    stepNumber: z.coerce.number().int().min(1).max(18),
  }),
  z.object({ action: z.literal('RATE_REVISION'), ...dsaRevisionRateSchema.shape }),
  z.object({
    action: z.literal('MATCH_EXTERNAL_URL'),
    problemUrl: z.string().url(),
    platform: z.string().optional(),
  }),
]);

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-read', includeWorkspace: false });
    const data = await getDsaOverviewData(ctx.user.id);
    return apiSuccess(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-write' });
    const payload = actionSchema.parse(await readJson(request));

    if (payload.action === 'CREATE_PROBLEM') {
      const problem = await createCustomProblem(ctx.user.id, payload);
      return apiSuccess(problem, undefined, 201);
    }

    if (payload.action === 'UPDATE_PROGRESS') {
      const progress = await recordProblemProgress(ctx.user.id, payload);
      return apiSuccess(progress);
    }

    if (payload.action === 'CREATE_SHEET') {
      const sheet = await mutateStudySheet(ctx.user.id, {
        action: 'CREATE',
        title: payload.title,
        description: payload.description,
        dailyTarget: payload.dailyTarget,
        problemIds: payload.problemIds,
      });
      return apiSuccess(sheet, undefined, 201);
    }

    if (payload.action === 'DELETE_PROBLEM') {
      const res = await deleteOwnedCustomProblem(ctx.user.id, payload.problemId);
      return apiSuccess(res);
    }

    if (payload.action === 'DELETE_SHEET') {
      const res = await mutateStudySheet(ctx.user.id, {
        action: 'DELETE',
        studySheetId: payload.studySheetId,
      });
      return apiSuccess(res);
    }

    if (payload.action === 'ADD_STEP_TO_SHEET') {
      const res = await assignStepProblemsToSheet(ctx.user.id, payload);
      return apiSuccess(res);
    }

    if (payload.action === 'RATE_REVISION') {
      const res = await recordRevisionRating(ctx.user.id, payload);
      return apiSuccess(res);
    }

    if (payload.action === 'MATCH_EXTERNAL_URL') {
      const matched = await matchExternalSubmissionToCatalog(payload.problemUrl, payload.platform || null);
      return apiSuccess({ matched });
    }

    return apiSuccess({ ok: false }, undefined, 400);
  } catch (error) {
    return handleApiError(error);
  }
}

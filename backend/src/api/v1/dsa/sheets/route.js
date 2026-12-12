import { readJson } from '@placepilot/backend/lib/request-body';
import { apiSuccess, handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { dsaSheetActionSchema } from '@placepilot/backend/server/validators/career';
import {
  getUserStudySheets,
  mutateStudySheet,
} from '@placepilot/backend/server/services/dsa-sheets';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-sheets-read', includeWorkspace: false });
    const sheets = await getUserStudySheets(ctx.user.id);
    return apiSuccess({ sheets });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'dsa-sheets-write' });
    const payload = dsaSheetActionSchema.parse(await readJson(request));
    const result = await mutateStudySheet(ctx.user.id, payload);
    const status = payload.action === 'CREATE' || payload.action === 'DUPLICATE' ? 201 : 200;
    return apiSuccess(result, undefined, status);
  } catch (error) {
    return handleApiError(error);
  }
}

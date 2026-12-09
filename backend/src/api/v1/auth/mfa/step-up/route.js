import { readJson } from '@placepilot/backend/lib/request-body';
import { z } from 'zod';
import { auth } from '@placepilot/backend/lib/auth';
import { prisma } from '@placepilot/backend/lib/prisma';
import { getSessionContext } from '@placepilot/backend/lib/session';
import { apiSuccess, handleApiError, UnauthorizedError, AppError } from '@placepilot/backend/lib/errors';
import { assertSameOriginIfMutating } from '@placepilot/backend/server/services/api-context';
import { enforceRateLimit } from '@placepilot/backend/lib/rate-limit';

const stepUpSchema = z.object({
  code: z.string().trim().min(6).max(20),
  isBackupCode: z.boolean().default(false),
});

export async function POST(request) {
  try {
    assertSameOriginIfMutating(request);
    const ctx = await getSessionContext(request.headers);
    if (!ctx?.user || !ctx?.session) {
      throw new UnauthorizedError('Sign in first before completing two-factor verification');
    }
    if (!ctx.user.twoFactorEnabled) {
      throw new AppError('Two-factor authentication is not enabled', 400, 'MFA_NOT_ENABLED');
    }

    await enforceRateLimit({
      prefix: 'mfa-stepup',
      identifier: ctx.user.id,
      limit: 10,
      windowSeconds: 300,
    });

    const body = stepUpSchema.parse(await readJson(request));

    const verify = body.isBackupCode ? auth.api.verifyBackupCode : auth.api.verifyTOTP;
    const result = await verify({ body: { code: body.code }, headers: request.headers }).catch((error) => {
      if ([400, 401].includes(error?.statusCode)) return null;
      throw error;
    });
    if (result?.user?.id !== ctx.user.id) throw new AppError('Invalid verification code', 400, 'INVALID_MFA_CODE');

    await prisma.session.update({
      where: { id: ctx.session.id, userId: ctx.user.id },
      data: { twoFactorVerified: true },
    });

    await prisma.securityEvent.create({
      data: {
        userId: ctx.user.id,
        eventType: 'MFA_STEP_UP_VERIFIED',
        severity: 'INFO',
        ipAddress: ctx.session.ipAddress,
      },
    });

    return apiSuccess({ mfaVerified: true });
  } catch (error) {
    return handleApiError(error);
  }
}

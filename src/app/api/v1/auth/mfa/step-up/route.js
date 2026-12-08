import { z } from 'zod';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getSessionContext } from '@/lib/session';
import { apiSuccess, handleApiError, UnauthorizedError, AppError } from '@/lib/errors';
import { assertSameOriginIfMutating } from '@/server/services/api-context';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';

const stepUpSchema = z.object({
  code: z.string().trim().min(6).max(20),
  isBackupCode: z.boolean().default(false),
});

export async function POST(request) {
  try {
    assertSameOriginIfMutating(request);
    const ip = getClientIp(request);
    const ctx = await getSessionContext(request.headers);
    if (!ctx?.user || !ctx?.session) {
      throw new UnauthorizedError('Sign in first before completing two-factor verification');
    }

    await enforceRateLimit({
      prefix: 'mfa-stepup',
      identifier: `${ctx.user.id}:${ip}`,
      limit: 10,
      windowSeconds: 300,
    });

    const body = stepUpSchema.parse(await request.json());

    if (body.isBackupCode) {
      const verifyRes = await auth.api.verifyBackupCode({
        body: { code: body.code },
        headers: request.headers,
      });
      if (!verifyRes) {
        throw new AppError('Invalid backup recovery code', 400, 'INVALID_MFA_CODE');
      }
    } else {
      const verifyRes = await auth.api.verifyTOTP({
        body: { code: body.code },
        headers: request.headers,
      });
      if (!verifyRes) {
        throw new AppError('Invalid authenticator code', 400, 'INVALID_MFA_CODE');
      }
    }

    await prisma.session.update({
      where: { id: ctx.session.id },
      data: { twoFactorVerified: true },
    });

    await prisma.securityEvent.create({
      data: {
        userId: ctx.user.id,
        eventType: 'MFA_STEP_UP_VERIFIED',
        severity: 'INFO',
        ipAddress: ip,
      },
    });

    return apiSuccess({ mfaVerified: true });
  } catch (error) {
    if (error?.status === 'BAD_REQUEST' || error?.statusCode === 400) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_MFA_CODE', message: error.message || 'Invalid verification code' } },
        { status: 400 }
      );
    }
    return handleApiError(error);
  }
}

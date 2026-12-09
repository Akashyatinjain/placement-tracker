import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(message, statusCode = 400, code = 'BAD_REQUEST', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class StepUpMfaRequiredError extends AppError {
  constructor(message = 'Two-factor verification required to continue') {
    super(message, 403, 'MFA_VERIFICATION_REQUIRED');
  }
}

export class RecentAuthRequiredError extends AppError {
  constructor(message = 'Please reauthenticate recently before performing this sensitive action') {
    super(message, 403, 'RECENT_AUTH_REQUIRED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to access this resource') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT');
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests, please try again later', retryAfter = 60) {
    super(message, 429, 'RATE_LIMITED', { retryAfter });
  }
}

export function apiSuccess(data, meta = undefined, status = 200) {
  return NextResponse.json(
    meta ? { success: true, data, meta } : { success: true, data },
    { status, headers: { 'Cache-Control': 'no-store' } }
  );
}

export function handleApiError(error) {
  if (error instanceof AppError) {
    const headers = error.details?.retryAfter
      ? { 'Retry-After': String(error.details.retryAfter) }
      : undefined;
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode, headers }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Input validation failed',
          details: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      },
      { status: 400 }
    );
  }

  // Prisma known constraint errors without leaking database schema details
  if (error && typeof error === 'object' && error.code === 'P2002') {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'UNIQUE_CONSTRAINT',
          message: 'A record with these unique details already exists',
        },
      },
      { status: 409 }
    );
  }

  if (error && typeof error === 'object' && error.code === 'P2025') {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record could not be found',
        },
      },
      { status: 404 }
    );
  }

  if (error?.code === 'P2003') {
    return handleApiError(new AppError('A linked record is missing or still in use', 409, 'REFERENCE_CONFLICT'));
  }

  if (error?.code === 'P2034') {
    return handleApiError(new ConflictError('Another update was saved at the same time. Please retry.'));
  }

  if (process.env.NODE_ENV !== 'production') {
    console.error('[API_ERROR]', error);
  }

  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected server error occurred',
      },
    },
    { status: 500 }
  );
}

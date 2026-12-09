import { NextResponse } from 'next/server';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { readLocalPrivateObject } from '@placepilot/backend/lib/storage';
import { handleApiError, ForbiddenError } from '@placepilot/backend/lib/errors';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'files-download' });
    const url = new URL(request.url);
    const key = url.searchParams.get('key') || '';
    const exp = url.searchParams.get('exp') || '';
    const sig = url.searchParams.get('sig') || '';

    // Prevent IDOR: ensure key belongs to this authenticated user's prefix
    if (!key.startsWith(`users/${ctx.user.id}/`)) {
      throw new ForbiddenError('Access denied to requested file');
    }

    const buffer = await readLocalPrivateObject({ storageKey: key, exp, sig });
    const isPdf = key.toLowerCase().endsWith('.pdf');
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': isPdf
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${key.split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store, private',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

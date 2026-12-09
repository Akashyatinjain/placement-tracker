import { NextResponse } from 'next/server';
import { handleApiError } from '@placepilot/backend/lib/errors';
import { requireApiSession } from '@placepilot/backend/server/services/api-context';
import { exportApplicationsCsv } from '@placepilot/backend/server/services/applications';

export async function GET(request) {
  try {
    const ctx = await requireApiSession(request, { ratePrefix: 'apps-export' });
    const csv = await exportApplicationsCsv(ctx.user.id);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="placepilot-applications.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

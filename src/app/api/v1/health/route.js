import { prisma } from '@/lib/prisma';
import { apiSuccess } from '@/lib/errors';

export async function GET() {
  let dbStatus = 'healthy';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'unreachable';
  }

  return apiSuccess({
    status: dbStatus === 'healthy' ? 'ok' : 'degraded',
    database: dbStatus,
    timestamp: new Date().toISOString(),
  }, undefined, dbStatus === 'healthy' ? 200 : 503);
}

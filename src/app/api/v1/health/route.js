import { prisma } from '@/lib/prisma';
import { getProviderCapabilities } from '@/config/env';
import { apiSuccess } from '@/lib/errors';

export async function GET() {
  let dbStatus = 'healthy';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'unreachable';
  }

  const caps = getProviderCapabilities();
  return apiSuccess({
    status: dbStatus === 'healthy' ? 'ok' : 'degraded',
    database: dbStatus,
    capabilities: caps,
    timestamp: new Date().toISOString(),
  });
}

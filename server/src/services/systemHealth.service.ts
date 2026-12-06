import prisma from '../config/db.js';

export interface SystemHealthData {
  status: 'HEALTHY' | 'DEGRADED';
  database: 'CONNECTED' | 'DISCONNECTED';
  uptimeSeconds: number;
  memoryUsageMb: number;
  timestamp: string;
}

export async function getSystemHealthData(db: typeof prisma = prisma): Promise<SystemHealthData> {
  const uptimeSeconds = Math.floor(process.uptime());
  const memoryUsageMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  const timestamp = new Date().toISOString();

  try {
    await db.$queryRaw`SELECT 1`;
    return {
      status: 'HEALTHY',
      database: 'CONNECTED',
      uptimeSeconds,
      memoryUsageMb,
      timestamp,
    };
  } catch {
    return {
      status: 'DEGRADED',
      database: 'DISCONNECTED',
      uptimeSeconds,
      memoryUsageMb,
      timestamp,
    };
  }
}

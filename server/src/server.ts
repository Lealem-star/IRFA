import dotenv from 'dotenv';
dotenv.config();

import app from './app.js';
import prisma from './config/db.js';
import { ensureReferenceData } from './utils/ensureReferenceData.js';

const PORT = process.env.PORT || 5000;

async function connectWithRetry(retries = 6, delayMs = 3000): Promise<void> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`Connecting to database (attempt ${attempt}/${retries})...`);
      await prisma.$connect();
      await prisma.$queryRaw`SELECT 1`;
      console.log('Connected to database (TiDB / MySQL) successfully.');
      return;
    } catch (err: any) {
      console.warn(`Database connection attempt ${attempt} failed: ${err.message || err}`);
      if (attempt < retries) {
        console.log(`Waiting ${delayMs / 1000}s for database to wake up before retry...`);
        await new Promise((r) => setTimeout(r, delayMs));
      } else {
        throw err;
      }
    }
  }
}

async function startServer() {
  try {
    // Validate database connectivity with resilient retry (handles TiDB serverless wake-up)
    await connectWithRetry(6, 3000);

    const server = app.listen(PORT, () => {
      console.log(`Bahir Dar City Farmers Digital Fuel Coupon System server is running at http://localhost:${PORT}`);
      console.log(`Target: Bahir Dar City Administration Office of Agriculture (የባሕር ዳር ከተማ አስተዳደር ግብርና መምሪያ), Ethiopia`);
    });

    const shutdown = async () => {
      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);

    // Non-fatal startup check: ensure official Bahir Dar Sub-Cities, Kebeles, Fuel Stations, and Fuel Types are present
    try {
      const [scCount, kbCount, ftCount, stCount] = await Promise.all([
        prisma.subCity.count(),
        prisma.kebele.count(),
        prisma.fuelType.count(),
        prisma.fuelStation.count(),
      ]);
      if (scCount < 4 || kbCount < 45 || ftCount < 2 || stCount < 21) {
        const synced = await ensureReferenceData();
        console.log('Initialized official Bahir Dar reference data:', synced);
      }
    } catch (refErr: any) {
      console.warn('Reference data startup check skipped due to transient DB error (will self-heal on /meta/sub-cities):', refErr?.message || refErr);
    }
  } catch (err) {
    console.error('Failed to initialize server or database connection after retries:', err);
    process.exit(1);
  }
}

startServer();

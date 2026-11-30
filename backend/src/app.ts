import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler } from './middleware/auth.js';
import { getPool } from './db/pool.js';
import { authRouter } from './routes/auth.js';
import { museumRouter } from './routes/museum.js';
import { analyticsRouter } from './routes/analytics.js';
import { uploadRouter, UPLOAD_ROOT } from './routes/uploads.js';
import { translateRouter } from './routes/translate.js';

async function inspectUploadStorage(rootDir: string): Promise<{ status: 'up' | 'down'; fileCount: number; totalSizeMB: number }> {
  try {
    await fs.mkdir(rootDir, { recursive: true });
    await fs.access(rootDir, fs.constants.R_OK | fs.constants.W_OK);
    let fileCount = 0;
    let totalBytes = 0;
    const walk = async (dir: string): Promise<void> => {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile()) {
          const st = await fs.stat(full);
          fileCount += 1;
          totalBytes += st.size;
        }
      }
    };
    await walk(rootDir);
    return {
      status: 'up',
      fileCount,
      totalSizeMB: Math.round((totalBytes / (1024 * 1024)) * 100) / 100,
    };
  } catch {
    return { status: 'down', fileCount: 0, totalSizeMB: 0 };
  }
}

export function createApp() {
  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: '2mb' }));
  app.use('/uploads', express.static(UPLOAD_ROOT));

  app.get('/api/health', async (_req, res) => {
    const uploads = await inspectUploadStorage(UPLOAD_ROOT);
    const mem = process.memoryUsage();
    const memory = {
      rssMB: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
      heapUsedMB: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
    };
    const uptimeSec = Math.floor(process.uptime());
    const timestamp = Date.now();

    const dbStart = performance.now();
    try {
      await (await getPool()).request().query('SELECT 1 AS ok');
      const dbLatencyMs = Math.round((performance.now() - dbStart) * 10) / 10;
      const overallOk = uploads.status === 'up';
      res.json({
        status: overallOk ? 'ok' : 'degraded',
        db: 'connected',
        timestamp,
        uptimeSec,
        checks: {
          database: { status: 'up', latencyMs: dbLatencyMs },
          uploads,
          memory,
        },
      });
    } catch (e) {
      const dbLatencyMs = Math.round((performance.now() - dbStart) * 10) / 10;
      res.status(503).json({
        status: 'degraded',
        db: 'unreachable',
        error: (e as Error).message,
        timestamp,
        uptimeSec,
        checks: {
          database: { status: 'down', latencyMs: dbLatencyMs, error: (e as Error).message },
          uploads,
          memory,
        },
      });
    }
  });

  app.use('/api/auth', rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }), authRouter);
  app.use('/api', museumRouter);
  app.use('/api', analyticsRouter);
  app.use('/api', uploadRouter);
  app.use('/api', translateRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Không tìm thấy endpoint' });
  });
  app.use(errorHandler);
  return app;
}

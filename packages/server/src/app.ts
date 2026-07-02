// ---------------------------------------------------------------------------
// App factory: 组装 Express 应用（供 index.ts 启动与集成测试复用）
// ---------------------------------------------------------------------------

import express from 'express';
import cors from 'cors';
import { createAdminRouter } from './admin';
import { createAuthRouter } from './auth';
import { createSignRouter } from './sign';
import { createPublicConfigRouter } from './config';
import { createLeaderboardRouter } from './leaderboard';
import { createInviteRouter } from './invite';

export function createApp(): express.Express {
  const app = express();

  const ALLOWED_ORIGIN = process.env.FRONTEND_URL || 'http://localhost:5173';
  app.use(cors({ origin: ALLOWED_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: Date.now() });
  });

  app.use('/api/admin', createAdminRouter());
  app.use('/api/auth', createAuthRouter());
  app.use('/api/sign', createSignRouter());
  app.use('/api/config', createPublicConfigRouter());
  app.use('/api/leaderboard', createLeaderboardRouter());
  app.use('/api/invite', createInviteRouter());

  return app;
}

// ---------------------------------------------------------------------------
// Entry point: Express + WebSocket server for DDZ multiplayer card game
// ---------------------------------------------------------------------------

import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { createWSServer } from './ws-server';
import { createAdminRouter } from './admin';
import { createAuthRouter } from './auth';
import { createSignRouter } from './sign';
import { createPublicConfigRouter } from './config';
import { createLeaderboardRouter } from './leaderboard';
import { createInviteRouter } from './invite';
import { closeDb } from './db';
import { startRoomCleanup, stopRoomCleanup, clearAllTimers } from './room-manager';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PORT = parseInt(process.env.PORT ?? '3001', 10);
const HOST = process.env.HOST ?? '0.0.0.0';

// ---------------------------------------------------------------------------
// Express app
// ---------------------------------------------------------------------------

const app = express();

// Middleware
const ALLOWED_ORIGIN = process.env.FRONTEND_URL || 'http://localhost:5173';
app.use(cors({ origin: ALLOWED_ORIGIN, credentials: true }));
app.use(express.json({ limit: '16kb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// Routes
app.use('/api/admin', createAdminRouter());
app.use('/api/auth', createAuthRouter());
app.use('/api/sign', createSignRouter());
app.use('/api/config', createPublicConfigRouter());
app.use('/api/leaderboard', createLeaderboardRouter());
app.use('/api/invite', createInviteRouter());

// ---------------------------------------------------------------------------
// HTTP + WebSocket server
// ---------------------------------------------------------------------------

const httpServer = createServer(app);
const wss = createWSServer(httpServer);

startRoomCleanup();

httpServer.listen(PORT, HOST, () => {
  console.log(`[DDZ Server] HTTP + WebSocket server listening on ${HOST}:${PORT}`);
  console.log(`[DDZ Server] Admin API: http://${HOST}:${PORT}/api/admin/switches`);
  console.log(`[DDZ Server] Health:    http://${HOST}:${PORT}/api/health`);
  console.log(`[DDZ Server] WebSocket: ws://${HOST}:${PORT}`);
});

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

function shutdown(): void {
  console.log('[DDZ Server] Shutting down...');
  stopRoomCleanup();
  clearAllTimers();
  closeDb();
  wss.close(() => {
    httpServer.close(() => {
      console.log('[DDZ Server] Goodbye.');
      process.exit(0);
    });
  });

  // Force exit after 5 seconds
  setTimeout(() => {
    console.log('[DDZ Server] Forced shutdown.');
    process.exit(1);
  }, 5000);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// ---------------------------------------------------------------------------
// Entry point: Express + WebSocket server for DDZ multiplayer card game
// ---------------------------------------------------------------------------

import { createServer } from 'http';
import { createWSServer } from './ws-server';
import { createApp } from './app';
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

const app = createApp();

// ---------------------------------------------------------------------------
// HTTP + WebSocket server
// ---------------------------------------------------------------------------

const httpServer = createServer(app);
const wss = createWSServer(httpServer);

startRoomCleanup();

httpServer.listen(PORT, HOST, () => {
  console.log(`[DDZ Server] HTTP + WebSocket server listening on ${HOST}:${PORT}`);
  console.log(`[DDZ Server] Admin API: http://${HOST}:${PORT}/api/admin/config`);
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

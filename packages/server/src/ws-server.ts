// ---------------------------------------------------------------------------
// WebSocket Server: handles connections, routing, and player management
// ---------------------------------------------------------------------------

import { WebSocketServer, WebSocket } from 'ws';
import type { Server as HttpServer } from 'http';
import { nanoid } from 'nanoid';
import type { ServerMessage, EmoteType } from '@ddz/shared';
import { GamePhase, setReady } from '@ddz/shared';

import { sendMessage, parseInboundMessage } from './protocol';
import type { InboundMessage } from './protocol';
import { verifyToken } from './auth';
import { getConfig } from './config';
import {
  validateNickname, validateRoomCode, validateCardIds, validateBidValue,
  validateChatMessage, validateEmoteType, validateTargetIndex, validateBoolean,
} from './validate';
import type { Room } from './room-manager';
import {
  touchRoom,
  createRoom,
  joinRoom,
  getRoom,
  leaveRoom,
  getPlayerIndex,
  findAvailableRoom,
} from './room-manager';
import {
  startGame,
  handleBid,
  handlePlay,
  handlePass,
  handleTrust,
  buildPlayerView,
} from './game-loop';

// ---------------------------------------------------------------------------
// Player <-> WebSocket mapping
// ---------------------------------------------------------------------------

/** ws -> playerId */
const wsToPlayer = new Map<WebSocket, string>();

/** playerId -> ws */
const playerToWs = new Map<string, WebSocket>();

/** playerId -> roomCode */
const playerToRoom = new Map<string, string>();

// ---------------------------------------------------------------------------
// Broadcast helpers
// ---------------------------------------------------------------------------

/**
 * Send a message to all human players in a room.
 */
function broadcast(room: Room, message: ServerMessage): void {
  for (const rp of room.players) {
    if (rp.isAI) continue;
    const ws = playerToWs.get(rp.id);
    if (ws) {
      sendMessage(ws, message);
    }
  }
}

/**
 * Send a message to a specific player by ID.
 */
function sendToPlayer(
  _room: Room,
  playerId: string,
  message: ServerMessage,
): void {
  const ws = playerToWs.get(playerId);
  if (ws) {
    sendMessage(ws, message);
  }
}

/**
 * Broadcast game state to all players (each sees their own view).
 */
function broadcastGameState(room: Room): void {
  for (let i = 0; i < room.gameState.players.length; i++) {
    const player = room.gameState.players[i];
    if (player.isAI) continue;
    const ws = playerToWs.get(player.id);
    if (ws) {
      sendMessage(ws, {
        type: 'game_state',
        state: buildPlayerView(room.gameState, i),
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Message handlers
// ---------------------------------------------------------------------------

const CREATE_FAIL_MESSAGES: Record<string, string> = {
  max_rooms: '服务器房间已满，请稍后再试',
  user_room_limit: '你同时创建的房间数已达上限',
};

function handleCreate(ws: WebSocket, playerId: string, nickname: string): void {
  // Remove from any existing room
  cleanupPlayerFromRoom(playerId);

  const result = createRoom(playerId, nickname, getPlayerUserId(playerId));
  if (!result.ok) {
    sendMessage(ws, { type: 'error', message: CREATE_FAIL_MESSAGES[result.reason] });
    return;
  }

  const room = result.room;
  playerToRoom.set(playerId, room.code);

  // Send room code and initial state
  sendMessage(ws, {
    type: 'game_state',
    state: buildPlayerView(room.gameState, 0),
  });

  // Also send the room code as a custom event (piggyback on game_state)
  ws.send(JSON.stringify({ type: 'room_created', roomCode: room.code }));
}

function handleJoin(
  ws: WebSocket,
  playerId: string,
  roomCode: string,
  nickname: string,
): void {
  // Remove from any existing room
  cleanupPlayerFromRoom(playerId);

  const room = joinRoom(roomCode, playerId, nickname);
  if (!room) {
    sendMessage(ws, { type: 'error', message: 'Room not found or full' });
    return;
  }

  playerToRoom.set(playerId, roomCode);

  // Broadcast updated state to all players
  broadcastGameState(room);
}

function handleReady(playerId: string): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;

  const room = getRoom(roomCode);
  if (!room) return;

  const playerIndex = getPlayerIndex(room, playerId);
  if (playerIndex === -1) return;

  room.gameState = setReady(room.gameState, playerIndex);

  // Broadcast updated state
  broadcastGameState(room);

  // Check if all human players are ready
  const allReady = room.gameState.players.every(
    (p) => p.isReady || p.isAI,
  );

  // Check if we have at least 1 human player ready
  const humanReadyCount = room.gameState.players.filter(
    (p) => p.isReady && !p.isAI,
  ).length;

  if (humanReadyCount > 0 && (allReady || room.players.length >= 1)) {
    // Start the game (fill with AI if needed)
    startGame(room, broadcast, sendToPlayer);

    // Broadcast game state after start
    broadcastGameState(room);
  }
}

function handleBidMsg(playerId: string, value: number): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;

  const room = getRoom(roomCode);
  if (!room) return;

  handleBid(room, playerId, value, broadcast, sendToPlayer);
}

function handlePlayMsg(playerId: string, cardIds: number[]): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;

  const room = getRoom(roomCode);
  if (!room) return;

  handlePlay(room, playerId, cardIds, broadcast, sendToPlayer);
}

function handlePassMsg(playerId: string): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;

  const room = getRoom(roomCode);
  if (!room) return;

  handlePass(room, playerId, broadcast, sendToPlayer);
}

function handleTrustMsg(playerId: string, enabled: boolean): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;

  const room = getRoom(roomCode);
  if (!room) return;

  handleTrust(room, playerId, enabled, broadcast, sendToPlayer);
}

function handleMatch(ws: WebSocket, playerId: string, nickname: string): void {
  if (!getConfig().publicMatching) {
    sendMessage(ws, { type: 'error', message: '公共匹配已关闭，请创建房间或凭房间号加入' });
    return;
  }

  cleanupPlayerFromRoom(playerId);

  const available = findAvailableRoom();
  if (available) {
    joinRoom(available.code, playerId, nickname);
    playerToRoom.set(playerId, available.code);
    broadcastGameState(available);
    ws.send(JSON.stringify({ type: 'room_created', roomCode: available.code }));
    return;
  }

  handleCreate(ws, playerId, nickname);
}

function handleChatMsg(playerId: string, message: string): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;

  const room = getRoom(roomCode);
  if (!room) return;

  const playerIndex = getPlayerIndex(room, playerId);
  if (playerIndex === -1) return;

  broadcast(room, {
    type: 'chat',
    playerIndex,
    message,
  });
}

const emoteLastSent = new Map<string, number>();

function handleEmoteMsg(playerId: string, emoteType: string, targetPlayerIndex: number): void {
  const now = Date.now();
  const last = emoteLastSent.get(playerId) || 0;
  if (now - last < 2000) return;

  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  const room = getRoom(roomCode);
  if (!room) return;

  const fromIndex = getPlayerIndex(room, playerId);
  if (fromIndex === -1) return;
  if (targetPlayerIndex < 0 || targetPlayerIndex >= 3 || targetPlayerIndex === fromIndex) return;

  emoteLastSent.set(playerId, now);

  broadcast(room, {
    type: 'emote',
    fromPlayerIndex: fromIndex,
    targetPlayerIndex,
    emoteType: emoteType as EmoteType,
  });
}

// ---------------------------------------------------------------------------
// Connection cleanup
// ---------------------------------------------------------------------------

function cleanupPlayerFromRoom(playerId: string): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;

  const room = getRoom(roomCode);
  if (room) {
    // If game is in progress, enable trust mode for disconnected player
    if (
      room.gameState.phase === GamePhase.PLAYING ||
      room.gameState.phase === GamePhase.BIDDING
    ) {
      handleTrust(room, playerId, true, broadcast, sendToPlayer);
    }

    leaveRoom(roomCode, playerId);
  }

  playerToRoom.delete(playerId);
}

// ---------------------------------------------------------------------------
// Message router
// ---------------------------------------------------------------------------

function routeMessage(ws: WebSocket, playerId: string, msg: InboundMessage): void {
  // Touch room activity on any message from a player in a room
  const roomCode = playerToRoom.get(playerId);
  if (roomCode) touchRoom(roomCode);

  switch (msg.type) {
    case 'create': {
      const nick = validateNickname(msg.nickname);
      if (!nick) return;
      handleCreate(ws, playerId, nick);
      break;
    }
    case 'join': {
      const code = validateRoomCode(msg.roomCode);
      const nick = validateNickname(msg.nickname);
      if (!code || !nick) return;
      handleJoin(ws, playerId, code, nick);
      break;
    }
    case 'ready':
      handleReady(playerId);
      break;
    case 'bid': {
      const val = validateBidValue(msg.value);
      if (val === null) return;
      handleBidMsg(playerId, val);
      break;
    }
    case 'play': {
      const ids = validateCardIds(msg.cardIds);
      if (!ids) return;
      handlePlayMsg(playerId, ids);
      break;
    }
    case 'pass':
      handlePassMsg(playerId);
      break;
    case 'trust': {
      const enabled = validateBoolean(msg.enabled);
      if (enabled === null) return;
      handleTrustMsg(playerId, enabled);
      break;
    }
    case 'chat': {
      const message = validateChatMessage(msg.message);
      if (!message) return;
      handleChatMsg(playerId, message);
      break;
    }
    case 'emote': {
      const emoteType = validateEmoteType((msg as { emoteType: unknown }).emoteType);
      const target = validateTargetIndex((msg as { targetPlayerIndex: unknown }).targetPlayerIndex);
      if (!emoteType || target === null) return;
      handleEmoteMsg(playerId, emoteType, target);
      break;
    }
    case 'match': {
      const nick = validateNickname((msg as { nickname: unknown }).nickname);
      if (!nick) return;
      handleMatch(ws, playerId, nick);
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Server initialization
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Rate limiting + connection tracking
// ---------------------------------------------------------------------------

const MSG_RATE_LIMIT = 20;
const MSG_RATE_WINDOW = 1000;
const MAX_CONNECTIONS_PER_IP = 10;
const HEARTBEAT_INTERVAL = 30000;
const HEARTBEAT_TIMEOUT = 10000;

const ipConnections = new Map<string, number>();
const msgTimestamps = new WeakMap<WebSocket, number[]>();
const wsAlive = new WeakMap<WebSocket, boolean>();

function checkRateLimit(ws: WebSocket): boolean {
  const now = Date.now();
  let stamps = msgTimestamps.get(ws);
  if (!stamps) { stamps = []; msgTimestamps.set(ws, stamps); }
  stamps.push(now);
  while (stamps.length > 0 && stamps[0] < now - MSG_RATE_WINDOW) stamps.shift();
  return stamps.length <= MSG_RATE_LIMIT;
}

function getClientIp(ws: WebSocket): string {
  const req = (ws as unknown as { _socket?: { remoteAddress?: string } })._socket;
  return req?.remoteAddress || 'unknown';
}

// ---------------------------------------------------------------------------
// Server initialization
// ---------------------------------------------------------------------------

export function createWSServer(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, maxPayload: 4096 });

  // Heartbeat: detect dead connections
  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (wsAlive.get(ws) === false) {
        ws.terminate();
        return;
      }
      wsAlive.set(ws, false);
      ws.ping();
    });
  }, HEARTBEAT_INTERVAL);

  wss.on('close', () => clearInterval(heartbeatInterval));

  wss.on('connection', (ws: WebSocket, req) => {
    // 全服在线连接数上限（可在管理后台配置）
    if (wss.clients.size > getConfig().maxOnlinePlayers) {
      ws.close(1013, 'Server at capacity');
      return;
    }

    // Per-IP connection limit
    const ip = req.socket.remoteAddress || 'unknown';
    const count = ipConnections.get(ip) || 0;
    if (count >= MAX_CONNECTIONS_PER_IP) {
      ws.close(1013, 'Too many connections');
      return;
    }
    ipConnections.set(ip, count + 1);
    wsAlive.set(ws, true);

    // Assign player ID (optionally bind to authenticated user via token)
    const url = new URL(req.url || '/', `http://${req.headers.host}`);
    const token = url.searchParams.get('token');
    let userId: number | null = null;
    if (token) {
      const payload = verifyToken(token);
      if (payload) userId = payload.userId;
    }

    const playerId = nanoid(12);
    wsToPlayer.set(ws, playerId);
    playerToWs.set(playerId, ws);
    if (userId) playerToUserId.set(playerId, userId);

    ws.send(JSON.stringify({ type: 'connected', playerId }));

    ws.on('pong', () => wsAlive.set(ws, true));

    ws.on('message', (raw) => {
      if (!checkRateLimit(ws)) {
        ws.close(1008, 'Rate limit exceeded');
        return;
      }

      const msg = parseInboundMessage(raw as Buffer);
      if (!msg) return;
      routeMessage(ws, playerId, msg);
    });

    const cleanup = () => {
      cleanupPlayerFromRoom(playerId);
      wsToPlayer.delete(ws);
      playerToWs.delete(playerId);
      playerToUserId.delete(playerId);
      emoteLastSent.delete(playerId);
      const c = ipConnections.get(ip) || 1;
      if (c <= 1) ipConnections.delete(ip);
      else ipConnections.set(ip, c - 1);
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });

  return wss;
}

// Player ID → authenticated user ID mapping
const playerToUserId = new Map<string, number>();

export function getPlayerUserId(playerId: string): number | null {
  return playerToUserId.get(playerId) ?? null;
}

/** 当前在线（已建立 WS 连接）的玩家数 */
export function getOnlineCount(): number {
  return playerToWs.size;
}

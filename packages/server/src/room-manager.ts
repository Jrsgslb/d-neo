// ---------------------------------------------------------------------------
// Room Manager: in-memory room storage with 6-char codes
// ---------------------------------------------------------------------------

import { nanoid } from 'nanoid';
import type { GameState } from '@ddz/shared';
import { createInitialState, addPlayer, GamePhase } from '@ddz/shared';
import { getConfig } from './config';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RoomPlayer {
  id: string;
  nickname: string;
  isAI: boolean;
  connected: boolean;
}

export interface Room {
  code: string;
  players: RoomPlayer[];
  gameState: GameState;
  createdAt: number;
  lastActivity: number;
  /** 房主的登录用户 ID（游客为 null），用于单用户建房数限制 */
  hostUserId: number | null;
  /** Timers keyed by purpose (e.g. 'turn', 'ai-delay') */
  timers: Map<string, ReturnType<typeof setTimeout>>;
}

export type CreateRoomFailReason = 'max_rooms' | 'user_room_limit';

export type CreateRoomResult =
  | { ok: true; room: Room }
  | { ok: false; reason: CreateRoomFailReason };

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

const rooms = new Map<string, Room>();

// ---------------------------------------------------------------------------
// Room code generation
// ---------------------------------------------------------------------------

const ROOM_CODE_LENGTH = 6;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code: string;
  do {
    code = nanoid(ROOM_CODE_LENGTH)
      .toUpperCase()
      .split('')
      .map((ch) => {
        const idx = ch.charCodeAt(0) % ROOM_CODE_ALPHABET.length;
        return ROOM_CODE_ALPHABET[idx];
      })
      .join('');
  } while (rooms.has(code));
  return code;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Create a new room with the given host player.
 * 受配置中心约束：全服最大房间数、单用户同时建房数。
 */
export function createRoom(
  hostId: string,
  nickname: string,
  hostUserId: number | null = null,
): CreateRoomResult {
  const config = getConfig();

  if (rooms.size >= config.maxRooms) {
    return { ok: false, reason: 'max_rooms' };
  }

  if (hostUserId !== null) {
    let owned = 0;
    for (const r of rooms.values()) {
      if (r.hostUserId === hostUserId) owned++;
    }
    if (owned >= config.maxRoomsPerUser) {
      return { ok: false, reason: 'user_room_limit' };
    }
  }

  const code = generateRoomCode();
  const gameState = addPlayer(createInitialState(), hostId, nickname, false);

  const room: Room = {
    code,
    players: [{ id: hostId, nickname, isAI: false, connected: true }],
    gameState,
    createdAt: Date.now(),
    lastActivity: Date.now(),
    hostUserId,
    timers: new Map(),
  };

  rooms.set(code, room);
  return { ok: true, room };
}

/**
 * Join an existing room. Returns the room if successful, null otherwise.
 */
export function joinRoom(
  code: string,
  playerId: string,
  nickname: string,
): Room | null {
  const room = rooms.get(code);
  if (!room) return null;
  if (room.players.length >= 3) return null;

  // Check if player is already in the room (reconnect scenario)
  const existing = room.players.find((p) => p.id === playerId);
  if (existing) {
    existing.connected = true;
    return room;
  }

  room.players.push({ id: playerId, nickname, isAI: false, connected: true });
  room.gameState = addPlayer(room.gameState, playerId, nickname, false);
  return room;
}

/**
 * Remove a player from a room.
 * Returns true if the room still has human players, false if the room should be deleted.
 */
export function leaveRoom(code: string, playerId: string): boolean {
  const room = rooms.get(code);
  if (!room) return false;

  const playerIndex = room.players.findIndex((p) => p.id === playerId);
  if (playerIndex === -1) return room.players.some((p) => !p.isAI);

  // Mark as disconnected rather than removing during an active game
  const player = room.players[playerIndex];
  player.connected = false;

  // If all human players disconnected, clean up
  const hasConnectedHumans = room.players.some(
    (p) => !p.isAI && p.connected,
  );

  if (!hasConnectedHumans) {
    deleteRoom(code);
    return false;
  }

  return true;
}

/**
 * Get a room by code.
 */
export function getRoom(code: string): Room | null {
  return rooms.get(code) ?? null;
}

/**
 * Delete a room and clear all its timers.
 */
export function deleteRoom(code: string): void {
  const room = rooms.get(code);
  if (room) {
    for (const timer of room.timers.values()) {
      clearTimeout(timer);
    }
    room.timers.clear();
    rooms.delete(code);
  }
}

/**
 * Get the player index in the game state for a given player ID.
 */
export function getPlayerIndex(room: Room, playerId: string): number {
  return room.gameState.players.findIndex((p) => p.id === playerId);
}

/**
 * Fill empty slots with AI players so the room has exactly 3 players.
 */
export function fillWithAI(room: Room): void {
  const aiNames = ['AI-Alpha', 'AI-Beta', 'AI-Gamma'];
  let aiIndex = 0;

  while (room.players.length < 3) {
    const aiId = `ai-${room.code}-${aiIndex}`;
    const aiName = aiNames[aiIndex % aiNames.length];
    room.players.push({ id: aiId, nickname: aiName, isAI: true, connected: true });
    room.gameState = addPlayer(room.gameState, aiId, aiName, true);
    aiIndex++;
  }
}

/**
 * Find a room that is still waiting for players (for quick match).
 */
export function findAvailableRoom(): Room | null {
  for (const room of rooms.values()) {
    const humanCount = room.players.filter((p) => !p.isAI).length;
    if (room.gameState.phase === GamePhase.WAITING && humanCount < 3) {
      return room;
    }
  }
  return null;
}

/**
 * List all active rooms (for debugging).
 */
export function listRooms(): Room[] {
  return [...rooms.values()];
}

/**
 * Get total room count.
 */
export function getRoomCount(): number {
  return rooms.size;
}

export function touchRoom(code: string): void {
  const room = rooms.get(code);
  if (room) room.lastActivity = Date.now();
}

const ROOM_TTL = 15 * 60 * 1000;
let cleanupTimer: ReturnType<typeof setInterval> | null = null;

export function startRoomCleanup(): void {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (now - room.lastActivity > ROOM_TTL) {
        for (const [key, timer] of room.timers) {
          clearTimeout(timer);
        }
        room.timers.clear();
        rooms.delete(code);
      }
    }
  }, 60000);
}

export function stopRoomCleanup(): void {
  if (cleanupTimer) { clearInterval(cleanupTimer); cleanupTimer = null; }
}

export function clearAllTimers(): void {
  for (const room of rooms.values()) {
    for (const timer of room.timers.values()) clearTimeout(timer);
    room.timers.clear();
  }
}

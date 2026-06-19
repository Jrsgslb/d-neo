// ---------------------------------------------------------------------------
// Turn Timer: manages countdown for each player's turn
// ---------------------------------------------------------------------------

import { TURN_TIMEOUT } from '@ddz/shared';
import type { Room } from './room-manager';

const TIMER_KEY = 'turn';
const TICK_INTERVAL_KEY = 'turn-tick';
const TICK_SECONDS = 5;

export interface TimerCallbacks {
  /** Called when the timer expires (player did not act in time) */
  onTimeout: () => void;
  /** Called every TICK_SECONDS with remaining seconds */
  onTick: (remaining: number) => void;
}

/**
 * Start a turn timer for the given room.
 * Automatically clears any existing timer first.
 */
export function startTurnTimer(room: Room, callbacks: TimerCallbacks): void {
  clearTurnTimer(room);

  const startTime = Date.now();
  const durationMs = TURN_TIMEOUT * 1000;

  // Main timeout
  const timeoutHandle = setTimeout(() => {
    clearTurnTimer(room);
    callbacks.onTimeout();
  }, durationMs);

  room.timers.set(TIMER_KEY, timeoutHandle);

  // Tick interval for countdown updates
  const tickHandle = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const remaining = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));
    callbacks.onTick(remaining);
  }, TICK_SECONDS * 1000);

  // Store interval as a timer (setTimeout type is compatible)
  room.timers.set(TICK_INTERVAL_KEY, tickHandle as unknown as ReturnType<typeof setTimeout>);
}

/**
 * Clear the turn timer and tick interval for a room.
 */
export function clearTurnTimer(room: Room): void {
  const timeout = room.timers.get(TIMER_KEY);
  if (timeout) {
    clearTimeout(timeout);
    room.timers.delete(TIMER_KEY);
  }

  const tick = room.timers.get(TICK_INTERVAL_KEY);
  if (tick) {
    clearInterval(tick as unknown as ReturnType<typeof setInterval>);
    room.timers.delete(TICK_INTERVAL_KEY);
  }
}

/**
 * Schedule a delayed action (used for AI move delays).
 * Returns a key that can be used to cancel it.
 */
export function scheduleDelay(
  room: Room,
  key: string,
  delayMs: number,
  callback: () => void,
): void {
  // Clear existing delay with same key
  const existing = room.timers.get(key);
  if (existing) {
    clearTimeout(existing);
  }

  const handle = setTimeout(() => {
    room.timers.delete(key);
    callback();
  }, delayMs);

  room.timers.set(key, handle);
}

/**
 * Cancel a scheduled delay.
 */
export function cancelDelay(room: Room, key: string): void {
  const handle = room.timers.get(key);
  if (handle) {
    clearTimeout(handle);
    room.timers.delete(key);
  }
}

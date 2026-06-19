// ---------------------------------------------------------------------------
// Protocol: type-safe message serialization for WebSocket communication
// ---------------------------------------------------------------------------

import type { WebSocket } from 'ws';
import type { ServerMessage, ClientMessage } from '@ddz/shared';

/**
 * Serialize a server message to JSON and send it over a WebSocket connection.
 * Silently ignores if the socket is not in OPEN state.
 */
export function sendMessage(ws: WebSocket, message: ServerMessage): void {
  if (ws.readyState !== ws.OPEN) return;
  ws.send(JSON.stringify(message));
}

/**
 * Parse a raw WebSocket message into a typed ClientMessage.
 * Returns null if parsing fails or the message is not valid JSON.
 */
export function parseClientMessage(raw: string | Buffer): ClientMessage | null {
  try {
    const text = typeof raw === 'string' ? raw : raw.toString('utf-8');
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && typeof parsed.type === 'string') {
      return parsed as ClientMessage;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extended client message that includes the join action (not in shared types
 * since it is transport-specific).
 */
export interface ClientJoin {
  type: 'join';
  roomCode: string;
  nickname: string;
}

/**
 * Extended client message that includes create-room action.
 */
export interface ClientCreate {
  type: 'create';
  nickname: string;
}

/**
 * Quick match: find an available room or create one.
 */
export interface ClientMatch {
  type: 'match';
  nickname: string;
}

/**
 * Union of all possible inbound messages from the client.
 */
export type InboundMessage = ClientMessage | ClientJoin | ClientCreate | ClientMatch;

/**
 * Parse an inbound message that may include transport-level messages
 * (join, create) in addition to the standard ClientMessage types.
 */
export function parseInboundMessage(raw: string | Buffer): InboundMessage | null {
  try {
    const text = typeof raw === 'string' ? raw : raw.toString('utf-8');
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && typeof parsed.type === 'string') {
      return parsed as InboundMessage;
    }
    return null;
  } catch {
    return null;
  }
}

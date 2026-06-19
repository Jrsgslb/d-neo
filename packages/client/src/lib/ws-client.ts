// ---------------------------------------------------------------------------
// WebSocket Client: type-safe connection to the game server
// ---------------------------------------------------------------------------

import type { ServerMessage, ClientMessage } from '@ddz/shared';

// Extended message types used by the server transport layer
export interface ServerConnected {
  type: 'connected';
  playerId: string;
}

export interface ServerRoomCreated {
  type: 'room_created';
  roomCode: string;
}

export type ExtendedServerMessage = ServerMessage | ServerConnected | ServerRoomCreated;

// Transport-level client messages (not in shared types)
export interface ClientCreate {
  type: 'create';
  nickname: string;
}

export interface ClientJoin {
  type: 'join';
  roomCode: string;
  nickname: string;
}

export interface ClientMatch {
  type: 'match';
  nickname: string;
}

export type ExtendedClientMessage = ClientMessage | ClientCreate | ClientJoin | ClientMatch;

// ---------------------------------------------------------------------------
// Callback types
// ---------------------------------------------------------------------------

type MessageHandler = (message: ExtendedServerMessage) => void;
type ConnectionHandler = () => void;

// ---------------------------------------------------------------------------
// GameWebSocket class
// ---------------------------------------------------------------------------

class GameWebSocket {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private messageHandlers: Set<MessageHandler> = new Set();
  private connectHandlers: Set<ConnectionHandler> = new Set();
  private disconnectHandlers: Set<ConnectionHandler> = new Set();
  private _playerId: string | null = null;
  private _isConnected = false;

  constructor() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    this.url = `${protocol}//${host}/ws`;
  }

  get playerId(): string | null {
    return this._playerId;
  }

  get isConnected(): boolean {
    return this._isConnected;
  }

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        this._isConnected = true;
        this.reconnectAttempts = 0;
        this.connectHandlers.forEach((h) => h());
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as ExtendedServerMessage;
          // Capture player ID from connection message
          if (data.type === 'connected') {
            this._playerId = (data as ServerConnected).playerId;
          }
          this.messageHandlers.forEach((h) => h(data));
        } catch {
          // Ignore malformed messages
        }
      };

      this.ws.onclose = () => {
        this._isConnected = false;
        this.disconnectHandlers.forEach((h) => h());
        this.scheduleReconnect();
      };

      this.ws.onerror = () => {
        // Error will trigger onclose, which handles reconnect
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = this.maxReconnectAttempts; // Prevent reconnect
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this._isConnected = false;
  }

  send(message: ExtendedClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  onMessage(handler: MessageHandler): () => void {
    this.messageHandlers.add(handler);
    return () => {
      this.messageHandlers.delete(handler);
    };
  }

  onConnect(handler: ConnectionHandler): () => void {
    this.connectHandlers.add(handler);
    return () => {
      this.connectHandlers.delete(handler);
    };
  }

  onDisconnect(handler: ConnectionHandler): () => void {
    this.disconnectHandlers.add(handler);
    return () => {
      this.disconnectHandlers.delete(handler);
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      return;
    }

    // Exponential backoff: 1s, 2s, 4s, 8s, 16s, capped at 30s
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;

    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
  }
}

// ---------------------------------------------------------------------------
// Singleton instance
// ---------------------------------------------------------------------------

let instance: GameWebSocket | null = null;

export function getWebSocket(): GameWebSocket {
  if (!instance) {
    instance = new GameWebSocket();
  }
  return instance;
}

export type { GameWebSocket };

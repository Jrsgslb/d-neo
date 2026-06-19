// ---------------------------------------------------------------------------
// Room State Store (Zustand)
// ---------------------------------------------------------------------------

import { create } from 'zustand';

export interface RoomPlayer {
  id: string;
  nickname: string;
  isAI: boolean;
  isReady: boolean;
}

interface RoomState {
  // State
  roomCode: string | null;
  players: RoomPlayer[];
  myPlayerId: string | null;
  nickname: string;
  isConnected: boolean;

  // Actions
  setRoomCode: (code: string | null) => void;
  setPlayers: (players: RoomPlayer[]) => void;
  addPlayer: (player: RoomPlayer) => void;
  removePlayer: (playerId: string) => void;
  setMyPlayerId: (id: string | null) => void;
  setNickname: (nickname: string) => void;
  setConnected: (connected: boolean) => void;
  updatePlayerReady: (playerId: string, isReady: boolean) => void;
  reset: () => void;
}

const initialState = {
  roomCode: null,
  players: [],
  myPlayerId: null,
  nickname: '',
  isConnected: false,
};

export const useRoomStore = create<RoomState>((set) => ({
  ...initialState,

  setRoomCode: (code) => set({ roomCode: code }),

  setPlayers: (players) => set({ players }),

  addPlayer: (player) =>
    set((state) => {
      // Avoid duplicates
      if (state.players.some((p) => p.id === player.id)) return state;
      return { players: [...state.players, player] };
    }),

  removePlayer: (playerId) =>
    set((state) => ({
      players: state.players.filter((p) => p.id !== playerId),
    })),

  setMyPlayerId: (id) => set({ myPlayerId: id }),

  setNickname: (nickname) => set({ nickname }),

  setConnected: (connected) => set({ isConnected: connected }),

  updatePlayerReady: (playerId, isReady) =>
    set((state) => ({
      players: state.players.map((p) =>
        p.id === playerId ? { ...p, isReady } : p,
      ),
    })),

  reset: () => set(initialState),
}));

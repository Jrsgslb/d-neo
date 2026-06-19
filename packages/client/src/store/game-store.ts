// ---------------------------------------------------------------------------
// Game State Store (Zustand)
// ---------------------------------------------------------------------------

import { create } from 'zustand';
import { identifyHand } from '@ddz/shared';
import type {
  Card,
  GameState,
  HandResult,
  HandType,
  GamePhase,
  BidRecord,
} from '@ddz/shared';

// ---------------------------------------------------------------------------
// Played cards record for display
// ---------------------------------------------------------------------------

export interface PlayRecord {
  playerIndex: number;
  cards: Card[];
  handType: HandType;
  isPassed: boolean;
}

// ---------------------------------------------------------------------------
// Game over info
// ---------------------------------------------------------------------------

export interface GameOverInfo {
  winnerIndex: number;
  isLandlordWin: boolean;
  isSpring: boolean;
  multiplier: number;
}

// ---------------------------------------------------------------------------
// VFX effect type
// ---------------------------------------------------------------------------

export interface VFXEffect {
  type: 'bomb' | 'kingBomb' | 'spring';
  id: number;
}

export interface EmoteAnim {
  id: number;
  emoteType: 'egg' | 'water' | 'tomato' | 'flower' | 'slap';
  fromOffset: number;   // 0=bottom/me, 1=left, 2=right (relative to viewer)
  targetOffset: number; // 0=bottom/me, 1=left, 2=right
}

// ---------------------------------------------------------------------------
// Store interface
// ---------------------------------------------------------------------------

interface GameStoreState {
  // Game state from server
  phase: GamePhase | null;
  players: GameState['players'];
  landlordIndex: number;
  currentTurn: number;
  lastPlay: HandResult | null;
  lastPlayPlayerIndex: number;
  landlordCards: Card[];
  bids: BidRecord[];
  multiplier: number;
  isSpring: boolean;

  // Client-specific state
  myCards: Card[];
  myPlayerIndex: number;
  selectedCardIds: Set<number>;
  turnTimer: number;
  gameOverInfo: GameOverInfo | null;
  lastPlayRecords: PlayRecord[];  // Per-player last played cards for display
  vfxEffects: VFXEffect[];
  vfxCounter: number;
  emoteAnimations: EmoteAnim[];

  // Actions
  setGameState: (state: GameState, myPlayerIndex: number) => void;
  setMyCards: (cards: Card[]) => void;
  setPhase: (phase: GamePhase) => void;
  setCurrentTurn: (turn: number) => void;
  setLastPlay: (play: HandResult | null, playerIndex: number) => void;
  setTimer: (seconds: number) => void;
  toggleCardSelection: (cardId: number) => void;
  clearSelection: () => void;
  setSelectedCardIds: (ids: Set<number>) => void;
  recordBid: (playerIndex: number, value: number, landlordIndex: number | null) => void;
  recordPlay: (playerIndex: number, cards: Card[], handType: HandType, remainingCount: number) => void;
  recordPass: (playerIndex: number) => void;
  setLandlordCards: (cards: Card[], landlordIndex: number) => void;
  setGameOver: (info: GameOverInfo) => void;
  addVFX: (type: VFXEffect['type']) => void;
  removeVFX: (id: number) => void;
  addEmote: (emote: Omit<EmoteAnim, 'id'>) => void;
  removeEmote: (id: number) => void;
  reset: () => void;
}

const initialState = {
  phase: null as GamePhase | null,
  players: [] as GameState['players'],
  landlordIndex: -1,
  currentTurn: 0,
  lastPlay: null as HandResult | null,
  lastPlayPlayerIndex: -1,
  landlordCards: [] as Card[],
  bids: [] as BidRecord[],
  multiplier: 1,
  isSpring: false,
  myCards: [] as Card[],
  myPlayerIndex: -1,
  selectedCardIds: new Set<number>(),
  turnTimer: 30,
  gameOverInfo: null as GameOverInfo | null,
  lastPlayRecords: [] as PlayRecord[],
  vfxEffects: [] as VFXEffect[],
  vfxCounter: 0,
  emoteAnimations: [] as EmoteAnim[],
};

export const useGameStore = create<GameStoreState>((set) => ({
  ...initialState,

  setGameState: (state, myPlayerIndex) =>
    set({
      phase: state.phase,
      players: state.players,
      landlordIndex: state.landlordIndex,
      currentTurn: state.currentTurn,
      lastPlay: state.lastPlay,
      lastPlayPlayerIndex: state.lastPlayPlayerIndex,
      landlordCards: state.landlordCards,
      bids: state.bids,
      multiplier: state.multiplier,
      isSpring: state.isSpring,
      myPlayerIndex,
      myCards: myPlayerIndex >= 0 && state.players[myPlayerIndex]
        ? state.players[myPlayerIndex].cards
        : [],
    }),

  setMyCards: (cards) => set({ myCards: cards, selectedCardIds: new Set() }),

  setPhase: (phase) => set({ phase }),

  setCurrentTurn: (turn) => set({ currentTurn: turn }),

  setLastPlay: (play, playerIndex) =>
    set({ lastPlay: play, lastPlayPlayerIndex: playerIndex }),

  setTimer: (seconds) => set({ turnTimer: seconds }),

  toggleCardSelection: (cardId) =>
    set((state) => {
      const newSet = new Set(state.selectedCardIds);
      if (newSet.has(cardId)) {
        newSet.delete(cardId);
      } else {
        newSet.add(cardId);
      }
      return { selectedCardIds: newSet };
    }),

  clearSelection: () => set({ selectedCardIds: new Set() }),

  setSelectedCardIds: (ids) => set({ selectedCardIds: ids }),

  recordBid: (playerIndex, value, landlordIndex) =>
    set((state) => ({
      bids: [...state.bids, { playerIndex, value }],
      landlordIndex: landlordIndex ?? state.landlordIndex,
    })),

  recordPlay: (playerIndex, cards, handType, remainingCount) =>
    set((state) => {
      const newRecords = state.lastPlayRecords.filter(
        (r) => r.playerIndex !== playerIndex,
      );
      newRecords.push({ playerIndex, cards, handType, isPassed: false });

      // Update player card count in local state
      const updatedPlayers = state.players.map((p, i) =>
        i === playerIndex
          ? { ...p, cards: p.cards.length > 0 ? p.cards : [], playedCount: p.playedCount + 1 }
          : p,
      );

      // If it's our play, remove cards from our hand
      let newMyCards = state.myCards;
      if (playerIndex === state.myPlayerIndex) {
        const playedIds = new Set(cards.map((c) => c.id));
        newMyCards = state.myCards.filter((c) => !playedIds.has(c.id));
      }

      return {
        lastPlayRecords: newRecords,
        players: updatedPlayers,
        myCards: newMyCards,
        selectedCardIds: playerIndex === state.myPlayerIndex ? new Set() : state.selectedCardIds,
        lastPlay: identifyHand(cards),
        lastPlayPlayerIndex: playerIndex,
      };
    }),

  recordPass: (playerIndex) =>
    set((state) => {
      const newRecords = state.lastPlayRecords.filter(
        (r) => r.playerIndex !== playerIndex,
      );
      newRecords.push({ playerIndex, cards: [], handType: 'PASS' as HandType, isPassed: true });
      return { lastPlayRecords: newRecords };
    }),

  setLandlordCards: (cards, landlordIndex) =>
    set({ landlordCards: cards, landlordIndex }),

  setGameOver: (info) => set({ gameOverInfo: info }),

  addVFX: (type) =>
    set((state) => {
      const id = state.vfxCounter + 1;
      return {
        vfxEffects: [...state.vfxEffects, { type, id }],
        vfxCounter: id,
      };
    }),

  removeVFX: (id) =>
    set((state) => ({
      vfxEffects: state.vfxEffects.filter((e) => e.id !== id),
    })),

  addEmote: (emote) =>
    set((state) => {
      const id = state.vfxCounter + 1;
      return {
        emoteAnimations: [...state.emoteAnimations, { ...emote, id }],
        vfxCounter: id,
      };
    }),

  removeEmote: (id) =>
    set((state) => ({
      emoteAnimations: state.emoteAnimations.filter((e) => e.id !== id),
    })),

  reset: () => set({ ...initialState, selectedCardIds: new Set() }),
}));

import type { Card, GameState, Player, HandResult, BidRecord } from './types';
import { GamePhase, HandType } from './types';
import { createDeck, sortCards } from './card';
import { shuffleDeck, dealCards } from './deck';
import { identifyHand } from './hand';
import { canBeat } from './compare';
import { TURN_TIMEOUT, MAX_BID, PLAYER_COUNT } from './constants';

// ---------------------------------------------------------------------------
// Player factory
// ---------------------------------------------------------------------------

function createPlayer(id: string, nickname: string, isAI = false): Player {
  return {
    id,
    nickname,
    cards: [],
    isReady: false,
    isAI,
    isTrust: false,
    playedCount: 0,
  };
}

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

export function createInitialState(): GameState {
  return {
    phase: GamePhase.WAITING,
    players: [],
    landlordIndex: -1,
    currentTurn: 0,
    lastPlay: null,
    lastPlayPlayerIndex: -1,
    landlordCards: [],
    bids: [],
    turnTimer: TURN_TIMEOUT,
    isSpring: false,
    multiplier: 1,
    passCount: 0,
  };
}

// ---------------------------------------------------------------------------
// Phase transitions
// ---------------------------------------------------------------------------

/**
 * Add a player to the game. Returns updated state.
 */
export function addPlayer(
  state: GameState,
  id: string,
  nickname: string,
  isAI = false,
): GameState {
  if (state.players.length >= PLAYER_COUNT) return state;
  if (state.phase !== GamePhase.WAITING) return state;

  return {
    ...state,
    players: [...state.players, createPlayer(id, nickname, isAI)],
  };
}

/**
 * Mark a player as ready.
 */
export function setReady(state: GameState, playerIndex: number): GameState {
  if (playerIndex < 0 || playerIndex >= state.players.length) return state;
  const players = state.players.map((p, i) =>
    i === playerIndex ? { ...p, isReady: true } : p,
  );
  return { ...state, players };
}

/**
 * Start the bidding phase: shuffle, deal, move to BIDDING.
 */
export function startBidding(state: GameState): GameState {
  if (state.players.length !== PLAYER_COUNT) return state;

  const deck = shuffleDeck(createDeck());
  const { hands, landlordCards } = dealCards(deck);

  const players = state.players.map((p, i) => ({
    ...p,
    cards: sortCards(hands[i]),
    playedCount: 0,
  }));

  // First bidder is random
  const firstBidder = Math.floor(Math.random() * PLAYER_COUNT);

  return {
    ...state,
    phase: GamePhase.BIDDING,
    players,
    landlordCards,
    bids: [],
    currentTurn: firstBidder,
    lastPlay: null,
    lastPlayPlayerIndex: -1,
    turnTimer: TURN_TIMEOUT,
    isSpring: false,
    multiplier: 1,
    passCount: 0,
    landlordIndex: -1,
  };
}

/**
 * Record a bid and possibly determine the landlord.
 * value: 0 = pass, 1-3 = bid amount.
 * Returns the updated state. Check state.phase === PLAYING to see if bidding ended.
 */
export function placeBid(
  state: GameState,
  playerIndex: number,
  value: number,
): GameState {
  if (state.phase !== GamePhase.BIDDING) return state;
  if (playerIndex !== state.currentTurn) return state;

  const clampedValue = Math.max(0, Math.min(MAX_BID, Math.floor(value)));

  // Validate: bid must be higher than current max bid, or pass (0)
  const currentMaxBid = state.bids.reduce(
    (max, b) => Math.max(max, b.value),
    0,
  );
  if (clampedValue > 0 && clampedValue <= currentMaxBid) return state;

  const newBid: BidRecord = { playerIndex, value: clampedValue };
  const bids = [...state.bids, newBid];

  // Determine if bidding is over
  // Case 1: someone bids MAX_BID (3) -> they become landlord immediately
  if (clampedValue === MAX_BID) {
    return {
      ...state,
      bids,
      landlordIndex: playerIndex,
      phase: GamePhase.BIDDING, // will move to PLAYING via startPlaying
    };
  }

  // Case 2: all 3 players have bid
  if (bids.length === PLAYER_COUNT) {
    const maxBid = bids.reduce((max, b) => (b.value > max.value ? b : max), bids[0]);
    if (maxBid.value === 0) {
      // Nobody bid -> re-deal (max 3 times, then force random landlord)
      const redealCount = (state as GameState & { _redealCount?: number })._redealCount || 0;
      if (redealCount >= 2) {
        return { ...state, bids, landlordIndex: Math.floor(Math.random() * PLAYER_COUNT) };
      }
      const redealt = startBidding(state);
      (redealt as GameState & { _redealCount?: number })._redealCount = redealCount + 1;
      return redealt;
    }
    return {
      ...state,
      bids,
      landlordIndex: maxBid.playerIndex,
    };
  }

  // Move to next player
  const nextTurn = (playerIndex + 1) % PLAYER_COUNT;

  return {
    ...state,
    bids,
    currentTurn: nextTurn,
    turnTimer: TURN_TIMEOUT,
  };
}

/**
 * Transition from BIDDING to PLAYING.
 * Gives the landlord the 3 extra cards and starts play.
 */
export function startPlaying(state: GameState): GameState {
  if (state.landlordIndex < 0) return state;

  const players = state.players.map((p, i) => {
    if (i === state.landlordIndex) {
      return {
        ...p,
        cards: sortCards([...p.cards, ...state.landlordCards]),
      };
    }
    return p;
  });

  // Determine multiplier from bid
  const maxBidValue = state.bids.reduce(
    (max, b) => Math.max(max, b.value),
    1,
  );

  return {
    ...state,
    phase: GamePhase.PLAYING,
    players,
    currentTurn: state.landlordIndex,
    lastPlay: null,
    lastPlayPlayerIndex: -1,
    turnTimer: TURN_TIMEOUT,
    multiplier: maxBidValue,
    passCount: 0,
  };
}

/**
 * Execute a play: remove cards from player's hand and update state.
 */
export function playCards(
  state: GameState,
  playerIndex: number,
  cards: Card[],
): GameState {
  if (state.phase !== GamePhase.PLAYING) return state;
  if (playerIndex !== state.currentTurn) return state;

  // Validate card ownership
  const playerCards = state.players[playerIndex].cards;
  const playerCardIds = new Set(playerCards.map((c) => c.id));
  if (!cards.every((c) => playerCardIds.has(c.id))) return state;

  const hand = identifyHand(cards);
  if (!hand) return state;
  if (hand.type === HandType.PASS) return state;

  // If there's a last play, must beat it (unless it's our own last play = free turn)
  if (
    state.lastPlay &&
    state.lastPlayPlayerIndex !== playerIndex &&
    !canBeat(hand, state.lastPlay)
  ) {
    return state;
  }

  const cardIds = new Set(cards.map((c) => c.id));
  const player = state.players[playerIndex];
  const newCards = player.cards.filter((c) => !cardIds.has(c.id));

  // Double multiplier for bombs
  let multiplier = state.multiplier;
  if (hand.type === HandType.BOMB) {
    multiplier *= 2;
  } else if (hand.type === HandType.KING_BOMB) {
    multiplier *= 4;
  }

  const players = state.players.map((p, i) =>
    i === playerIndex
      ? { ...p, cards: newCards, playedCount: p.playedCount + 1 }
      : p,
  );

  const nextTurn = (playerIndex + 1) % PLAYER_COUNT;

  return {
    ...state,
    players,
    lastPlay: hand,
    lastPlayPlayerIndex: playerIndex,
    currentTurn: nextTurn,
    turnTimer: TURN_TIMEOUT,
    multiplier,
    passCount: 0,
  };
}

/**
 * Pass the current turn.
 */
export function passTurn(
  state: GameState,
  playerIndex: number,
): GameState {
  if (state.phase !== GamePhase.PLAYING) return state;
  if (playerIndex !== state.currentTurn) return state;
  // Cannot pass on a free turn (when you must lead)
  if (state.lastPlay === null || state.lastPlayPlayerIndex === playerIndex) {
    return state;
  }

  const nextTurn = (playerIndex + 1) % PLAYER_COUNT;
  const newPassCount = state.passCount + 1;

  // If 2 consecutive passes, the last player who played gets a free turn
  if (newPassCount >= PLAYER_COUNT - 1) {
    return {
      ...state,
      currentTurn: state.lastPlayPlayerIndex,
      lastPlay: null,
      lastPlayPlayerIndex: -1,
      passCount: 0,
      turnTimer: TURN_TIMEOUT,
    };
  }

  return {
    ...state,
    currentTurn: nextTurn,
    passCount: newPassCount,
    turnTimer: TURN_TIMEOUT,
  };
}

/**
 * Check if the game is over (a player has no cards left).
 * Returns the winner index or -1 if game is still going.
 */
export function checkWin(state: GameState): GameState {
  if (state.phase !== GamePhase.PLAYING) return state;

  const winnerIndex = state.players.findIndex((p) => p.cards.length === 0);
  if (winnerIndex === -1) return state;

  const isLandlordWin = winnerIndex === state.landlordIndex;

  // Spring detection:
  // - If landlord wins and both farmers played 0 times -> spring (landlord spring)
  // - If farmer wins and landlord played only once (the initial deal) -> reverse spring
  let isSpring = false;
  if (isLandlordWin) {
    // Landlord spring: both peasants never played
    const peasants = state.players.filter(
      (_, i) => i !== state.landlordIndex,
    );
    isSpring = peasants.every((p) => p.playedCount === 0);
  } else {
    // Reverse spring: landlord only played once
    const landlord = state.players[state.landlordIndex];
    if (landlord && landlord.playedCount <= 1) {
      isSpring = true;
    }
  }

  const multiplier = isSpring ? state.multiplier * 2 : state.multiplier;

  return {
    ...state,
    phase: GamePhase.SETTLED,
    isSpring,
    multiplier,
  };
}

/**
 * Reset the game state for a new round, preserving player info.
 */
export function resetForNewRound(state: GameState): GameState {
  const players = state.players.map((p) => ({
    ...p,
    cards: [],
    isReady: false,
    playedCount: 0,
  }));

  return {
    ...createInitialState(),
    players,
    phase: GamePhase.WAITING,
  };
}

// ---------------------------------------------------------------------------
// Game Loop: orchestrates the game lifecycle within a room
// ---------------------------------------------------------------------------

import type { Card, GameState, ServerMessage } from '@ddz/shared';
import {
  GamePhase,
  TURN_TIMEOUT,
  PLAYER_COUNT,
  setReady,
  startBidding,
  placeBid,
  startPlaying,
  playCards,
  passTurn,
  checkWin,
  aiPlay,
  calculateScores,
} from '@ddz/shared';

import type { Room } from './room-manager';
import { fillWithAI, getPlayerIndex } from './room-manager';
import { getPlayerUserId } from './ws-server';
import { recordGameResult, addExp } from './db';
import { startTurnTimer, clearTurnTimer, scheduleDelay } from './timer';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Function to broadcast a message to all players in a room */
export type BroadcastFn = (room: Room, message: ServerMessage) => void;

/** Function to send a message to a specific player */
export type SendToPlayerFn = (
  room: Room,
  playerId: string,
  message: ServerMessage,
) => void;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Generate a random delay between min and max ms for AI actions */
function randomAIDelay(): number {
  return 800 + Math.floor(Math.random() * 1200);
}

/**
 * Build a sanitized game state view for a specific player.
 * Each player only sees their own cards; opponents show card count only.
 */
export function buildPlayerView(state: GameState, playerIndex: number): GameState {
  const sanitizedPlayers = state.players.map((p, i) => {
    if (i === playerIndex) return p;
    return {
      ...p,
      cards: [], // Hide other players' actual cards
    };
  });
  return { ...state, players: sanitizedPlayers };
}

// ---------------------------------------------------------------------------
// Game lifecycle
// ---------------------------------------------------------------------------

/**
 * Start the game for a room. Fills with AI if needed, deals cards, starts bidding.
 */
export function startGame(
  room: Room,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  // Fill empty slots with AI players
  fillWithAI(room);

  // Mark all AI players as ready
  for (let i = 0; i < room.gameState.players.length; i++) {
    if (room.gameState.players[i].isAI) {
      room.gameState = setReady(room.gameState, i);
    }
  }

  // Start bidding (shuffle, deal)
  room.gameState = startBidding(room.gameState);

  // Send each player their cards
  for (let i = 0; i < room.gameState.players.length; i++) {
    const player = room.gameState.players[i];
    if (!player.isAI) {
      sendToPlayer(room, player.id, {
        type: 'deal',
        cards: player.cards,
      });
    }
  }

  // Broadcast turn start for bidding
  broadcast(room, {
    type: 'turn_start',
    playerIndex: room.gameState.currentTurn,
    timeout: TURN_TIMEOUT,
  });

  // Start turn timer
  setupTurnTimer(room, broadcast, sendToPlayer);

  // If current bidder is AI, auto-bid after delay
  triggerAIActionIfNeeded(room, broadcast, sendToPlayer);
}

/**
 * Handle a bid from a player.
 */
export function handleBid(
  room: Room,
  playerId: string,
  value: number,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  const playerIndex = getPlayerIndex(room, playerId);
  if (playerIndex === -1) return;
  if (room.gameState.phase !== GamePhase.BIDDING) return;
  if (room.gameState.currentTurn !== playerIndex) return;

  clearTurnTimer(room);

  const prevState = room.gameState;
  room.gameState = placeBid(room.gameState, playerIndex, value);

  // If state did not change, bid was invalid
  if (room.gameState === prevState) return;

  // Broadcast the bid result
  const landlordDetermined = room.gameState.landlordIndex >= 0;
  broadcast(room, {
    type: 'bid_result',
    playerIndex,
    value: Math.max(0, Math.min(3, Math.floor(value))),
    landlordIndex: landlordDetermined ? room.gameState.landlordIndex : null,
  });

  // Check if bidding is over (landlord determined)
  if (landlordDetermined) {
    // Transition to playing phase
    room.gameState = startPlaying(room.gameState);

    // Reveal landlord cards to everyone
    broadcast(room, {
      type: 'landlord_cards',
      cards: room.gameState.landlordCards,
      landlordIndex: room.gameState.landlordIndex,
    });

    // Send updated hand to landlord (they now have 20 cards)
    const landlord = room.gameState.players[room.gameState.landlordIndex];
    if (!landlord.isAI) {
      sendToPlayer(room, landlord.id, {
        type: 'deal',
        cards: landlord.cards,
      });
    }

    // Broadcast play turn
    broadcast(room, {
      type: 'turn_start',
      playerIndex: room.gameState.currentTurn,
      timeout: TURN_TIMEOUT,
    });

    setupTurnTimer(room, broadcast, sendToPlayer);
    triggerAIActionIfNeeded(room, broadcast, sendToPlayer);
    return;
  }

  // Bidding continues -- next turn
  broadcast(room, {
    type: 'turn_start',
    playerIndex: room.gameState.currentTurn,
    timeout: TURN_TIMEOUT,
  });

  setupTurnTimer(room, broadcast, sendToPlayer);
  triggerAIActionIfNeeded(room, broadcast, sendToPlayer);
}

/**
 * Handle a play from a player.
 */
export function handlePlay(
  room: Room,
  playerId: string,
  cardIds: number[],
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  const playerIndex = getPlayerIndex(room, playerId);
  if (playerIndex === -1) return;
  if (room.gameState.phase !== GamePhase.PLAYING) return;
  if (room.gameState.currentTurn !== playerIndex) return;

  clearTurnTimer(room);

  // Resolve card objects from IDs
  const player = room.gameState.players[playerIndex];
  const cards: Card[] = [];
  for (const id of cardIds) {
    const card = player.cards.find((c) => c.id === id);
    if (!card) {
      // Invalid card ID -- send error
      sendToPlayer(room, playerId, {
        type: 'error',
        message: 'Invalid card selection',
      });
      // Restart timer since the play failed
      setupTurnTimer(room, broadcast, sendToPlayer);
      return;
    }
    cards.push(card);
  }

  const prevState = room.gameState;
  room.gameState = playCards(room.gameState, playerIndex, cards);

  // If state did not change, play was invalid
  if (room.gameState === prevState) {
    sendToPlayer(room, playerId, {
      type: 'error',
      message: 'Invalid play',
    });
    setupTurnTimer(room, broadcast, sendToPlayer);
    return;
  }

  // Broadcast the play result
  const handResult = room.gameState.lastPlay!;
  broadcast(room, {
    type: 'play_result',
    playerIndex,
    cards,
    handType: handResult.type,
    remainingCount: room.gameState.players[playerIndex].cards.length,
  });

  // Check for win
  room.gameState = checkWin(room.gameState);

  if (room.gameState.phase === GamePhase.SETTLED) {
    clearTurnTimer(room);
    const winnerIndex = room.gameState.players.findIndex(
      (p) => p.cards.length === 0,
    );
    const landlordWon = winnerIndex === room.gameState.landlordIndex;
    const bidValue = room.gameState.bids.reduce((max, b) => Math.max(max, b.value), 1);
    const scoreResult = calculateScores(room.gameState, landlordWon, bidValue);

    broadcast(room, {
      type: 'game_over',
      winnerIndex,
      isLandlordWin: landlordWon,
      isSpring: room.gameState.isSpring,
      multiplier: room.gameState.multiplier,
    });

    // Record results for authenticated players
    for (let i = 0; i < room.players.length; i++) {
      if (room.players[i].isAI) continue;
      try {
        const userId = getPlayerUserId(room.players[i].id);
        if (userId) {
          const won = landlordWon ? i === room.gameState.landlordIndex : i !== room.gameState.landlordIndex;
          recordGameResult(userId, won);
        }
      } catch {}
    }
    return;
  }

  // Next turn
  broadcast(room, {
    type: 'turn_start',
    playerIndex: room.gameState.currentTurn,
    timeout: TURN_TIMEOUT,
  });

  setupTurnTimer(room, broadcast, sendToPlayer);
  triggerAIActionIfNeeded(room, broadcast, sendToPlayer);
}

/**
 * Handle a pass from a player.
 */
export function handlePass(
  room: Room,
  playerId: string,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  const playerIndex = getPlayerIndex(room, playerId);
  if (playerIndex === -1) return;
  if (room.gameState.phase !== GamePhase.PLAYING) return;
  if (room.gameState.currentTurn !== playerIndex) return;

  clearTurnTimer(room);

  const prevState = room.gameState;
  room.gameState = passTurn(room.gameState, playerIndex);

  // If state did not change, pass was invalid (e.g., must lead on free turn)
  if (room.gameState === prevState) {
    sendToPlayer(room, playerId, {
      type: 'error',
      message: 'Cannot pass on a free turn',
    });
    setupTurnTimer(room, broadcast, sendToPlayer);
    return;
  }

  broadcast(room, {
    type: 'pass_result',
    playerIndex,
  });

  // Next turn
  broadcast(room, {
    type: 'turn_start',
    playerIndex: room.gameState.currentTurn,
    timeout: TURN_TIMEOUT,
  });

  setupTurnTimer(room, broadcast, sendToPlayer);
  triggerAIActionIfNeeded(room, broadcast, sendToPlayer);
}

/**
 * Handle trust mode toggle. When enabled, AI plays for the player.
 */
export function handleTrust(
  room: Room,
  playerId: string,
  enabled: boolean,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  const playerIndex = getPlayerIndex(room, playerId);
  if (playerIndex === -1) return;

  room.gameState = {
    ...room.gameState,
    players: room.gameState.players.map((p, i) =>
      i === playerIndex ? { ...p, isTrust: enabled } : p,
    ),
  };

  // If it is currently this player's turn and trust is now on, trigger AI
  if (
    enabled &&
    room.gameState.currentTurn === playerIndex &&
    (room.gameState.phase === GamePhase.PLAYING ||
      room.gameState.phase === GamePhase.BIDDING)
  ) {
    triggerAIActionIfNeeded(room, broadcast, sendToPlayer);
  }
}

// ---------------------------------------------------------------------------
// Turn timer management
// ---------------------------------------------------------------------------

function setupTurnTimer(
  room: Room,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  startTurnTimer(room, {
    onTimeout: () => {
      handleTurnTimeout(room, broadcast, sendToPlayer);
    },
    onTick: (remaining: number) => {
      broadcast(room, {
        type: 'turn_start',
        playerIndex: room.gameState.currentTurn,
        timeout: remaining,
      });
    },
  });
}

/**
 * Handle turn timeout: auto-play for the current player.
 */
function handleTurnTimeout(
  room: Room,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  const currentPlayer = room.gameState.players[room.gameState.currentTurn];
  if (!currentPlayer) return;

  if (room.gameState.phase === GamePhase.BIDDING) {
    // Auto-pass on bid timeout
    handleBid(room, currentPlayer.id, 0, broadcast, sendToPlayer);
  } else if (room.gameState.phase === GamePhase.PLAYING) {
    // In trust mode or timeout: AI decides
    executeAIPlay(room, currentPlayer.id, broadcast, sendToPlayer);
  }
}

// ---------------------------------------------------------------------------
// AI action triggering
// ---------------------------------------------------------------------------

/**
 * If the current turn belongs to an AI player or a player in trust mode,
 * schedule an automatic action after a short delay.
 */
function triggerAIActionIfNeeded(
  room: Room,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  const currentIndex = room.gameState.currentTurn;
  const currentPlayer = room.gameState.players[currentIndex];
  if (!currentPlayer) return;

  const shouldAutoPlay = currentPlayer.isAI || currentPlayer.isTrust;
  if (!shouldAutoPlay) return;

  const delay = randomAIDelay();
  scheduleDelay(room, `ai-action-${currentIndex}`, delay, () => {
    if (room.gameState.phase === GamePhase.BIDDING) {
      executeAIBid(room, currentPlayer.id, broadcast, sendToPlayer);
    } else if (room.gameState.phase === GamePhase.PLAYING) {
      executeAIPlay(room, currentPlayer.id, broadcast, sendToPlayer);
    }
  });
}

/**
 * Execute an AI bid decision.
 * Simple strategy: bid 1 if no one has bid, otherwise pass.
 */
function executeAIBid(
  room: Room,
  playerId: string,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  const currentMaxBid = room.gameState.bids.reduce(
    (max, b) => Math.max(max, b.value),
    0,
  );

  // Simple AI bidding: randomly decide to bid or pass
  let bidValue = 0;
  if (currentMaxBid === 0) {
    // 50% chance to bid 1
    bidValue = Math.random() < 0.5 ? 1 : 0;
  } else if (currentMaxBid < 3) {
    // 30% chance to outbid
    bidValue = Math.random() < 0.3 ? currentMaxBid + 1 : 0;
  }

  handleBid(room, playerId, bidValue, broadcast, sendToPlayer);
}

/**
 * Execute an AI play decision using the shared aiPlay function.
 */
function executeAIPlay(
  room: Room,
  playerId: string,
  broadcast: BroadcastFn,
  sendToPlayer: SendToPlayerFn,
): void {
  const playerIndex = getPlayerIndex(room, playerId);
  if (playerIndex === -1) return;

  const player = room.gameState.players[playerIndex];

  // Determine if this is a free play
  const lastPlay =
    room.gameState.lastPlay === null ||
    room.gameState.lastPlayPlayerIndex === playerIndex
      ? null
      : room.gameState.lastPlay;

  const cardsToPlay = aiPlay(player.cards, lastPlay);

  if (cardsToPlay.length === 0) {
    // AI passes
    handlePass(room, playerId, broadcast, sendToPlayer);
  } else {
    // AI plays the selected cards
    const cardIds = cardsToPlay.map((c) => c.id);
    handlePlay(room, playerId, cardIds, broadcast, sendToPlayer);
  }
}

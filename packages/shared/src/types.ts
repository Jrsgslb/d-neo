// ---------------------------------------------------------------------------
// Dou Di Zhu shared type definitions
// ---------------------------------------------------------------------------

// --- Card primitives -------------------------------------------------------

export type Suit = 'spade' | 'heart' | 'diamond' | 'club' | 'joker';

export type Rank =
  | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10'
  | 'J' | 'Q' | 'K' | 'A' | '2'
  | 'Black' | 'Red';

export interface Card {
  suit: Suit;
  rank: Rank;
  /** Unique id in the range 0-53 */
  id: number;
}

// --- Hand types ------------------------------------------------------------

export enum HandType {
  PASS = 'PASS',
  SINGLE = 'SINGLE',
  PAIR = 'PAIR',
  TRIPLE = 'TRIPLE',
  TRIPLE_ONE = 'TRIPLE_ONE',
  TRIPLE_TWO = 'TRIPLE_TWO',
  STRAIGHT = 'STRAIGHT',
  CONSECUTIVE_PAIRS = 'CONSECUTIVE_PAIRS',
  AIRPLANE = 'AIRPLANE',
  AIRPLANE_WINGS = 'AIRPLANE_WINGS',
  BOMB = 'BOMB',
  KING_BOMB = 'KING_BOMB',
  QUAD_TWO = 'QUAD_TWO',
  QUAD_FOUR = 'QUAD_FOUR',
}

export interface HandResult {
  type: HandType;
  /** Numeric rank used for comparison (highest main rank) */
  mainRank: number;
  cards: Card[];
  /** Number of cards in the hand, used for straight/pair-chain length comparison */
  length?: number;
}

// --- Game phases -----------------------------------------------------------

export enum GamePhase {
  WAITING = 'WAITING',
  BIDDING = 'BIDDING',
  PLAYING = 'PLAYING',
  SETTLED = 'SETTLED',
}

// --- Player ----------------------------------------------------------------

export interface Player {
  id: string;
  nickname: string;
  cards: Card[];
  isReady: boolean;
  isAI: boolean;
  isTrust: boolean;
  playedCount: number;
}

// --- Game state ------------------------------------------------------------

export interface BidRecord {
  playerIndex: number;
  value: number; // 0 = pass, 1-3 = bid amount
}

export interface GameState {
  phase: GamePhase;
  players: Player[];
  landlordIndex: number;
  currentTurn: number;
  lastPlay: HandResult | null;
  /** Index of the player who made the lastPlay */
  lastPlayPlayerIndex: number;
  landlordCards: Card[];
  bids: BidRecord[];
  turnTimer: number;
  isSpring: boolean;
  multiplier: number;
  /** Number of consecutive passes */
  passCount: number;
}

// --- WebSocket messages ----------------------------------------------------

// Client -> Server

export interface ClientReady {
  type: 'ready';
}

export interface ClientBid {
  type: 'bid';
  value: number;
}

export interface ClientPlay {
  type: 'play';
  cardIds: number[];
}

export interface ClientPass {
  type: 'pass';
}

export interface ClientTrust {
  type: 'trust';
  enabled: boolean;
}

export interface ClientChat {
  type: 'chat';
  message: string;
}

export type EmoteType = 'egg' | 'water' | 'tomato' | 'flower' | 'slap';

export interface ClientEmote {
  type: 'emote';
  emoteType: EmoteType;
  targetPlayerIndex: number;
}

export type ClientMessage =
  | ClientReady
  | ClientBid
  | ClientPlay
  | ClientPass
  | ClientTrust
  | ClientChat
  | ClientEmote;

// Server -> Client

export interface ServerGameState {
  type: 'game_state';
  state: GameState;
}

export interface ServerDeal {
  type: 'deal';
  cards: Card[];
}

export interface ServerBidResult {
  type: 'bid_result';
  playerIndex: number;
  value: number;
  landlordIndex: number | null;
}

export interface ServerPlayResult {
  type: 'play_result';
  playerIndex: number;
  cards: Card[];
  handType: HandType;
  remainingCount: number;
}

export interface ServerPassResult {
  type: 'pass_result';
  playerIndex: number;
}

export interface ServerLandlordCards {
  type: 'landlord_cards';
  cards: Card[];
  landlordIndex: number;
}

export interface ServerGameOver {
  type: 'game_over';
  winnerIndex: number;
  isLandlordWin: boolean;
  isSpring: boolean;
  multiplier: number;
}

export interface ServerTurnStart {
  type: 'turn_start';
  playerIndex: number;
  timeout: number;
}

export interface ServerError {
  type: 'error';
  message: string;
}

export interface ServerChat {
  type: 'chat';
  playerIndex: number;
  message: string;
}

export interface ServerEmote {
  type: 'emote';
  fromPlayerIndex: number;
  targetPlayerIndex: number;
  emoteType: EmoteType;
}

export type ServerMessage =
  | ServerGameState
  | ServerDeal
  | ServerBidResult
  | ServerPlayResult
  | ServerPassResult
  | ServerLandlordCards
  | ServerGameOver
  | ServerTurnStart
  | ServerError
  | ServerChat
  | ServerEmote;

// ---------------------------------------------------------------------------
// Card Rendering Helpers
// ---------------------------------------------------------------------------

import type { Card, Suit, Rank } from '@ddz/shared';

// ---------------------------------------------------------------------------
// Suit display
// ---------------------------------------------------------------------------

const SUIT_SYMBOL: Record<Suit, string> = {
  spade: '♠',   // black spade
  heart: '♥',   // red heart
  diamond: '♦', // red diamond
  club: '♣',    // black club
  joker: '',
};

const SUIT_NAME_CN: Record<Suit, string> = {
  spade: '黑桃', // hei tao
  heart: '红心', // hong xin
  diamond: '方片', // fang pian
  club: '梅花',  // mei hua
  joker: '',
};

export function getSuitSymbol(suit: Suit): string {
  return SUIT_SYMBOL[suit];
}

export function getSuitNameCN(suit: Suit): string {
  return SUIT_NAME_CN[suit];
}

// ---------------------------------------------------------------------------
// Card colors
// ---------------------------------------------------------------------------

export function isRedSuit(suit: Suit): boolean {
  return suit === 'heart' || suit === 'diamond';
}

export function getCardColor(card: Card): string {
  if (card.rank === 'Red') return 'var(--color-card-red)';
  if (card.rank === 'Black') return 'var(--color-card-black)';
  return isRedSuit(card.suit) ? 'var(--color-card-red)' : 'var(--color-card-black)';
}

// ---------------------------------------------------------------------------
// Display name
// ---------------------------------------------------------------------------

const RANK_DISPLAY: Record<Rank, string> = {
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  'J': 'J',
  'Q': 'Q',
  'K': 'K',
  'A': 'A',
  '2': '2',
  'Black': 'BJ',
  'Red': 'RJ',
};

export function getRankDisplay(rank: Rank): string {
  return RANK_DISPLAY[rank];
}

/**
 * Full display string for a card, e.g. "spade-A", "heart-K", "JOKER"
 */
export function getCardDisplayName(card: Card): string {
  if (card.rank === 'Black') return '🃏'; // joker emoji
  if (card.rank === 'Red') return '🃏';
  return `${SUIT_SYMBOL[card.suit]}${RANK_DISPLAY[card.rank]}`;
}

/**
 * Returns true if the card is a joker.
 */
export function isJoker(card: Card): boolean {
  return card.suit === 'joker';
}

// ---------------------------------------------------------------------------
// Hand type display names (Chinese)
// ---------------------------------------------------------------------------

import { HandType } from '@ddz/shared';

const HAND_TYPE_CN: Record<HandType, string> = {
  [HandType.PASS]: '过',             // guo (pass)
  [HandType.SINGLE]: '单牌',     // dan pai
  [HandType.PAIR]: '对子',       // dui zi
  [HandType.TRIPLE]: '三条',     // san tiao
  [HandType.TRIPLE_ONE]: '三带一', // san dai yi
  [HandType.TRIPLE_TWO]: '三带二', // san dai er
  [HandType.STRAIGHT]: '顺子',   // shun zi
  [HandType.CONSECUTIVE_PAIRS]: '连对', // lian dui
  [HandType.AIRPLANE]: '飞机',   // fei ji
  [HandType.AIRPLANE_WINGS]: '飞机带翅膀', // fei ji dai chi bang
  [HandType.BOMB]: '炸弹',       // zha dan
  [HandType.KING_BOMB]: '王炸',  // wang zha
  [HandType.QUAD_TWO]: '四带二', // si dai er
  [HandType.QUAD_FOUR]: '四带四', // si dai si
};

export function getHandTypeName(handType: HandType): string {
  return HAND_TYPE_CN[handType] || handType;
}

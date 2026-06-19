import type { Card, Rank, Suit } from './types';

// ---------------------------------------------------------------------------
// Rank ordering: 3=3 .. A=14, 2=15, Black Joker=16, Red Joker=17
// ---------------------------------------------------------------------------

const RANK_ORDER: Record<Rank, number> = {
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  'J': 11,
  'Q': 12,
  'K': 13,
  'A': 14,
  '2': 15,
  'Black': 16,
  'Red': 17,
};

export { RANK_ORDER };

/**
 * Get the numeric value of a rank for comparison purposes.
 */
export function getRankValue(rank: Rank): number {
  return RANK_ORDER[rank];
}

/**
 * Standard ranks used by normal suited cards (no jokers).
 */
const STANDARD_RANKS: Rank[] = [
  '3', '4', '5', '6', '7', '8', '9', '10',
  'J', 'Q', 'K', 'A', '2',
];

const SUITS: Suit[] = ['spade', 'heart', 'diamond', 'club'];

/**
 * Create a standard 54-card deck.
 * Cards 0-51: 13 ranks x 4 suits
 * Card 52: Black Joker
 * Card 53: Red Joker
 */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  let id = 0;

  for (const rank of STANDARD_RANKS) {
    for (const suit of SUITS) {
      deck.push({ suit, rank, id });
      id++;
    }
  }

  // Black Joker
  deck.push({ suit: 'joker', rank: 'Black', id: 52 });
  // Red Joker
  deck.push({ suit: 'joker', rank: 'Red', id: 53 });

  return deck;
}

/**
 * Sort cards by rank descending (standard DDZ display order).
 * Red Joker > Black Joker > 2 > A > K > ... > 3
 * Within same rank, sort by suit: spade > heart > diamond > club
 */
export function sortCards(cards: Card[]): Card[] {
  const suitOrder: Record<Suit, number> = {
    spade: 4,
    heart: 3,
    diamond: 2,
    club: 1,
    joker: 5,
  };

  return [...cards].sort((a, b) => {
    const rankDiff = getRankValue(b.rank) - getRankValue(a.rank);
    if (rankDiff !== 0) return rankDiff;
    return suitOrder[b.suit] - suitOrder[a.suit];
  });
}

/**
 * Convert a card to a human-readable string.
 */
export function cardToString(card: Card): string {
  if (card.rank === 'Black') return 'Black Joker';
  if (card.rank === 'Red') return 'Red Joker';

  const suitSymbol: Record<string, string> = {
    spade: 'S',
    heart: 'H',
    diamond: 'D',
    club: 'C',
  };

  return `${suitSymbol[card.suit]}${card.rank}`;
}

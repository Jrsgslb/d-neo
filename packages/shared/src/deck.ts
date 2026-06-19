import type { Card } from './types';
import { CARDS_PER_PLAYER, LANDLORD_EXTRA } from './constants';

/**
 * Shuffle an array of cards in-place using Fisher-Yates algorithm.
 * Returns the same array reference (mutated).
 */
export function shuffleDeck(deck: Card[]): Card[] {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export interface DealResult {
  hands: [Card[], Card[], Card[]];
  landlordCards: Card[];
}

/**
 * Deal cards to 3 players (17 each) and set aside 3 landlord cards.
 * Assumes deck has exactly 54 cards and is already shuffled.
 */
export function dealCards(deck: Card[]): DealResult {
  const hands: [Card[], Card[], Card[]] = [[], [], []];

  for (let i = 0; i < CARDS_PER_PLAYER * 3; i++) {
    hands[i % 3].push(deck[i]);
  }

  const landlordCards = deck.slice(
    CARDS_PER_PLAYER * 3,
    CARDS_PER_PLAYER * 3 + LANDLORD_EXTRA,
  );

  return { hands, landlordCards };
}

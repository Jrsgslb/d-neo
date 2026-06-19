import type { Card, HandResult } from './types';
import { HandType } from './types';
import { identifyHand } from './hand';

/**
 * Determine whether `current` can beat `last`.
 *
 * Rules:
 * - King Bomb beats everything.
 * - Bomb beats everything except King Bomb.
 * - Same type with same length: higher mainRank wins.
 * - Different non-bomb types cannot beat each other.
 */
export function canBeat(current: HandResult, last: HandResult): boolean {
  // PASS never beats anything
  if (current.type === HandType.PASS) return false;

  // King bomb beats everything
  if (current.type === HandType.KING_BOMB) return true;
  if (last.type === HandType.KING_BOMB) return false;

  // Bomb beats any non-bomb
  if (current.type === HandType.BOMB && last.type !== HandType.BOMB) {
    return true;
  }
  // Non-bomb cannot beat bomb
  if (current.type !== HandType.BOMB && last.type === HandType.BOMB) {
    return false;
  }

  // Same type comparison
  if (current.type !== last.type) return false;

  // For straights and consecutive pairs and airplanes, must also match length
  if (
    current.type === HandType.STRAIGHT ||
    current.type === HandType.CONSECUTIVE_PAIRS ||
    current.type === HandType.AIRPLANE ||
    current.type === HandType.AIRPLANE_WINGS
  ) {
    if ((current.length ?? 0) !== (last.length ?? 0)) return false;
    // For airplane wings, also check total card count matches
    if (current.cards.length !== last.cards.length) return false;
  }

  // QUAD_TWO and QUAD_FOUR: must match total card count
  if (
    current.type === HandType.QUAD_TWO ||
    current.type === HandType.QUAD_FOUR
  ) {
    if (current.cards.length !== last.cards.length) return false;
  }

  return current.mainRank > last.mainRank;
}

/**
 * Validate and evaluate a play attempt.
 *
 * @param cards  The cards the player wants to play
 * @param lastPlay  The hand to beat, or null for a free play
 * @returns HandResult if the play is valid, null otherwise
 */
export function isValidPlay(
  cards: Card[],
  lastPlay: HandResult | null,
): HandResult | null {
  const hand = identifyHand(cards);
  if (!hand) return null;

  // Free play: any valid hand type works (but not PASS for free play)
  if (lastPlay === null) {
    return hand.type === HandType.PASS ? null : hand;
  }

  // Must beat the last play, or pass
  if (hand.type === HandType.PASS) {
    return hand;
  }

  if (canBeat(hand, lastPlay)) {
    return hand;
  }

  return null;
}

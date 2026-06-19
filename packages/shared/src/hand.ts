import type { Card, HandResult } from './types';
import { HandType } from './types';
import { getRankValue } from './card';
import {
  MIN_STRAIGHT_LENGTH,
  MIN_CONSECUTIVE_PAIRS,
  MIN_AIRPLANE_LENGTH,
} from './constants';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a frequency map: rankValue -> count
 */
function buildRankCounts(cards: Card[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const c of cards) {
    const v = getRankValue(c.rank);
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return counts;
}

/**
 * Check whether a rank value can appear in a straight / chain (3-14 only, i.e. 3 through A).
 * 2 (value 15) and Jokers (16, 17) are excluded.
 */
function isChainable(rankValue: number): boolean {
  return rankValue >= 3 && rankValue <= 14;
}

/**
 * Given a set of rank values, determine if they form a consecutive sequence.
 * Returns the sorted array if consecutive, or null otherwise.
 * All values must be chainable.
 */
function getConsecutive(values: number[]): number[] | null {
  if (values.length === 0) return null;
  for (const v of values) {
    if (!isChainable(v)) return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) return null;
  }
  return sorted;
}

/**
 * Group rank values by their frequency.
 * Returns a map: frequency -> sorted array of rank values with that frequency.
 */
function groupByFrequency(counts: Map<number, number>): Map<number, number[]> {
  const groups = new Map<number, number[]>();
  for (const [rank, count] of counts) {
    const arr = groups.get(count) ?? [];
    arr.push(rank);
    groups.set(count, arr);
  }
  // Sort each group
  for (const [, arr] of groups) {
    arr.sort((a, b) => a - b);
  }
  return groups;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Identify the hand type of a set of cards.
 * Returns null if the cards do not form any valid DDZ hand type.
 */
export function identifyHand(cards: Card[]): HandResult | null {
  const n = cards.length;

  // --- PASS (0 cards) ---
  if (n === 0) {
    return { type: HandType.PASS, mainRank: 0, cards: [] };
  }

  const counts = buildRankCounts(cards);
  const groups = groupByFrequency(counts);

  // Distinct rank values
  const distinctRanks = [...counts.keys()];

  // --- KING BOMB (both jokers) ---
  if (n === 2 && counts.has(16) && counts.has(17)) {
    return { type: HandType.KING_BOMB, mainRank: 17, cards: [...cards] };
  }

  // --- SINGLE ---
  if (n === 1) {
    return {
      type: HandType.SINGLE,
      mainRank: getRankValue(cards[0].rank),
      cards: [...cards],
    };
  }

  // --- PAIR ---
  if (n === 2 && counts.size === 1) {
    const rank = distinctRanks[0];
    if (counts.get(rank) === 2) {
      return { type: HandType.PAIR, mainRank: rank, cards: [...cards] };
    }
  }

  // --- TRIPLE ---
  if (n === 3 && counts.size === 1 && counts.get(distinctRanks[0]) === 3) {
    return {
      type: HandType.TRIPLE,
      mainRank: distinctRanks[0],
      cards: [...cards],
    };
  }

  // --- BOMB (4 same rank) ---
  if (n === 4 && counts.size === 1 && counts.get(distinctRanks[0]) === 4) {
    return {
      type: HandType.BOMB,
      mainRank: distinctRanks[0],
      cards: [...cards],
    };
  }

  // --- TRIPLE+ONE ---
  if (n === 4 && counts.size === 2) {
    const threes = groups.get(3);
    const ones = groups.get(1);
    if (threes && threes.length === 1 && ones && ones.length === 1) {
      return {
        type: HandType.TRIPLE_ONE,
        mainRank: threes[0],
        cards: [...cards],
      };
    }
  }

  // --- TRIPLE+TWO (pair as kicker) ---
  if (n === 5 && counts.size === 2) {
    const threes = groups.get(3);
    const twos = groups.get(2);
    if (threes && threes.length === 1 && twos && twos.length === 1) {
      return {
        type: HandType.TRIPLE_TWO,
        mainRank: threes[0],
        cards: [...cards],
      };
    }
  }

  // --- QUAD+2 singles (4+1+1) ---
  if (n === 6) {
    const fours = groups.get(4);
    if (fours && fours.length === 1) {
      // Remaining 2 cards must be two different singles (not a pair of same rank as the quad)
      const remaining = n - 4;
      if (remaining === 2) {
        return {
          type: HandType.QUAD_TWO,
          mainRank: fours[0],
          cards: [...cards],
        };
      }
    }
  }

  // --- QUAD+2 pairs (4+2+2) ---
  if (n === 8) {
    const fours = groups.get(4);
    const twos = groups.get(2);
    if (fours && fours.length === 1 && twos && twos.length === 2) {
      return {
        type: HandType.QUAD_FOUR,
        mainRank: fours[0],
        cards: [...cards],
      };
    }
  }

  // --- STRAIGHT (5+ consecutive singles, only 3-A) ---
  if (n >= MIN_STRAIGHT_LENGTH && counts.size === n) {
    // All ranks appear exactly once
    const allOnes = [...counts.values()].every((c) => c === 1);
    if (allOnes) {
      const seq = getConsecutive(distinctRanks);
      if (seq) {
        return {
          type: HandType.STRAIGHT,
          mainRank: seq[seq.length - 1],
          cards: [...cards],
          length: n,
        };
      }
    }
  }

  // --- CONSECUTIVE PAIRS (3+ consecutive pairs, only 3-A) ---
  if (n >= MIN_CONSECUTIVE_PAIRS * 2 && n % 2 === 0) {
    const allTwos = [...counts.values()].every((c) => c === 2);
    if (allTwos && counts.size >= MIN_CONSECUTIVE_PAIRS) {
      const seq = getConsecutive(distinctRanks);
      if (seq) {
        return {
          type: HandType.CONSECUTIVE_PAIRS,
          mainRank: seq[seq.length - 1],
          cards: [...cards],
          length: counts.size,
        };
      }
    }
  }

  // --- AIRPLANE (2+ consecutive triples, no kickers) ---
  // --- AIRPLANE+WINGS (consecutive triples + kickers) ---
  const airplaneResult = identifyAirplane(cards, counts, groups);
  if (airplaneResult) return airplaneResult;

  return null;
}

/**
 * Try to identify airplane patterns (consecutive triples with or without wings).
 */
function identifyAirplane(
  cards: Card[],
  counts: Map<number, number>,
  groups: Map<number, number[]>,
): HandResult | null {
  const n = cards.length;

  // Collect all rank values that appear >= 3 times
  const tripleRanks: number[] = [];
  for (const [rank, count] of counts) {
    if (count >= 3) {
      tripleRanks.push(rank);
    }
  }

  if (tripleRanks.length < MIN_AIRPLANE_LENGTH) return null;

  // Find all possible consecutive sequences of length >= 2 from tripleRanks
  // We need the longest valid consecutive chain
  const chainableTriples = tripleRanks.filter(isChainable).sort((a, b) => a - b);

  if (chainableTriples.length < MIN_AIRPLANE_LENGTH) return null;

  // Find all consecutive sub-sequences of length >= 2
  const chains: number[][] = [];
  let start = 0;
  for (let i = 1; i <= chainableTriples.length; i++) {
    if (i === chainableTriples.length || chainableTriples[i] !== chainableTriples[i - 1] + 1) {
      const chain = chainableTriples.slice(start, i);
      if (chain.length >= MIN_AIRPLANE_LENGTH) {
        // Generate all sub-chains of length >= 2
        for (let len = chain.length; len >= MIN_AIRPLANE_LENGTH; len--) {
          for (let j = 0; j <= chain.length - len; j++) {
            chains.push(chain.slice(j, j + len));
          }
        }
      }
      start = i;
    }
  }

  // Sort chains by length descending, then by start rank ascending
  chains.sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;
    return a[0] - b[0];
  });

  for (const chain of chains) {
    const tripleCount = chain.length;
    const tripleCards = tripleCount * 3;
    const kickerCards = n - tripleCards;

    // Pure airplane (no kickers)
    if (kickerCards === 0) {
      return {
        type: HandType.AIRPLANE,
        mainRank: chain[chain.length - 1],
        cards: [...cards],
        length: tripleCount,
      };
    }

    // Airplane + single wings: kickers = tripleCount singles
    if (kickerCards === tripleCount) {
      // Verify: the kicker cards are singles (not from the triple ranks used)
      // We need to check that we can form this pattern
      // Count remaining cards after using 3 from each chain rank
      const remainCounts = new Map(counts);
      for (const r of chain) {
        remainCounts.set(r, (remainCounts.get(r) ?? 0) - 3);
        if (remainCounts.get(r) === 0) remainCounts.delete(r);
      }
      const remainTotal = [...remainCounts.values()].reduce((s, c) => s + c, 0);
      if (remainTotal === tripleCount) {
        return {
          type: HandType.AIRPLANE_WINGS,
          mainRank: chain[chain.length - 1],
          cards: [...cards],
          length: tripleCount,
        };
      }
    }

    // Airplane + pair wings: kickers = tripleCount pairs
    if (kickerCards === tripleCount * 2) {
      const remainCounts = new Map(counts);
      for (const r of chain) {
        remainCounts.set(r, (remainCounts.get(r) ?? 0) - 3);
        if (remainCounts.get(r) === 0) remainCounts.delete(r);
      }
      // Check all remaining groups are pairs
      const allPairs = [...remainCounts.values()].every((c) => c === 2);
      const pairCount = remainCounts.size;
      if (allPairs && pairCount === tripleCount) {
        return {
          type: HandType.AIRPLANE_WINGS,
          mainRank: chain[chain.length - 1],
          cards: [...cards],
          length: tripleCount,
        };
      }
    }
  }

  return null;
}

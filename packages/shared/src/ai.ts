import type { Card, HandResult } from './types';
import { HandType } from './types';
import { getRankValue, sortCards } from './card';
import { identifyHand } from './hand';
import { canBeat } from './compare';

// ---------------------------------------------------------------------------
// Weak AI: find the smallest valid play that beats lastPlay
// ---------------------------------------------------------------------------

/**
 * AI decides which cards to play.
 *
 * Strategy (intentionally weak):
 * - If free play: play smallest single, pair, triple, or straight found.
 * - If must beat: iterate through possible plays from smallest to largest.
 * - Never hold bombs strategically; only use them as last resort.
 * - If nothing works, pass (return []).
 */
export function aiPlay(hand: Card[], lastPlay: HandResult | null): Card[] {
  if (hand.length === 0) return [];

  // Free play: lead with smallest possible hand
  if (lastPlay === null || lastPlay.type === HandType.PASS) {
    return aiFreePlay(hand);
  }

  // Must beat the last play
  return aiFollowPlay(hand, lastPlay);
}

// ---------------------------------------------------------------------------
// Free play (leading) — smart hand decomposition
// ---------------------------------------------------------------------------

function aiFreePlay(hand: Card[]): Card[] {
  // Endgame: if entire hand forms one valid play, play it all
  const wholeHand = identifyHand(hand);
  if (wholeHand && wholeHand.type !== HandType.PASS) {
    return hand;
  }

  const groups = groupByRank(hand);
  const ascending = [...groups].sort((a, b) => a.rankValue - b.rankValue);

  // Try to lead with multi-card combinations first (clears hand faster)

  // 1. Straights (5+ consecutive singles)
  const chainable = ascending.filter((g) => g.rankValue >= 3 && g.rankValue <= 14);
  for (let len = Math.min(12, chainable.length); len >= 5; len--) {
    for (let s = 0; s <= chainable.length - len; s++) {
      const slice = chainable.slice(s, s + len);
      let ok = true;
      for (let i = 1; i < slice.length; i++) {
        if (slice[i].rankValue !== slice[i - 1].rankValue + 1) { ok = false; break; }
      }
      if (ok) {
        return slice.map((g) => g.cards[0]);
      }
    }
  }

  // 2. Consecutive pairs (3+ consecutive pairs)
  const pairGroups = chainable.filter((g) => g.cards.length >= 2);
  for (let len = Math.min(10, pairGroups.length); len >= 3; len--) {
    for (let s = 0; s <= pairGroups.length - len; s++) {
      const slice = pairGroups.slice(s, s + len);
      let ok = true;
      for (let i = 1; i < slice.length; i++) {
        if (slice[i].rankValue !== slice[i - 1].rankValue + 1) { ok = false; break; }
      }
      if (ok) {
        const cards: Card[] = [];
        for (const g of slice) cards.push(...g.cards.slice(0, 2));
        return cards;
      }
    }
  }

  // 3. Airplane (2+ consecutive triples)
  const tripleGroups = chainable.filter((g) => g.cards.length >= 3);
  for (let len = Math.min(6, tripleGroups.length); len >= 2; len--) {
    for (let s = 0; s <= tripleGroups.length - len; s++) {
      const slice = tripleGroups.slice(s, s + len);
      let ok = true;
      for (let i = 1; i < slice.length; i++) {
        if (slice[i].rankValue !== slice[i - 1].rankValue + 1) { ok = false; break; }
      }
      if (ok) {
        const tripleCards: Card[] = [];
        const usedIds = new Set<number>();
        for (const g of slice) {
          const t = g.cards.slice(0, 3);
          tripleCards.push(...t);
          for (const c of t) usedIds.add(c.id);
        }
        const remaining = hand.filter((c) => !usedIds.has(c.id));
        if (remaining.length >= len) {
          const kickers = sortCards(remaining).reverse().slice(0, len);
          return [...tripleCards, ...kickers];
        }
        return tripleCards;
      }
    }
  }

  // 4. Triple + kicker (weakest triple)
  for (const g of ascending) {
    if (g.cards.length >= 3 && g.rankValue < 15) {
      const triple = g.cards.slice(0, 3);
      const remaining = hand.filter((c) => !triple.some((t) => t.id === c.id));
      if (remaining.length >= 1) {
        const kicker = sortCards(remaining).reverse().slice(0, 1);
        return [...triple, ...kicker];
      }
      return triple;
    }
  }

  // 5. Pairs (weakest pair, skip bombs)
  for (const g of ascending) {
    if (g.cards.length === 2) {
      return g.cards.slice(0, 2);
    }
  }

  // 6. Single (weakest non-bomb card)
  for (const g of ascending) {
    if (g.cards.length < 4) {
      return [g.cards[0]];
    }
  }

  // Fallback: weakest card
  return [ascending[0].cards[0]];
}

// ---------------------------------------------------------------------------
// Follow play (must beat)
// ---------------------------------------------------------------------------

function aiFollowPlay(hand: Card[], lastPlay: HandResult): Card[] {
  const candidates = findBeatingPlays(hand, lastPlay);
  if (candidates.length === 0) return [];

  // Pick the weakest beating play (lowest mainRank)
  candidates.sort((a, b) => a.mainRank - b.mainRank);
  return candidates[0].cards;
}

/**
 * Find all possible plays from hand that can beat lastPlay.
 */
function findBeatingPlays(hand: Card[], lastPlay: HandResult): HandResult[] {
  const results: HandResult[] = [];

  switch (lastPlay.type) {
    case HandType.SINGLE:
      results.push(...findSingles(hand, lastPlay));
      break;
    case HandType.PAIR:
      results.push(...findPairs(hand, lastPlay));
      break;
    case HandType.TRIPLE:
      results.push(...findTriples(hand, lastPlay, 0));
      break;
    case HandType.TRIPLE_ONE:
      results.push(...findTriplesWithKickers(hand, lastPlay, 1));
      break;
    case HandType.TRIPLE_TWO:
      results.push(...findTriplesWithKickers(hand, lastPlay, 2));
      break;
    case HandType.STRAIGHT:
      results.push(...findStraights(hand, lastPlay));
      break;
    case HandType.CONSECUTIVE_PAIRS:
      results.push(...findConsecutivePairs(hand, lastPlay));
      break;
    case HandType.AIRPLANE:
    case HandType.AIRPLANE_WINGS:
      results.push(...findAirplanes(hand, lastPlay));
      break;
    case HandType.BOMB:
      results.push(...findBombs(hand, lastPlay.mainRank));
      break;
    case HandType.QUAD_TWO:
    case HandType.QUAD_FOUR:
      results.push(...findQuads(hand, lastPlay));
      break;
    default:
      break;
  }

  // Also try bombs/king bomb if we haven't beaten it yet
  if (lastPlay.type !== HandType.BOMB && lastPlay.type !== HandType.KING_BOMB) {
    results.push(...findBombs(hand, -1));
  }
  results.push(...findKingBomb(hand));

  return results;
}

// ---------------------------------------------------------------------------
// Play finders
// ---------------------------------------------------------------------------

interface RankGroup {
  rankValue: number;
  cards: Card[];
}

function groupByRank(hand: Card[]): RankGroup[] {
  const map = new Map<number, Card[]>();
  for (const c of hand) {
    const v = getRankValue(c.rank);
    const arr = map.get(v) ?? [];
    arr.push(c);
    map.set(v, arr);
  }
  const groups: RankGroup[] = [];
  for (const [rankValue, cards] of map) {
    groups.push({ rankValue, cards });
  }
  groups.sort((a, b) => a.rankValue - b.rankValue);
  return groups;
}

function findSingles(hand: Card[], lastPlay: HandResult): HandResult[] {
  const results: HandResult[] = [];
  const groups = groupByRank(hand);
  for (const g of groups) {
    if (g.rankValue > lastPlay.mainRank) {
      results.push({
        type: HandType.SINGLE,
        mainRank: g.rankValue,
        cards: [g.cards[0]],
      });
    }
  }
  return results;
}

function findPairs(hand: Card[], lastPlay: HandResult): HandResult[] {
  const results: HandResult[] = [];
  const groups = groupByRank(hand);
  for (const g of groups) {
    if (g.cards.length >= 2 && g.rankValue > lastPlay.mainRank) {
      results.push({
        type: HandType.PAIR,
        mainRank: g.rankValue,
        cards: g.cards.slice(0, 2),
      });
    }
  }
  return results;
}

function findTriples(
  hand: Card[],
  lastPlay: HandResult,
  _kickerSize: number,
): HandResult[] {
  const results: HandResult[] = [];
  const groups = groupByRank(hand);
  for (const g of groups) {
    if (g.cards.length >= 3 && g.rankValue > lastPlay.mainRank) {
      results.push({
        type: HandType.TRIPLE,
        mainRank: g.rankValue,
        cards: g.cards.slice(0, 3),
      });
    }
  }
  return results;
}

function findTriplesWithKickers(
  hand: Card[],
  lastPlay: HandResult,
  kickerSize: number,
): HandResult[] {
  const results: HandResult[] = [];
  const groups = groupByRank(hand);

  for (const g of groups) {
    if (g.cards.length >= 3 && g.rankValue > lastPlay.mainRank) {
      const tripleCards = g.cards.slice(0, 3);
      const remaining = hand.filter(
        (c) => !tripleCards.some((tc) => tc.id === c.id),
      );

      if (kickerSize === 1 && remaining.length >= 1) {
        // Pick weakest single as kicker
        const sorted = sortCards(remaining);
        results.push({
          type: HandType.TRIPLE_ONE,
          mainRank: g.rankValue,
          cards: [...tripleCards, sorted[sorted.length - 1]],
        });
      } else if (kickerSize === 2) {
        // Find a pair as kicker
        const rGroups = groupByRank(remaining);
        for (const rg of rGroups) {
          if (rg.cards.length >= 2) {
            results.push({
              type: HandType.TRIPLE_TWO,
              mainRank: g.rankValue,
              cards: [...tripleCards, ...rg.cards.slice(0, 2)],
            });
            break; // Just need one kicker pair
          }
        }
      }
    }
  }
  return results;
}

function findStraights(hand: Card[], lastPlay: HandResult): HandResult[] {
  const results: HandResult[] = [];
  const targetLen = lastPlay.length ?? lastPlay.cards.length;
  const groups = groupByRank(hand);

  // Only use chainable ranks (3-14)
  const chainable = groups.filter(
    (g) => g.rankValue >= 3 && g.rankValue <= 14,
  );

  // Try to find consecutive sequences of targetLen
  for (let start = 0; start <= chainable.length - targetLen; start++) {
    const slice = chainable.slice(start, start + targetLen);
    // Check consecutive
    let isConsec = true;
    for (let i = 1; i < slice.length; i++) {
      if (slice[i].rankValue !== slice[i - 1].rankValue + 1) {
        isConsec = false;
        break;
      }
    }
    if (!isConsec) continue;

    const topRank = slice[slice.length - 1].rankValue;
    if (topRank > lastPlay.mainRank) {
      // Consecutive sequence that beats lastPlay
      // We need exactly targetLen - but mainRank comparison uses the top
      // Actually for straights, same length required AND higher mainRank
      results.push({
        type: HandType.STRAIGHT,
        mainRank: topRank,
        cards: slice.map((g) => g.cards[0]),
        length: targetLen,
      });
    }
  }
  return results;
}

function findConsecutivePairs(
  hand: Card[],
  lastPlay: HandResult,
): HandResult[] {
  const results: HandResult[] = [];
  const targetLen = lastPlay.length ?? lastPlay.cards.length / 2;
  const groups = groupByRank(hand);

  // Only pairs from chainable ranks
  const pairGroups = groups.filter(
    (g) => g.cards.length >= 2 && g.rankValue >= 3 && g.rankValue <= 14,
  );

  for (let start = 0; start <= pairGroups.length - targetLen; start++) {
    const slice = pairGroups.slice(start, start + targetLen);
    let isConsec = true;
    for (let i = 1; i < slice.length; i++) {
      if (slice[i].rankValue !== slice[i - 1].rankValue + 1) {
        isConsec = false;
        break;
      }
    }
    if (!isConsec) continue;

    const topRank = slice[slice.length - 1].rankValue;
    if (topRank > lastPlay.mainRank) {
      const playCards: Card[] = [];
      for (const g of slice) {
        playCards.push(...g.cards.slice(0, 2));
      }
      results.push({
        type: HandType.CONSECUTIVE_PAIRS,
        mainRank: topRank,
        cards: playCards,
        length: targetLen,
      });
    }
  }
  return results;
}

function findAirplanes(hand: Card[], lastPlay: HandResult): HandResult[] {
  const results: HandResult[] = [];
  const groups = groupByRank(hand);
  const totalCards = lastPlay.cards.length;
  const tripleCount = lastPlay.length ?? 0;

  if (tripleCount < 2) return results;

  // Determine kicker type
  const kickerTotal = totalCards - tripleCount * 3;
  const kickerPerTriple = tripleCount > 0 ? kickerTotal / tripleCount : 0;

  // Find consecutive triples of the same length
  const tripleGroups = groups.filter(
    (g) => g.cards.length >= 3 && g.rankValue >= 3 && g.rankValue <= 14,
  );

  for (
    let start = 0;
    start <= tripleGroups.length - tripleCount;
    start++
  ) {
    const slice = tripleGroups.slice(start, start + tripleCount);
    let isConsec = true;
    for (let i = 1; i < slice.length; i++) {
      if (slice[i].rankValue !== slice[i - 1].rankValue + 1) {
        isConsec = false;
        break;
      }
    }
    if (!isConsec) continue;

    const topRank = slice[slice.length - 1].rankValue;
    if (topRank <= lastPlay.mainRank) continue;

    const tripleCards: Card[] = [];
    const usedIds = new Set<number>();
    for (const g of slice) {
      const three = g.cards.slice(0, 3);
      tripleCards.push(...three);
      for (const c of three) usedIds.add(c.id);
    }

    if (kickerPerTriple === 0) {
      // Pure airplane
      results.push({
        type: HandType.AIRPLANE,
        mainRank: topRank,
        cards: tripleCards,
        length: tripleCount,
      });
    } else {
      const remaining = hand.filter((c) => !usedIds.has(c.id));
      if (kickerPerTriple === 1 && remaining.length >= tripleCount) {
        // Single kickers
        const kickers = sortCards(remaining)
          .reverse()
          .slice(0, tripleCount);
        results.push({
          type: HandType.AIRPLANE_WINGS,
          mainRank: topRank,
          cards: [...tripleCards, ...kickers],
          length: tripleCount,
        });
      } else if (kickerPerTriple === 2) {
        // Pair kickers
        const rGroups = groupByRank(remaining);
        const pairKickers: Card[] = [];
        for (const rg of rGroups) {
          if (rg.cards.length >= 2 && pairKickers.length < tripleCount * 2) {
            pairKickers.push(...rg.cards.slice(0, 2));
          }
        }
        if (pairKickers.length === tripleCount * 2) {
          results.push({
            type: HandType.AIRPLANE_WINGS,
            mainRank: topRank,
            cards: [...tripleCards, ...pairKickers],
            length: tripleCount,
          });
        }
      }
    }
  }
  return results;
}

function findBombs(hand: Card[], minRank: number): HandResult[] {
  const results: HandResult[] = [];
  const groups = groupByRank(hand);
  for (const g of groups) {
    if (g.cards.length === 4 && g.rankValue > minRank) {
      results.push({
        type: HandType.BOMB,
        mainRank: g.rankValue,
        cards: g.cards.slice(0, 4),
      });
    }
  }
  return results;
}

function findQuads(hand: Card[], lastPlay: HandResult): HandResult[] {
  const results: HandResult[] = [];
  const groups = groupByRank(hand);
  const isQuadFour = lastPlay.type === HandType.QUAD_FOUR;

  for (const g of groups) {
    if (g.cards.length === 4 && g.rankValue > lastPlay.mainRank) {
      const quadCards = g.cards.slice(0, 4);
      const remaining = hand.filter(
        (c) => !quadCards.some((qc) => qc.id === c.id),
      );

      if (isQuadFour) {
        // Need 2 pairs
        const rGroups = groupByRank(remaining);
        const pairs: Card[] = [];
        for (const rg of rGroups) {
          if (rg.cards.length >= 2 && pairs.length < 4) {
            pairs.push(...rg.cards.slice(0, 2));
          }
        }
        if (pairs.length === 4) {
          results.push({
            type: HandType.QUAD_FOUR,
            mainRank: g.rankValue,
            cards: [...quadCards, ...pairs],
          });
        }
      } else {
        // Need 2 singles
        if (remaining.length >= 2) {
          const kickers = sortCards(remaining)
            .reverse()
            .slice(0, 2);
          results.push({
            type: HandType.QUAD_TWO,
            mainRank: g.rankValue,
            cards: [...quadCards, ...kickers],
          });
        }
      }
    }
  }
  return results;
}

function findKingBomb(hand: Card[]): HandResult[] {
  const hasBlack = hand.some((c) => c.rank === 'Black');
  const hasRed = hand.some((c) => c.rank === 'Red');
  if (hasBlack && hasRed) {
    const bj = hand.find((c) => c.rank === 'Black')!;
    const rj = hand.find((c) => c.rank === 'Red')!;
    return [
      {
        type: HandType.KING_BOMB,
        mainRank: 17,
        cards: [bj, rj],
      },
    ];
  }
  return [];
}

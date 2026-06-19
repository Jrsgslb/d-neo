import { describe, it, expect } from 'vitest';
import type { Card, HandResult } from '../types';
import { HandType } from '../types';
import { identifyHand } from '../hand';
import { canBeat, isValidPlay } from '../compare';
import { createDeck, sortCards, getRankValue } from '../card';
import { shuffleDeck, dealCards } from '../deck';
import { aiPlay } from '../ai';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/**
 * Create a card with the given rank, suit defaults based on rank.
 */
function card(rank: string, suit = 'spade', id = 0): Card {
  return { rank, suit, id } as Card;
}

/**
 * Create multiple cards from shorthand.
 * Format: "3s 4h 5d 6c 7s" (rank + suit initial)
 * Jokers: "Bj" (Black Joker), "Rj" (Red Joker)
 */
function cards(desc: string): Card[] {
  const suitMap: Record<string, string> = {
    s: 'spade',
    h: 'heart',
    d: 'diamond',
    c: 'club',
    j: 'joker',
  };
  let id = 0;
  return desc.split(/\s+/).filter(Boolean).map((token) => {
    if (token === 'Bj') return { suit: 'joker', rank: 'Black', id: id++ } as Card;
    if (token === 'Rj') return { suit: 'joker', rank: 'Red', id: id++ } as Card;
    // Last char is suit
    const suitChar = token[token.length - 1];
    const rank = token.slice(0, -1);
    return { suit: suitMap[suitChar] ?? 'spade', rank, id: id++ } as Card;
  });
}

// ---------------------------------------------------------------------------
// Hand identification tests
// ---------------------------------------------------------------------------

describe('identifyHand', () => {
  describe('PASS', () => {
    it('should identify empty array as PASS', () => {
      const result = identifyHand([]);
      expect(result).not.toBeNull();
      expect(result!.type).toBe(HandType.PASS);
    });
  });

  describe('SINGLE', () => {
    it('should identify a single card', () => {
      const result = identifyHand(cards('3s'));
      expect(result).not.toBeNull();
      expect(result!.type).toBe(HandType.SINGLE);
      expect(result!.mainRank).toBe(3);
    });

    it('should identify a single Ace', () => {
      const result = identifyHand(cards('As'));
      expect(result!.type).toBe(HandType.SINGLE);
      expect(result!.mainRank).toBe(14);
    });

    it('should identify a single 2', () => {
      const result = identifyHand(cards('2s'));
      expect(result!.type).toBe(HandType.SINGLE);
      expect(result!.mainRank).toBe(15);
    });

    it('should identify Black Joker as single', () => {
      const result = identifyHand([{ suit: 'joker', rank: 'Black', id: 52 }]);
      expect(result!.type).toBe(HandType.SINGLE);
      expect(result!.mainRank).toBe(16);
    });

    it('should identify Red Joker as single', () => {
      const result = identifyHand([{ suit: 'joker', rank: 'Red', id: 53 }]);
      expect(result!.type).toBe(HandType.SINGLE);
      expect(result!.mainRank).toBe(17);
    });
  });

  describe('PAIR', () => {
    it('should identify a pair of 3s', () => {
      const result = identifyHand(cards('3s 3h'));
      expect(result!.type).toBe(HandType.PAIR);
      expect(result!.mainRank).toBe(3);
    });

    it('should identify a pair of 2s', () => {
      const result = identifyHand(cards('2s 2h'));
      expect(result!.type).toBe(HandType.PAIR);
      expect(result!.mainRank).toBe(15);
    });

    it('should not identify two jokers as a pair', () => {
      // Two jokers = King Bomb, not a pair
      const result = identifyHand(cards('Bj Rj'));
      expect(result!.type).toBe(HandType.KING_BOMB);
    });

    it('should reject two different ranks as pair', () => {
      const result = identifyHand(cards('3s 4s'));
      // This is 2 cards of different ranks, not a valid pair
      expect(result).toBeNull();
    });
  });

  describe('TRIPLE', () => {
    it('should identify three of a kind', () => {
      const result = identifyHand(cards('5s 5h 5d'));
      expect(result!.type).toBe(HandType.TRIPLE);
      expect(result!.mainRank).toBe(5);
    });
  });

  describe('TRIPLE_ONE', () => {
    it('should identify triple + one', () => {
      const result = identifyHand(cards('5s 5h 5d 3c'));
      expect(result!.type).toBe(HandType.TRIPLE_ONE);
      expect(result!.mainRank).toBe(5);
    });

    it('should not confuse with bomb', () => {
      const result = identifyHand(cards('5s 5h 5d 5c'));
      expect(result!.type).toBe(HandType.BOMB);
    });
  });

  describe('TRIPLE_TWO', () => {
    it('should identify triple + pair', () => {
      const result = identifyHand(cards('Ks Kh Kd 3s 3h'));
      expect(result!.type).toBe(HandType.TRIPLE_TWO);
      expect(result!.mainRank).toBe(13);
    });

    it('should not identify triple + two different singles as triple+two', () => {
      const result = identifyHand(cards('Ks Kh Kd 3s 4h'));
      // 3+1+1 = not a valid triple+two (kicker must be pair)
      expect(result).toBeNull();
    });
  });

  describe('BOMB', () => {
    it('should identify four of a kind', () => {
      const result = identifyHand(cards('7s 7h 7d 7c'));
      expect(result!.type).toBe(HandType.BOMB);
      expect(result!.mainRank).toBe(7);
    });

    it('should identify bomb of 2s', () => {
      const result = identifyHand(cards('2s 2h 2d 2c'));
      expect(result!.type).toBe(HandType.BOMB);
      expect(result!.mainRank).toBe(15);
    });
  });

  describe('KING_BOMB', () => {
    it('should identify both jokers as king bomb', () => {
      const result = identifyHand(cards('Bj Rj'));
      expect(result!.type).toBe(HandType.KING_BOMB);
      expect(result!.mainRank).toBe(17);
    });
  });

  describe('STRAIGHT', () => {
    it('should identify 5-card straight (3-7)', () => {
      const result = identifyHand(cards('3s 4h 5d 6c 7s'));
      expect(result!.type).toBe(HandType.STRAIGHT);
      expect(result!.mainRank).toBe(7);
      expect(result!.length).toBe(5);
    });

    it('should identify straight ending at A (10-A)', () => {
      const result = identifyHand(cards('10s Jh Qd Kc As'));
      expect(result!.type).toBe(HandType.STRAIGHT);
      expect(result!.mainRank).toBe(14);
      expect(result!.length).toBe(5);
    });

    it('should identify long straight (3-A)', () => {
      const cs = cards('3s 4h 5d 6c 7s 8h 9d 10c Js Qh Kd As');
      expect(cs.length).toBe(12);
      const result = identifyHand(cs);
      expect(result!.type).toBe(HandType.STRAIGHT);
      expect(result!.mainRank).toBe(14);
      expect(result!.length).toBe(12);
    });

    it('should reject straight containing 2', () => {
      // A-2 is NOT a valid straight extension in DDZ
      const result = identifyHand(cards('10s Jh Qd Kc As 2h'));
      // This is 6 cards, all different ranks, but 2 is not chainable
      expect(result).toBeNull();
    });

    it('should reject straight with jokers', () => {
      const result = identifyHand(cards('Qs Kh Ad Bj Rj'));
      expect(result).toBeNull();
    });

    it('should reject 4-card sequence (too short)', () => {
      const result = identifyHand(cards('3s 4h 5d 6c'));
      expect(result).toBeNull();
    });

    it('should reject non-consecutive cards', () => {
      const result = identifyHand(cards('3s 4h 5d 7c 8s'));
      expect(result).toBeNull();
    });
  });

  describe('CONSECUTIVE_PAIRS', () => {
    it('should identify 3 consecutive pairs (3-5)', () => {
      const result = identifyHand(cards('3s 3h 4s 4h 5s 5h'));
      expect(result!.type).toBe(HandType.CONSECUTIVE_PAIRS);
      expect(result!.mainRank).toBe(5);
      expect(result!.length).toBe(3);
    });

    it('should identify 4 consecutive pairs', () => {
      const result = identifyHand(cards('7s 7h 8s 8h 9s 9h 10s 10h'));
      expect(result!.type).toBe(HandType.CONSECUTIVE_PAIRS);
      expect(result!.mainRank).toBe(10);
      expect(result!.length).toBe(4);
    });

    it('should reject consecutive pairs containing 2', () => {
      const result = identifyHand(cards('Ks Kh As Ah 2s 2h'));
      // 2 (value 15) is not chainable
      expect(result).toBeNull();
    });

    it('should reject 2 consecutive pairs (minimum is 3)', () => {
      const result = identifyHand(cards('3s 3h 4s 4h'));
      // Only 2 pairs, need minimum 3
      expect(result).toBeNull();
    });
  });

  describe('AIRPLANE', () => {
    it('should identify pure airplane (2 consecutive triples)', () => {
      const result = identifyHand(cards('3s 3h 3d 4s 4h 4d'));
      expect(result!.type).toBe(HandType.AIRPLANE);
      expect(result!.mainRank).toBe(4);
      expect(result!.length).toBe(2);
    });

    it('should identify 3 consecutive triples', () => {
      const result = identifyHand(cards('5s 5h 5d 6s 6h 6d 7s 7h 7d'));
      expect(result!.type).toBe(HandType.AIRPLANE);
      expect(result!.mainRank).toBe(7);
      expect(result!.length).toBe(3);
    });

    it('should reject airplane containing 2', () => {
      const result = identifyHand(cards('As Ah Ad 2s 2h 2d'));
      // A(14) + 2(15) -> 2 is not chainable
      expect(result).toBeNull();
    });
  });

  describe('AIRPLANE_WINGS', () => {
    it('should identify airplane + single wings', () => {
      // 333-444 + 5,6 (two triples + two singles)
      const result = identifyHand(cards('3s 3h 3d 4s 4h 4d 5s 6s'));
      expect(result!.type).toBe(HandType.AIRPLANE_WINGS);
      expect(result!.mainRank).toBe(4);
      expect(result!.length).toBe(2);
    });

    it('should identify airplane + pair wings', () => {
      // 333-444 + 55,66 (two triples + two pairs)
      const result = identifyHand(cards('3s 3h 3d 4s 4h 4d 5s 5h 6s 6h'));
      expect(result!.type).toBe(HandType.AIRPLANE_WINGS);
      expect(result!.mainRank).toBe(4);
      expect(result!.length).toBe(2);
    });

    it('should identify 3 triples + 3 singles', () => {
      const result = identifyHand(
        cards('5s 5h 5d 6s 6h 6d 7s 7h 7d 3s 8s 9s'),
      );
      expect(result!.type).toBe(HandType.AIRPLANE_WINGS);
      expect(result!.mainRank).toBe(7);
      expect(result!.length).toBe(3);
    });
  });

  describe('QUAD_TWO', () => {
    it('should identify quad + 2 singles', () => {
      const result = identifyHand(cards('8s 8h 8d 8c 3s 5h'));
      expect(result!.type).toBe(HandType.QUAD_TWO);
      expect(result!.mainRank).toBe(8);
    });
  });

  describe('QUAD_FOUR', () => {
    it('should identify quad + 2 pairs', () => {
      const result = identifyHand(cards('8s 8h 8d 8c 3s 3h 5s 5h'));
      expect(result!.type).toBe(HandType.QUAD_FOUR);
      expect(result!.mainRank).toBe(8);
    });
  });

  describe('invalid hands', () => {
    it('should reject 2 cards of different ranks (not pair, not joker pair)', () => {
      expect(identifyHand(cards('3s 5h'))).toBeNull();
    });

    it('should reject 3 cards that are not triple', () => {
      expect(identifyHand(cards('3s 3h 5d'))).toBeNull();
    });

    it('should reject random 5 cards that form nothing', () => {
      expect(identifyHand(cards('3s 3h 5d 7c 9s'))).toBeNull();
    });

    it('should reject triple + two different singles', () => {
      expect(identifyHand(cards('Ks Kh Kd 3s 4h'))).toBeNull();
    });
  });
});

// ---------------------------------------------------------------------------
// Comparison tests
// ---------------------------------------------------------------------------

describe('canBeat', () => {
  it('higher single beats lower single', () => {
    const a: HandResult = { type: HandType.SINGLE, mainRank: 5, cards: [] };
    const b: HandResult = { type: HandType.SINGLE, mainRank: 3, cards: [] };
    expect(canBeat(a, b)).toBe(true);
    expect(canBeat(b, a)).toBe(false);
  });

  it('same rank does not beat', () => {
    const a: HandResult = { type: HandType.SINGLE, mainRank: 5, cards: [] };
    const b: HandResult = { type: HandType.SINGLE, mainRank: 5, cards: [] };
    expect(canBeat(a, b)).toBe(false);
  });

  it('bomb beats non-bomb', () => {
    const bomb: HandResult = {
      type: HandType.BOMB,
      mainRank: 3,
      cards: cards('3s 3h 3d 3c'),
    };
    const straight: HandResult = {
      type: HandType.STRAIGHT,
      mainRank: 14,
      cards: cards('10s Jh Qd Kc As'),
      length: 5,
    };
    expect(canBeat(bomb, straight)).toBe(true);
    expect(canBeat(straight, bomb)).toBe(false);
  });

  it('higher bomb beats lower bomb', () => {
    const bombA: HandResult = {
      type: HandType.BOMB,
      mainRank: 8,
      cards: cards('8s 8h 8d 8c'),
    };
    const bombB: HandResult = {
      type: HandType.BOMB,
      mainRank: 5,
      cards: cards('5s 5h 5d 5c'),
    };
    expect(canBeat(bombA, bombB)).toBe(true);
    expect(canBeat(bombB, bombA)).toBe(false);
  });

  it('king bomb beats everything', () => {
    const kb: HandResult = { type: HandType.KING_BOMB, mainRank: 17, cards: cards('Bj Rj') };
    const bomb: HandResult = {
      type: HandType.BOMB,
      mainRank: 15,
      cards: cards('2s 2h 2d 2c'),
    };
    expect(canBeat(kb, bomb)).toBe(true);
    expect(canBeat(bomb, kb)).toBe(false);
  });

  it('different non-bomb types cannot beat each other', () => {
    const single: HandResult = { type: HandType.SINGLE, mainRank: 14, cards: [] };
    const pair: HandResult = { type: HandType.PAIR, mainRank: 3, cards: [] };
    expect(canBeat(single, pair)).toBe(false);
    expect(canBeat(pair, single)).toBe(false);
  });

  it('straights of different lengths cannot beat each other', () => {
    const s5: HandResult = {
      type: HandType.STRAIGHT,
      mainRank: 8,
      cards: cards('4s 5h 6d 7c 8s'),
      length: 5,
    };
    const s6: HandResult = {
      type: HandType.STRAIGHT,
      mainRank: 9,
      cards: cards('4s 5h 6d 7c 8s 9h'),
      length: 6,
    };
    expect(canBeat(s6, s5)).toBe(false);
    expect(canBeat(s5, s6)).toBe(false);
  });

  it('higher straight of same length beats lower', () => {
    const s1: HandResult = {
      type: HandType.STRAIGHT,
      mainRank: 8,
      cards: cards('4s 5h 6d 7c 8s'),
      length: 5,
    };
    const s2: HandResult = {
      type: HandType.STRAIGHT,
      mainRank: 7,
      cards: cards('3s 4h 5d 6c 7s'),
      length: 5,
    };
    expect(canBeat(s1, s2)).toBe(true);
  });

  it('PASS never beats anything', () => {
    const pass: HandResult = { type: HandType.PASS, mainRank: 0, cards: [] };
    const single: HandResult = { type: HandType.SINGLE, mainRank: 3, cards: [] };
    expect(canBeat(pass, single)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// isValidPlay tests
// ---------------------------------------------------------------------------

describe('isValidPlay', () => {
  it('any valid hand works on free play', () => {
    const result = isValidPlay(cards('3s'), null);
    expect(result).not.toBeNull();
    expect(result!.type).toBe(HandType.SINGLE);
  });

  it('PASS is not valid on free play', () => {
    const result = isValidPlay([], null);
    expect(result).toBeNull();
  });

  it('PASS is valid when following', () => {
    const lastPlay: HandResult = {
      type: HandType.SINGLE,
      mainRank: 14,
      cards: cards('As'),
    };
    const result = isValidPlay([], lastPlay);
    expect(result).not.toBeNull();
    expect(result!.type).toBe(HandType.PASS);
  });

  it('must beat last play with same type', () => {
    const lastPlay: HandResult = {
      type: HandType.SINGLE,
      mainRank: 5,
      cards: cards('5s'),
    };
    // 3 < 5, cannot beat
    expect(isValidPlay(cards('3s'), lastPlay)).toBeNull();
    // 7 > 5, can beat
    const result = isValidPlay(cards('7s'), lastPlay);
    expect(result).not.toBeNull();
    expect(result!.type).toBe(HandType.SINGLE);
  });

  it('bomb can beat any non-bomb', () => {
    const lastPlay: HandResult = {
      type: HandType.STRAIGHT,
      mainRank: 14,
      cards: cards('10s Jh Qd Kc As'),
      length: 5,
    };
    const result = isValidPlay(cards('3s 3h 3d 3c'), lastPlay);
    expect(result).not.toBeNull();
    expect(result!.type).toBe(HandType.BOMB);
  });

  it('invalid hand returns null', () => {
    const result = isValidPlay(cards('3s 5h'), null);
    expect(result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Card utilities tests
// ---------------------------------------------------------------------------

describe('card utilities', () => {
  it('createDeck creates 54 cards with unique ids', () => {
    const deck = createDeck();
    expect(deck.length).toBe(54);
    const ids = new Set(deck.map((c) => c.id));
    expect(ids.size).toBe(54);
  });

  it('createDeck has correct composition', () => {
    const deck = createDeck();
    const jokers = deck.filter((c) => c.suit === 'joker');
    expect(jokers.length).toBe(2);
    const spades = deck.filter((c) => c.suit === 'spade');
    expect(spades.length).toBe(13);
  });

  it('sortCards sorts descending by rank', () => {
    const input = cards('3s 7h As 2d Bj Rj');
    const sorted = sortCards(input);
    const ranks = sorted.map((c) => getRankValue(c.rank));
    for (let i = 1; i < ranks.length; i++) {
      expect(ranks[i]).toBeLessThanOrEqual(ranks[i - 1]);
    }
  });

  it('getRankValue returns correct ordering', () => {
    expect(getRankValue('3')).toBe(3);
    expect(getRankValue('A')).toBe(14);
    expect(getRankValue('2')).toBe(15);
    expect(getRankValue('Black')).toBe(16);
    expect(getRankValue('Red')).toBe(17);
    expect(getRankValue('Red')).toBeGreaterThan(getRankValue('2'));
    expect(getRankValue('2')).toBeGreaterThan(getRankValue('A'));
  });
});

// ---------------------------------------------------------------------------
// Deck operations tests
// ---------------------------------------------------------------------------

describe('deck operations', () => {
  it('shuffleDeck returns all 54 cards', () => {
    const deck = createDeck();
    const shuffled = shuffleDeck([...deck]);
    expect(shuffled.length).toBe(54);
    const ids = new Set(shuffled.map((c) => c.id));
    expect(ids.size).toBe(54);
  });

  it('dealCards gives 17 cards to each player and 3 landlord cards', () => {
    const deck = createDeck();
    shuffleDeck(deck);
    const { hands, landlordCards } = dealCards(deck);
    expect(hands[0].length).toBe(17);
    expect(hands[1].length).toBe(17);
    expect(hands[2].length).toBe(17);
    expect(landlordCards.length).toBe(3);
    // Total = 54
    const allIds = new Set([
      ...hands[0].map((c) => c.id),
      ...hands[1].map((c) => c.id),
      ...hands[2].map((c) => c.id),
      ...landlordCards.map((c) => c.id),
    ]);
    expect(allIds.size).toBe(54);
  });
});

// ---------------------------------------------------------------------------
// AI tests
// ---------------------------------------------------------------------------

describe('aiPlay', () => {
  it('should play a single card on free play', () => {
    const hand = cards('3s 5h 7d 9c Js');
    const result = aiPlay(hand, null);
    expect(result.length).toBe(1);
    // Should be the weakest card
    expect(getRankValue(result[0].rank)).toBe(3);
  });

  it('should beat a single with a higher single', () => {
    const hand = cards('3s 5h 7d 9c Js');
    const lastPlay: HandResult = {
      type: HandType.SINGLE,
      mainRank: 4,
      cards: cards('4s'),
    };
    const result = aiPlay(hand, lastPlay);
    expect(result.length).toBe(1);
    expect(getRankValue(result[0].rank)).toBeGreaterThan(4);
  });

  it('should pass when unable to beat', () => {
    const hand = cards('3s 4h 5d');
    const lastPlay: HandResult = {
      type: HandType.SINGLE,
      mainRank: 17,
      cards: [{ suit: 'joker', rank: 'Red', id: 53 }],
    };
    const result = aiPlay(hand, lastPlay);
    expect(result.length).toBe(0);
  });

  it('should beat a pair with a higher pair', () => {
    const hand = cards('3s 3h 7d 7c Js Jh');
    const lastPlay: HandResult = {
      type: HandType.PAIR,
      mainRank: 5,
      cards: cards('5s 5h'),
    };
    const result = aiPlay(hand, lastPlay);
    expect(result.length).toBe(2);
    // The AI should find the smallest pair that beats 5
    const playRank = getRankValue(result[0].rank);
    expect(playRank).toBeGreaterThan(5);
  });

  it('should use bomb as last resort against non-bomb', () => {
    const hand = cards('3s 3h 3d 3c');
    const lastPlay: HandResult = {
      type: HandType.SINGLE,
      mainRank: 15, // a 2
      cards: cards('2s'),
    };
    const result = aiPlay(hand, lastPlay);
    // Only has a bomb, should play it
    expect(result.length).toBe(4);
    const identified = identifyHand(result);
    expect(identified!.type).toBe(HandType.BOMB);
  });

  it('should play king bomb if available', () => {
    const hand: Card[] = [
      { suit: 'joker', rank: 'Black', id: 52 },
      { suit: 'joker', rank: 'Red', id: 53 },
    ];
    const lastPlay: HandResult = {
      type: HandType.BOMB,
      mainRank: 15,
      cards: cards('2s 2h 2d 2c'),
    };
    const result = aiPlay(hand, lastPlay);
    expect(result.length).toBe(2);
    const identified = identifyHand(result);
    expect(identified!.type).toBe(HandType.KING_BOMB);
  });

  it('should return empty on empty hand', () => {
    expect(aiPlay([], null).length).toBe(0);
  });

  it('AI always produces valid plays', () => {
    // Run a random simulation to check AI never produces invalid plays
    const deck = createDeck();
    shuffleDeck(deck);
    const { hands } = dealCards(deck);
    for (const hand of hands) {
      const sorted = sortCards(hand);
      const play = aiPlay(sorted, null);
      if (play.length > 0) {
        const identified = identifyHand(play);
        expect(identified).not.toBeNull();
        expect(identified!.type).not.toBe(HandType.PASS);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Edge case tests
// ---------------------------------------------------------------------------

describe('edge cases', () => {
  it('consecutive pairs ending at A are valid', () => {
    const result = identifyHand(cards('Qs Qh Ks Kh As Ah'));
    expect(result!.type).toBe(HandType.CONSECUTIVE_PAIRS);
    expect(result!.mainRank).toBe(14);
  });

  it('straight 3-7 is the smallest possible straight', () => {
    const result = identifyHand(cards('3s 4h 5d 6c 7s'));
    expect(result!.type).toBe(HandType.STRAIGHT);
    expect(result!.mainRank).toBe(7);
  });

  it('straight 10-A is the largest possible straight', () => {
    const result = identifyHand(cards('10s Jh Qd Kc As'));
    expect(result!.type).toBe(HandType.STRAIGHT);
    expect(result!.mainRank).toBe(14);
  });

  it('airplane QQQ-KKK is valid', () => {
    const result = identifyHand(cards('Qs Qh Qd Ks Kh Kd'));
    expect(result!.type).toBe(HandType.AIRPLANE);
    expect(result!.mainRank).toBe(13);
  });

  it('airplane KKK-AAA is valid (ends at A)', () => {
    const result = identifyHand(cards('Ks Kh Kd As Ah Ad'));
    expect(result!.type).toBe(HandType.AIRPLANE);
    expect(result!.mainRank).toBe(14);
  });

  it('airplane AAA-222 is invalid (2 not chainable)', () => {
    const result = identifyHand(cards('As Ah Ad 2s 2h 2d'));
    expect(result).toBeNull();
  });

  it('four cards that are not a bomb (different ranks)', () => {
    const result = identifyHand(cards('3s 4h 5d 6c'));
    // 4 different singles - not a valid hand (not enough for straight)
    expect(result).toBeNull();
  });

  it('quad + 2 with jokers as kickers', () => {
    const result = identifyHand([
      ...cards('8s 8h 8d 8c'),
      { suit: 'joker', rank: 'Black', id: 52 },
      { suit: 'joker', rank: 'Red', id: 53 },
    ]);
    expect(result!.type).toBe(HandType.QUAD_TWO);
    expect(result!.mainRank).toBe(8);
  });

  it('triple+one with joker as kicker', () => {
    const result = identifyHand([
      ...cards('5s 5h 5d'),
      { suit: 'joker', rank: 'Red', id: 53 },
    ]);
    expect(result!.type).toBe(HandType.TRIPLE_ONE);
    expect(result!.mainRank).toBe(5);
  });
});

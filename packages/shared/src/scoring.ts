import type { GameState } from './types';

export interface ScoreResult {
  scores: number[];
  baseScore: number;
  multiplier: number;
  isSpring: boolean;
}

export function calculateScores(
  state: GameState,
  landlordWon: boolean,
  bidValue: number,
): ScoreResult {
  const base = Math.max(1, bidValue);
  let mult = state.multiplier;
  if (state.isSpring) mult *= 2;

  const finalScore = base * mult;
  const scores = [0, 0, 0];

  for (let i = 0; i < 3; i++) {
    if (i === state.landlordIndex) {
      scores[i] = landlordWon ? finalScore * 2 : -finalScore * 2;
    } else {
      scores[i] = landlordWon ? -finalScore : finalScore;
    }
  }

  return { scores, baseScore: base, multiplier: mult, isSpring: state.isSpring };
}

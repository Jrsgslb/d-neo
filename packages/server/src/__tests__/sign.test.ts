import { describe, it, expect } from 'vitest';
import { calcSignCoins } from '../sign';

const config = {
  signBaseCoins: 10,
  signStreakTiers: [
    { days: 3, coins: 12 },
    { days: 7, coins: 15 },
    { days: 30, coins: 20 },
  ],
};

describe('calcSignCoins', () => {
  it('未命中梯度使用基础积分', () => {
    expect(calcSignCoins(1, config)).toBe(10);
    expect(calcSignCoins(2, config)).toBe(10);
  });

  it('命中最高梯度生效', () => {
    expect(calcSignCoins(3, config)).toBe(12);
    expect(calcSignCoins(6, config)).toBe(12);
    expect(calcSignCoins(7, config)).toBe(15);
    expect(calcSignCoins(29, config)).toBe(15);
    expect(calcSignCoins(30, config)).toBe(20);
    expect(calcSignCoins(365, config)).toBe(20);
  });

  it('空梯度时恒为基础积分', () => {
    expect(calcSignCoins(100, { signBaseCoins: 8, signStreakTiers: [] })).toBe(8);
  });
});

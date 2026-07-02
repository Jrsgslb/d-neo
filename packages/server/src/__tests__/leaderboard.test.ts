import { describe, it, expect, beforeAll } from 'vitest';
import { currentPeriodKey, ensurePeriodBaseline, queryLeaderboard, queryMyRank } from '../leaderboard';
import { getDb } from '../db';

function seedUser(id: number, opts: { coins?: number; exp?: number; played?: number; won?: number } = {}): void {
  getDb().prepare(`
    INSERT INTO users (id, username, coins, exp, games_played, games_won)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, `u${id}`, opts.coins ?? 0, opts.exp ?? 0, opts.played ?? 0, opts.won ?? 0);
}

beforeAll(() => {
  seedUser(1, { coins: 300, played: 10, won: 9 });
  seedUser(2, { coins: 500, played: 10, won: 5 });
  seedUser(3, { coins: 100, played: 2, won: 2 });   // 对局数不足胜率榜门槛
  seedUser(4, { coins: 0, played: 0, won: 0 });      // 零数据不上积分榜
});

describe('currentPeriodKey', () => {
  it('daily / monthly / weekly 格式', () => {
    const d = new Date('2026-07-02T12:00:00Z');
    expect(currentPeriodKey('daily', d)).toBe('2026-07-02');
    expect(currentPeriodKey('monthly', d)).toBe('2026-07');
    expect(currentPeriodKey('weekly', d)).toMatch(/^\d{4}-W\d{2}$/);
  });

  it('ISO 周跨年边界', () => {
    // 2024-12-30（周一）属于 2025 年第 1 周
    expect(currentPeriodKey('weekly', new Date('2024-12-30T00:00:00Z'))).toBe('2025-W01');
  });
});

describe('总榜', () => {
  it('积分榜按值降序并编名次，零值不上榜', () => {
    const list = queryLeaderboard('coins', 'total', 'x', 50, 5);
    expect(list.map((e) => e.userId)).toEqual([2, 1, 3]);
    expect(list[0].rank).toBe(1);
    expect(list[0].value).toBe(500);
    expect(list.find((e) => e.userId === 4)).toBeUndefined();
  });

  it('胜率榜过滤对局数不足的用户', () => {
    const list = queryLeaderboard('winrate', 'total', 'x', 50, 5);
    expect(list.map((e) => e.userId)).toEqual([1, 2]); // 0.9 > 0.5，user3 只有 2 局被过滤
    expect(list[0].value).toBeCloseTo(0.9);
  });

  it('我的排名', () => {
    expect(queryMyRank(1, 'coins', 'total', 'x', 5)).toEqual({ rank: 2, value: 300 });
    expect(queryMyRank(4, 'coins', 'total', 'x', 5)).toBeNull(); // 零积分不上榜
  });
});

describe('周期榜', () => {
  const P = '2026-W27';

  it('基线快照后，周期值为增量', () => {
    ensurePeriodBaseline(P);
    // 基线落下后 user3 又赚了 50 分
    getDb().prepare('UPDATE users SET coins = coins + 50 WHERE id = 3').run();

    const list = queryLeaderboard('coins', 'period', P, 50, 5);
    expect(list).toHaveLength(1);
    expect(list[0].userId).toBe(3);
    expect(list[0].value).toBe(50);
  });

  it('ensurePeriodBaseline 幂等，不覆盖已有基线', () => {
    ensurePeriodBaseline(P);
    const list = queryLeaderboard('coins', 'period', P, 50, 5);
    expect(list[0].value).toBe(50); // 若基线被覆盖，这里会变成 0
  });

  it('基线后注册的新用户按 0 基线计', () => {
    seedUser(5, { coins: 30 });
    const list = queryLeaderboard('coins', 'period', P, 50, 5);
    expect(list.map((e) => e.userId)).toEqual([3, 5]);
    expect(list[1].value).toBe(30);
  });

  it('新周期使用新基线', () => {
    const P2 = '2026-W28';
    ensurePeriodBaseline(P2);
    const list = queryLeaderboard('coins', 'period', P2, 50, 5);
    expect(list).toHaveLength(0); // 新周期刚开始，无增量
    // 旧周期基线仍在（归档）
    const old = getDb().prepare('SELECT COUNT(*) AS c FROM leaderboard_baseline WHERE period_key = ?').get(P) as { c: number };
    expect(old.c).toBeGreaterThan(0);
  });
});

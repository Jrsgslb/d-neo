import { describe, it, expect, beforeAll } from 'vitest';
import { createInviteCodes, redeemInvite, RedeemError } from '../invite';
import { getDb, getUserById } from '../db';

function seedUser(id: number): void {
  getDb().prepare('INSERT INTO users (id, username) VALUES (?, ?)').run(id, `u${id}`);
}

const ADMIN = 999;

beforeAll(() => {
  seedUser(ADMIN);
  seedUser(1);
  seedUser(2);
  seedUser(3);
});

describe('createInviteCodes', () => {
  it('批量生成唯一码并落库', () => {
    const codes = createInviteCodes({
      count: 5, maxUses: 2, rewardCoins: 50, rewardExp: 10,
      expiresAt: null, note: 'test', createdBy: ADMIN,
    });
    expect(codes).toHaveLength(5);
    expect(new Set(codes).size).toBe(5);
    const row = getDb().prepare('SELECT * FROM invite_codes WHERE code = ?').get(codes[0]) as { max_uses: number; reward_coins: number };
    expect(row.max_uses).toBe(2);
    expect(row.reward_coins).toBe(50);
  });
});

describe('redeemInvite', () => {
  function makeCode(opts: Partial<{ maxUses: number; rewardCoins: number; rewardExp: number; expiresAt: string | null }> = {}): string {
    return createInviteCodes({
      count: 1,
      maxUses: opts.maxUses ?? 1,
      rewardCoins: opts.rewardCoins ?? 100,
      rewardExp: opts.rewardExp ?? 0,
      expiresAt: opts.expiresAt ?? null,
      note: '',
      createdBy: ADMIN,
    })[0];
  }

  it('兑换成功发放积分与经验', () => {
    const code = makeCode({ rewardCoins: 100, rewardExp: 120 });
    const before = getUserById(1)!;
    const reward = redeemInvite(code, 1);
    expect(reward).toEqual({ coinsEarned: 100, expEarned: 120 });
    const after = getUserById(1)!;
    expect(after.coins).toBe(before.coins + 100);
    expect(after.exp).toBe(before.exp + 120);
    expect(after.level).toBe(2); // 120 exp 达到 level 2 阈值(100)
  });

  it('同一用户不能重复兑换同一码', () => {
    const code = makeCode({ maxUses: 5 });
    redeemInvite(code, 1);
    expect(() => redeemInvite(code, 1)).toThrow(RedeemError);
    expect(() => redeemInvite(code, 1)).toThrow('你已使用过该邀请码');
  });

  it('用量耗尽后拒绝，且失败不产生任何发放', () => {
    const code = makeCode({ maxUses: 1, rewardCoins: 100 });
    redeemInvite(code, 1);
    const before = getUserById(2)!;
    expect(() => redeemInvite(code, 2)).toThrow('邀请码已被用完');
    expect(getUserById(2)!.coins).toBe(before.coins);
    const row = getDb().prepare('SELECT used_count FROM invite_codes WHERE code = ?').get(code) as { used_count: number };
    expect(row.used_count).toBe(1);
  });

  it('作废码拒绝兑换', () => {
    const code = makeCode();
    getDb().prepare("UPDATE invite_codes SET status = 'disabled' WHERE code = ?").run(code);
    expect(() => redeemInvite(code, 3)).toThrow('邀请码已作废');
  });

  it('过期码拒绝兑换', () => {
    const code = makeCode({ expiresAt: '2020-01-01 00:00:00' });
    expect(() => redeemInvite(code, 3)).toThrow('邀请码已过期');
  });

  it('不存在的码', () => {
    expect(() => redeemInvite('NOTEXIST', 3)).toThrow('邀请码不存在');
  });

  it('兑换码大小写与空白不敏感', () => {
    const code = makeCode({ maxUses: 3 });
    const reward = redeemInvite(`  ${code.toLowerCase()} `, 3);
    expect(reward.coinsEarned).toBe(100);
  });
});

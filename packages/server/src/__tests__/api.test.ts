import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { createApp } from '../app';
import { signToken } from '../auth';
import { getDb } from '../db';
import { setConfig } from '../config';

let server: Server;
let base: string;

function seedUser(id: number, trustLevel: number, isAdmin = 0): string {
  getDb().prepare('INSERT INTO users (id, username, trust_level, is_admin) VALUES (?, ?, ?, ?)')
    .run(id, `u${id}`, trustLevel, isAdmin);
  return signToken(id);
}

let tokenPlain: string;   // trust_level 0
let tokenTrusted: string; // trust_level 3（未配置白名单时视为管理员）
let tokenExplicit: string; // is_admin = 1

beforeAll(async () => {
  delete process.env.ADMIN_USER_IDS;
  tokenPlain = seedUser(1, 0);
  tokenTrusted = seedUser(2, 3);
  tokenExplicit = seedUser(3, 0, 1);

  const app = createApp();
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

function get(path: string, token?: string) {
  return fetch(`${base}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

describe('管理接口鉴权', () => {
  it('无 token → 401', async () => {
    expect((await get('/api/admin/config')).status).toBe(401);
  });

  it('伪造 token → 401', async () => {
    expect((await get('/api/admin/config', 'not-a-jwt')).status).toBe(401);
  });

  it('普通用户 → 403', async () => {
    expect((await get('/api/admin/config', tokenPlain)).status).toBe(403);
  });

  it('trust_level>=3（无白名单时）→ 200', async () => {
    const res = await get('/api/admin/config', tokenTrusted);
    expect(res.status).toBe(200);
    const body = await res.json() as { success: boolean; data: { maxRooms: number } };
    expect(body.success).toBe(true);
    expect(typeof body.data.maxRooms).toBe('number');
  });

  it('is_admin=1 → 200', async () => {
    expect((await get('/api/admin/config', tokenExplicit)).status).toBe(200);
  });
});

describe('配置更新', () => {
  it('非法值 → 400 且不生效', async () => {
    const res = await fetch(`${base}/api/admin/config`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenTrusted}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxRooms: -1 }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as { success: boolean; errors: string[] };
    expect(body.errors.length).toBeGreaterThan(0);
  });

  it('合法更新 → 200 且公共接口可见白名单变化', async () => {
    const res = await fetch(`${base}/api/admin/config`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenTrusted}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicMatching: false, maxRooms: 7 }),
    });
    expect(res.status).toBe(200);

    const pub = await (await get('/api/config/public')).json() as { data: Record<string, unknown> };
    expect(pub.data.publicMatching).toBe(false);
    expect(pub.data).not.toHaveProperty('maxRooms'); // 非白名单字段不外泄
  });
});

describe('签到走配置中心', () => {
  it('按配置发放积分与经验', async () => {
    setConfig({ signBaseCoins: 33, signExpReward: 7, signStreakTiers: [] }, 2);
    const res = await fetch(`${base}/api/sign`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenPlain}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json() as { coinsEarned: number; profile: { coins: number; exp: number } };
    expect(body.coinsEarned).toBe(33);
    expect(body.profile.coins).toBe(33);
    expect(body.profile.exp).toBe(7);
  });

  it('同日重复签到 → 400', async () => {
    const res = await fetch(`${base}/api/sign`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenPlain}` },
    });
    expect(res.status).toBe(400);
  });
});

describe('排行榜接口', () => {
  it('关闭排行榜 → 403，开启 → 200', async () => {
    setConfig({ leaderboardEnabled: false }, 2);
    expect((await get('/api/leaderboard?dimension=coins')).status).toBe(403);

    setConfig({ leaderboardEnabled: true }, 2);
    const res = await get('/api/leaderboard?dimension=coins&scope=total', tokenPlain);
    expect(res.status).toBe(200);
    const body = await res.json() as { data: { list: { userId: number }[]; me: unknown } };
    // 上一组测试里 user1 签到得了 33 分
    expect(body.data.list.some((e) => e.userId === 1)).toBe(true);
    expect(body.data.me).not.toBeNull();
  });

  it('非法维度 → 400', async () => {
    expect((await get('/api/leaderboard?dimension=hax')).status).toBe(400);
  });
});

describe('邀请码接口', () => {
  it('管理端生成 → 用户端兑换 → 重复兑换拒绝', async () => {
    const createRes = await fetch(`${base}/api/admin/invites`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenExplicit}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: 1, maxUses: 2, rewardCoins: 66, rewardExp: 0 }),
    });
    expect(createRes.status).toBe(200);
    const { data } = await createRes.json() as { data: { codes: string[] } };
    const code = data.codes[0];

    const redeem = () => fetch(`${base}/api/invite/redeem`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenPlain}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });

    const first = await redeem();
    expect(first.status).toBe(200);
    const firstBody = await first.json() as { data: { coinsEarned: number } };
    expect(firstBody.data.coinsEarned).toBe(66);

    const second = await redeem();
    expect(second.status).toBe(400);

    // 普通用户不能访问管理端邀请接口
    const forbidden = await get('/api/admin/invites', tokenPlain);
    expect(forbidden.status).toBe(403);
  });
});

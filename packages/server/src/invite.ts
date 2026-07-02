// ---------------------------------------------------------------------------
// Invite: 邀请码（管理端生成/列表/作废 + 用户端兑换）
// ---------------------------------------------------------------------------

import { Router } from 'express';
import type { Request } from 'express';
import { customAlphabet } from 'nanoid';
import { getDb, getUserById, addExp } from './db';
import type { UserRow } from './db';
import { requireAuth, userToProfile } from './auth';
import { getConfig } from './config';

// 去掉易混淆字符（0/O、1/I/L），与房间码风格一致
const generateInviteCode = customAlphabet('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8);

const MAX_BATCH = 100;

export interface InviteCodeRow {
  code: string;
  created_by: number;
  max_uses: number;
  used_count: number;
  reward_coins: number;
  reward_exp: number;
  expires_at: string | null;
  status: string;
  note: string;
  created_at: string;
}

/** 与 SQLite datetime('now') 相同格式的 UTC 时间串 */
function nowStr(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export class RedeemError extends Error {}

/**
 * 兑换邀请码：全部检查与发奖在同一事务内完成。
 * better-sqlite3 为同步执行，进程内天然串行；(code, user_id) 唯一约束兜底防重复。
 */
export function redeemInvite(rawCode: string, userId: number): { coinsEarned: number; expEarned: number } {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,16}$/.test(code)) throw new RedeemError('邀请码格式不正确');

  const d = getDb();
  const run = d.transaction((): { coinsEarned: number; expEarned: number } => {
    const invite = d.prepare('SELECT * FROM invite_codes WHERE code = ?').get(code) as InviteCodeRow | undefined;
    if (!invite) throw new RedeemError('邀请码不存在');
    if (invite.status !== 'active') throw new RedeemError('邀请码已作废');
    if (invite.expires_at && invite.expires_at <= nowStr()) throw new RedeemError('邀请码已过期');
    if (invite.used_count >= invite.max_uses) throw new RedeemError('邀请码已被用完');

    const dup = d.prepare('SELECT 1 FROM invite_redemptions WHERE code = ? AND user_id = ?').get(code, userId);
    if (dup) throw new RedeemError('你已使用过该邀请码');

    d.prepare('INSERT INTO invite_redemptions (code, user_id) VALUES (?, ?)').run(code, userId);
    d.prepare('UPDATE invite_codes SET used_count = used_count + 1 WHERE code = ?').run(code);
    if (invite.reward_coins > 0) {
      d.prepare("UPDATE users SET coins = coins + ?, updated_at = datetime('now') WHERE id = ?")
        .run(invite.reward_coins, userId);
    }
    if (invite.reward_exp > 0) {
      addExp(userId, invite.reward_exp);
    }
    return { coinsEarned: invite.reward_coins, expEarned: invite.reward_exp };
  });
  return run();
}

/** 批量生成邀请码（供管理端调用） */
export function createInviteCodes(opts: {
  count: number;
  maxUses: number;
  rewardCoins: number;
  rewardExp: number;
  expiresAt: string | null;
  note: string;
  createdBy: number;
}): string[] {
  const d = getDb();
  const insert = d.prepare(`
    INSERT INTO invite_codes (code, created_by, max_uses, reward_coins, reward_exp, expires_at, note)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const codes: string[] = [];
  const run = d.transaction(() => {
    for (let i = 0; i < opts.count; i++) {
      let code = generateInviteCode();
      // 主键冲突概率极低，冲突则重新生成
      while (d.prepare('SELECT 1 FROM invite_codes WHERE code = ?').get(code)) {
        code = generateInviteCode();
      }
      insert.run(code, opts.createdBy, opts.maxUses, opts.rewardCoins, opts.rewardExp, opts.expiresAt, opts.note);
      codes.push(code);
    }
  });
  run();
  return codes;
}

function intInRange(value: unknown, min: number, max: number): number | null {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max
    ? (value as number)
    : null;
}

// ---------------------------------------------------------------------------
// 管理端路由（挂载于 /api/admin/invites，由父路由统一 requireAdmin）
// ---------------------------------------------------------------------------

export function createInviteAdminRouter(): Router {
  const router = Router();

  /** POST / — 批量生成 */
  router.post('/', (req, res) => {
    const config = getConfig();
    const body = req.body as Record<string, unknown>;

    const count = intInRange(body.count ?? 1, 1, MAX_BATCH);
    const maxUses = intInRange(body.maxUses ?? config.inviteDefaultMaxUses, 1, 1000000);
    const rewardCoins = intInRange(body.rewardCoins ?? config.inviteDefaultRewardCoins, 0, 1000000);
    const rewardExp = intInRange(body.rewardExp ?? config.inviteDefaultRewardExp, 0, 1000000);
    if (count === null || maxUses === null || rewardCoins === null || rewardExp === null) {
      res.status(400).json({ success: false, error: `count(1-${MAX_BATCH})/maxUses/rewardCoins/rewardExp 必须是范围内整数` });
      return;
    }

    let expiresAt: string | null = null;
    if (body.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== '') {
      const t = new Date(String(body.expiresAt));
      if (Number.isNaN(t.getTime())) {
        res.status(400).json({ success: false, error: 'expiresAt 不是合法日期' });
        return;
      }
      expiresAt = t.toISOString().replace('T', ' ').slice(0, 19);
    }

    const note = typeof body.note === 'string' ? body.note.slice(0, 100) : '';
    const createdBy = (req as Request & { user: UserRow }).user.id;

    const codes = createInviteCodes({ count, maxUses, rewardCoins, rewardExp, expiresAt, note, createdBy });
    res.json({ success: true, data: { codes } });
  });

  /** GET /?status=active|disabled — 最新 200 条 */
  router.get('/', (req, res) => {
    const status = req.query.status as string | undefined;
    const where = status === 'active' || status === 'disabled' ? 'WHERE status = ?' : '';
    const params = where ? [status] : [];
    const rows = getDb().prepare(`
      SELECT code, max_uses AS maxUses, used_count AS usedCount,
             reward_coins AS rewardCoins, reward_exp AS rewardExp,
             expires_at AS expiresAt, status, note, created_at AS createdAt
      FROM invite_codes ${where}
      ORDER BY created_at DESC, code
      LIMIT 200
    `).all(...params);
    res.json({ success: true, data: { list: rows } });
  });

  /** DELETE /:code — 作废（保留记录与用量） */
  router.delete('/:code', (req, res) => {
    const code = String(req.params.code).trim().toUpperCase();
    const result = getDb().prepare("UPDATE invite_codes SET status = 'disabled' WHERE code = ?").run(code);
    if (result.changes === 0) {
      res.status(404).json({ success: false, error: '邀请码不存在' });
      return;
    }
    res.json({ success: true });
  });

  return router;
}

// ---------------------------------------------------------------------------
// 用户端路由（挂载于 /api/invite）
// ---------------------------------------------------------------------------

export function createInviteRouter(): Router {
  const router = Router();
  router.use(requireAuth(0));

  /** POST /redeem — 兑换 */
  router.post('/redeem', (req, res) => {
    const { code } = req.body as { code?: unknown };
    if (typeof code !== 'string' || !code.trim()) {
      res.status(400).json({ success: false, error: '请输入邀请码' });
      return;
    }
    const userId = (req as Request & { user: UserRow }).user.id;
    try {
      const reward = redeemInvite(code, userId);
      const updated = getUserById(userId)!;
      res.json({
        success: true,
        data: { ...reward, profile: userToProfile(updated) },
      });
    } catch (err) {
      if (err instanceof RedeemError) {
        res.status(400).json({ success: false, error: err.message });
        return;
      }
      console.error('[invite] redeem error:', err);
      res.status(500).json({ success: false, error: '兑换失败，请稍后再试' });
    }
  });

  return router;
}

// ---------------------------------------------------------------------------
// Leaderboard: 排行榜（总榜 + 按配置周期的周期榜）
//
// 周期榜实现：每个周期首次被访问时，把全体用户当前数值快照为该周期的基线
// （懒初始化 + 幂等），周期内的排名值 = 当前值 - 基线值。不清零任何用户数据，
// 历史周期的基线天然构成归档。
// ---------------------------------------------------------------------------

import { Router } from 'express';
import type { LeaderboardCycle } from '@ddz/shared';
import { getDb } from './db';
import { getConfig } from './config';
import { verifyToken } from './auth';

export type LeaderboardDimension = 'coins' | 'wins' | 'winrate' | 'exp';
export type LeaderboardScope = 'total' | 'period';

const DIMENSIONS: LeaderboardDimension[] = ['coins', 'wins', 'winrate', 'exp'];

// ---------------------------------------------------------------------------
// 周期 key（与签到一致，按 UTC 日期）
// ---------------------------------------------------------------------------

export function currentPeriodKey(cycle: LeaderboardCycle, now = new Date()): string {
  const iso = now.toISOString();
  if (cycle === 'daily') return iso.slice(0, 10);
  if (cycle === 'monthly') return iso.slice(0, 7);
  // ISO 周
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** 当前周期基线不存在时创建（幂等；better-sqlite3 同步执行，无进程内并发竞争） */
export function ensurePeriodBaseline(periodKey: string): void {
  const d = getDb();
  const exists = d.prepare('SELECT 1 FROM leaderboard_baseline WHERE period_key = ? LIMIT 1').get(periodKey);
  if (exists) return;
  d.prepare(`
    INSERT OR IGNORE INTO leaderboard_baseline (period_key, user_id, coins, exp, games_played, games_won)
    SELECT ?, id, coins, exp, games_played, games_won FROM users
  `).run(periodKey);
}

// ---------------------------------------------------------------------------
// 查询
// ---------------------------------------------------------------------------

const VALUE_EXPR: Record<LeaderboardScope, Record<LeaderboardDimension, string>> = {
  total: {
    coins: 'u.coins',
    wins: 'u.games_won',
    exp: 'u.exp',
    winrate: 'CAST(u.games_won AS REAL) / u.games_played',
  },
  period: {
    coins: 'u.coins - COALESCE(b.coins, 0)',
    wins: 'u.games_won - COALESCE(b.games_won, 0)',
    exp: 'u.exp - COALESCE(b.exp, 0)',
    winrate: 'CAST(u.games_won - COALESCE(b.games_won, 0) AS REAL) / (u.games_played - COALESCE(b.games_played, 0))',
  },
};

const GAMES_EXPR: Record<LeaderboardScope, string> = {
  total: 'u.games_played',
  period: 'u.games_played - COALESCE(b.games_played, 0)',
};

interface BoardEntry {
  rank: number;
  userId: number;
  name: string;
  avatarUrl: string;
  level: number;
  value: number;
}

function buildQueryParts(dimension: LeaderboardDimension, scope: LeaderboardScope, minGames: number) {
  const valueExpr = VALUE_EXPR[scope][dimension];
  const gamesExpr = GAMES_EXPR[scope];
  const joinClause = scope === 'period'
    ? 'LEFT JOIN leaderboard_baseline b ON b.user_id = u.id AND b.period_key = @periodKey'
    : '';
  // 胜率榜要求最少对局数（且防止除零）；其余维度只收录正值
  const whereClause = dimension === 'winrate'
    ? `(${gamesExpr}) >= ${Math.max(minGames, 1)}`
    : `(${valueExpr}) > 0`;
  return { valueExpr, gamesExpr, joinClause, whereClause };
}

export function queryLeaderboard(
  dimension: LeaderboardDimension,
  scope: LeaderboardScope,
  periodKey: string,
  topN: number,
  minGames: number,
): BoardEntry[] {
  const { valueExpr, joinClause, whereClause } = buildQueryParts(dimension, scope, minGames);
  const rows = getDb().prepare(`
    SELECT u.id AS userId,
           CASE WHEN u.name != '' THEN u.name ELSE u.username END AS name,
           u.avatar_url AS avatarUrl,
           u.level,
           (${valueExpr}) AS value
    FROM users u
    ${joinClause}
    WHERE ${whereClause}
    ORDER BY value DESC, u.games_won DESC, u.id ASC
    LIMIT @topN
  `).all({ periodKey, topN }) as Omit<BoardEntry, 'rank'>[];

  return rows.map((row, i) => ({ ...row, rank: i + 1 }));
}

/** 计算指定用户在榜上的名次与数值；不满足上榜条件返回 null */
export function queryMyRank(
  userId: number,
  dimension: LeaderboardDimension,
  scope: LeaderboardScope,
  periodKey: string,
  minGames: number,
): { rank: number; value: number } | null {
  const { valueExpr, joinClause, whereClause } = buildQueryParts(dimension, scope, minGames);
  const d = getDb();

  const mine = d.prepare(`
    SELECT (${valueExpr}) AS value
    FROM users u
    ${joinClause}
    WHERE u.id = @userId AND ${whereClause}
  `).get({ userId, periodKey }) as { value: number } | undefined;
  if (!mine) return null;

  const ahead = d.prepare(`
    SELECT COUNT(*) AS c
    FROM users u
    ${joinClause}
    WHERE ${whereClause} AND (${valueExpr}) > @myValue
  `).get({ periodKey, myValue: mine.value }) as { c: number };

  return { rank: ahead.c + 1, value: mine.value };
}

// ---------------------------------------------------------------------------
// 路由（挂载于 /api/leaderboard，免鉴权；带 token 时额外返回“我的排名”）
// ---------------------------------------------------------------------------

export function createLeaderboardRouter(): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const config = getConfig();
    if (!config.leaderboardEnabled) {
      res.status(403).json({ success: false, error: '排行榜未开启' });
      return;
    }

    const dimension = (req.query.dimension as string) || 'coins';
    const scope = (req.query.scope as string) || 'total';
    if (!DIMENSIONS.includes(dimension as LeaderboardDimension) || !['total', 'period'].includes(scope)) {
      res.status(400).json({ success: false, error: '非法的 dimension 或 scope' });
      return;
    }
    const dim = dimension as LeaderboardDimension;
    const scp = scope as LeaderboardScope;

    const periodKey = currentPeriodKey(config.leaderboardCycle);
    if (scp === 'period') ensurePeriodBaseline(periodKey);

    const list = queryLeaderboard(dim, scp, periodKey, config.leaderboardTopN, config.leaderboardMinGames);

    let me: { rank: number; value: number } | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const payload = verifyToken(authHeader.slice(7));
      if (payload) me = queryMyRank(payload.userId, dim, scp, periodKey, config.leaderboardMinGames);
    }

    res.json({
      success: true,
      data: { dimension: dim, scope: scp, cycle: config.leaderboardCycle, periodKey, list, me },
    });
  });

  return router;
}

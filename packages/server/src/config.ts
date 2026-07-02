// ---------------------------------------------------------------------------
// Config: 持久化配置中心（game_config 表 + 进程内缓存 + 校验）
// ---------------------------------------------------------------------------

import { Router } from 'express';
import type { GameConfig, PublicGameConfig, SignStreakTier } from '@ddz/shared';
import { DEFAULT_GAME_CONFIG, PUBLIC_CONFIG_KEYS } from '@ddz/shared';
import { getDb } from './db';

// ---------------------------------------------------------------------------
// 校验
// ---------------------------------------------------------------------------

const NUMERIC_BOUNDS: Partial<Record<keyof GameConfig, [number, number]>> = {
  maxRooms: [1, 10000],
  maxOnlinePlayers: [1, 100000],
  maxRoomsPerUser: [1, 100],
  signBaseCoins: [0, 100000],
  signExpReward: [0, 100000],
  leaderboardTopN: [1, 1000],
  leaderboardMinGames: [0, 10000],
  inviteDefaultMaxUses: [1, 1000000],
  inviteDefaultRewardCoins: [0, 1000000],
  inviteDefaultRewardExp: [0, 1000000],
};

const BOOLEAN_KEYS: (keyof GameConfig)[] = ['publicMatching', 'thirdPartyLogin', 'leaderboardEnabled'];
const CYCLE_VALUES = ['daily', 'weekly', 'monthly'];
const MAX_STREAK_TIERS = 10;

/** 校验单个配置项，合法返回 null，否则返回错误描述 */
export function validateConfigEntry(key: string, value: unknown): string | null {
  if (!(key in DEFAULT_GAME_CONFIG)) return `未知配置项: ${key}`;
  const k = key as keyof GameConfig;

  if (BOOLEAN_KEYS.includes(k)) {
    return typeof value === 'boolean' ? null : `${key} 必须是布尔值`;
  }

  if (k === 'leaderboardCycle') {
    return typeof value === 'string' && CYCLE_VALUES.includes(value)
      ? null
      : `${key} 必须是 ${CYCLE_VALUES.join('/')} 之一`;
  }

  if (k === 'signStreakTiers') {
    if (!Array.isArray(value)) return `${key} 必须是数组`;
    if (value.length > MAX_STREAK_TIERS) return `${key} 最多 ${MAX_STREAK_TIERS} 档`;
    let lastDays = 0;
    for (const tier of value as SignStreakTier[]) {
      if (typeof tier !== 'object' || tier === null) return `${key} 元素必须是 {days, coins}`;
      if (!Number.isInteger(tier.days) || tier.days < 1 || tier.days > 3650) return `${key}.days 必须是 1-3650 的整数`;
      if (!Number.isInteger(tier.coins) || tier.coins < 0 || tier.coins > 100000) return `${key}.coins 必须是 0-100000 的整数`;
      if (tier.days <= lastDays) return `${key} 的 days 必须严格递增`;
      lastDays = tier.days;
    }
    return null;
  }

  const bounds = NUMERIC_BOUNDS[k];
  if (bounds) {
    if (!Number.isInteger(value)) return `${key} 必须是整数`;
    const n = value as number;
    if (n < bounds[0] || n > bounds[1]) return `${key} 必须在 ${bounds[0]}-${bounds[1]} 之间`;
    return null;
  }

  return `未知配置项: ${key}`;
}

// ---------------------------------------------------------------------------
// 读写（写时失效的进程内缓存）
// ---------------------------------------------------------------------------

let cached: GameConfig | null = null;

export function getConfig(): GameConfig {
  if (cached) return cached;

  const rows = getDb().prepare('SELECT key, value FROM game_config').all() as { key: string; value: string }[];
  const config: GameConfig = { ...DEFAULT_GAME_CONFIG };
  for (const row of rows) {
    try {
      const value = JSON.parse(row.value) as unknown;
      // 非法或已废弃的存量值直接忽略，回落到默认值
      if (validateConfigEntry(row.key, value) === null) {
        (config as unknown as Record<string, unknown>)[row.key] = value;
      }
    } catch {
      // 损坏的 JSON 忽略
    }
  }
  cached = config;
  return config;
}

/**
 * 更新配置（部分更新）。任一项校验失败则整体不写入。
 */
export function setConfig(partial: Record<string, unknown>, adminId: number): { config?: GameConfig; errors: string[] } {
  const entries = Object.entries(partial);
  if (entries.length === 0) return { config: getConfig(), errors: [] };

  const errors = entries
    .map(([key, value]) => validateConfigEntry(key, value))
    .filter((e): e is string => e !== null);
  if (errors.length > 0) return { errors };

  const d = getDb();
  const upsert = d.prepare(`
    INSERT INTO game_config (key, value, updated_at, updated_by)
    VALUES (?, ?, datetime('now'), ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by
  `);
  const writeAll = d.transaction(() => {
    for (const [key, value] of entries) {
      upsert.run(key, JSON.stringify(value), adminId);
    }
  });
  writeAll();

  cached = null;
  return { config: getConfig(), errors: [] };
}

/** 仅测试用：清空缓存 */
export function invalidateConfigCache(): void {
  cached = null;
}

export function getPublicConfig(): PublicGameConfig {
  const config = getConfig();
  const pub = {} as Record<string, unknown>;
  for (const key of PUBLIC_CONFIG_KEYS) pub[key] = config[key];
  return pub as unknown as PublicGameConfig;
}

// ---------------------------------------------------------------------------
// 免鉴权公共配置路由（挂载于 /api/config）
// ---------------------------------------------------------------------------

export function createPublicConfigRouter(): Router {
  const router = Router();

  /** GET /api/config/public — 客户端可见的白名单配置 */
  router.get('/public', (_req, res) => {
    res.json({ success: true, data: getPublicConfig() });
  });

  return router;
}

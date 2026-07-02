import { describe, it, expect } from 'vitest';
import { DEFAULT_GAME_CONFIG, PUBLIC_CONFIG_KEYS } from '@ddz/shared';
import { getConfig, setConfig, validateConfigEntry, invalidateConfigCache, getPublicConfig } from '../config';
import { getDb } from '../db';

describe('validateConfigEntry', () => {
  it('接受范围内的整数', () => {
    expect(validateConfigEntry('maxRooms', 100)).toBeNull();
    expect(validateConfigEntry('maxRooms', 1)).toBeNull();
    expect(validateConfigEntry('maxRooms', 10000)).toBeNull();
  });

  it('拒绝越界与非整数', () => {
    expect(validateConfigEntry('maxRooms', 0)).not.toBeNull();
    expect(validateConfigEntry('maxRooms', 10001)).not.toBeNull();
    expect(validateConfigEntry('maxRooms', 3.5)).not.toBeNull();
    expect(validateConfigEntry('maxRooms', '100')).not.toBeNull();
  });

  it('拒绝未知配置项', () => {
    expect(validateConfigEntry('hacked', 1)).not.toBeNull();
  });

  it('布尔项只接受布尔', () => {
    expect(validateConfigEntry('publicMatching', true)).toBeNull();
    expect(validateConfigEntry('publicMatching', 1)).not.toBeNull();
  });

  it('周期枚举', () => {
    expect(validateConfigEntry('leaderboardCycle', 'weekly')).toBeNull();
    expect(validateConfigEntry('leaderboardCycle', 'yearly')).not.toBeNull();
  });

  it('连签梯度必须 days 严格递增', () => {
    expect(validateConfigEntry('signStreakTiers', [{ days: 3, coins: 12 }, { days: 7, coins: 15 }])).toBeNull();
    expect(validateConfigEntry('signStreakTiers', [{ days: 7, coins: 12 }, { days: 3, coins: 15 }])).not.toBeNull();
    expect(validateConfigEntry('signStreakTiers', [{ days: 3, coins: 12 }, { days: 3, coins: 15 }])).not.toBeNull();
    expect(validateConfigEntry('signStreakTiers', [{ days: 0, coins: 12 }])).not.toBeNull();
    expect(validateConfigEntry('signStreakTiers', [{ days: 1, coins: -1 }])).not.toBeNull();
    expect(validateConfigEntry('signStreakTiers', 'x')).not.toBeNull();
  });
});

describe('getConfig / setConfig', () => {
  it('默认返回 DEFAULT_GAME_CONFIG', () => {
    expect(getConfig()).toEqual(DEFAULT_GAME_CONFIG);
  });

  it('setConfig 写入并即时可读、落库持久化', () => {
    const { config, errors } = setConfig({ maxRooms: 42, publicMatching: false }, 1);
    expect(errors).toEqual([]);
    expect(config!.maxRooms).toBe(42);
    expect(getConfig().maxRooms).toBe(42);
    expect(getConfig().publicMatching).toBe(false);

    // 模拟重启：清缓存后重新从 DB 读
    invalidateConfigCache();
    expect(getConfig().maxRooms).toBe(42);

    const row = getDb().prepare("SELECT value, updated_by FROM game_config WHERE key = 'maxRooms'").get() as { value: string; updated_by: number };
    expect(JSON.parse(row.value)).toBe(42);
    expect(row.updated_by).toBe(1);
  });

  it('任一项非法则整体拒绝（原子性）', () => {
    const before = getConfig().maxOnlinePlayers;
    const { errors } = setConfig({ maxOnlinePlayers: 500, maxRooms: -1 }, 1);
    expect(errors.length).toBeGreaterThan(0);
    expect(getConfig().maxOnlinePlayers).toBe(before);
  });

  it('公共配置仅暴露白名单字段', () => {
    const pub = getPublicConfig() as Record<string, unknown>;
    expect(Object.keys(pub).sort()).toEqual([...PUBLIC_CONFIG_KEYS].sort());
    expect(pub).not.toHaveProperty('maxRooms');
    expect(pub).not.toHaveProperty('inviteDefaultRewardCoins');
  });
});

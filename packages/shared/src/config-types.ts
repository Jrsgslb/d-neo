// ---------------------------------------------------------------------------
// Game config: 管理后台可配置的运行时参数（前后端共享类型与默认值）
// ---------------------------------------------------------------------------

/** 连续签到奖励梯度：连签达到 days 天后，基础积分变为 coins */
export interface SignStreakTier {
  days: number;
  coins: number;
}

export type LeaderboardCycle = 'daily' | 'weekly' | 'monthly';

export interface GameConfig {
  // 并发
  maxRooms: number;
  maxOnlinePlayers: number;
  maxRoomsPerUser: number;
  publicMatching: boolean;
  thirdPartyLogin: boolean;

  // 签到
  signBaseCoins: number;
  signStreakTiers: SignStreakTier[];
  signExpReward: number;

  // 排行
  leaderboardEnabled: boolean;
  leaderboardCycle: LeaderboardCycle;
  leaderboardTopN: number;
  leaderboardMinGames: number;

  // 邀请码生成默认值
  inviteDefaultMaxUses: number;
  inviteDefaultRewardCoins: number;
  inviteDefaultRewardExp: number;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  maxRooms: 100,
  maxOnlinePlayers: 300,
  maxRoomsPerUser: 3,
  publicMatching: true,
  thirdPartyLogin: false,

  signBaseCoins: 10,
  signStreakTiers: [
    { days: 3, coins: 12 },
    { days: 7, coins: 15 },
    { days: 30, coins: 20 },
  ],
  signExpReward: 5,

  leaderboardEnabled: true,
  leaderboardCycle: 'weekly',
  leaderboardTopN: 50,
  leaderboardMinGames: 5,

  inviteDefaultMaxUses: 1,
  inviteDefaultRewardCoins: 50,
  inviteDefaultRewardExp: 0,
};

/** 暴露给未鉴权客户端的配置字段白名单 */
export const PUBLIC_CONFIG_KEYS = [
  'publicMatching',
  'thirdPartyLogin',
  'leaderboardEnabled',
  'leaderboardCycle',
  'leaderboardTopN',
  'leaderboardMinGames',
] as const;

export type PublicGameConfig = Pick<GameConfig, (typeof PUBLIC_CONFIG_KEYS)[number]>;

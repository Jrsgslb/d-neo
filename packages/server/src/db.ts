import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'ddz.db');

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    if (DB_PATH !== ':memory:') {
      const dir = path.dirname(DB_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }

    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
    migrateSchema();
  }
  return db;
}

function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY,
      username      TEXT NOT NULL UNIQUE,
      name          TEXT NOT NULL DEFAULT '',
      avatar_url    TEXT NOT NULL DEFAULT '',
      trust_level   INTEGER NOT NULL DEFAULT 0,
      is_admin      INTEGER NOT NULL DEFAULT 0,
      gender        INTEGER NOT NULL DEFAULT 0,
      level         INTEGER NOT NULL DEFAULT 1,
      exp           INTEGER NOT NULL DEFAULT 0,
      coins         INTEGER NOT NULL DEFAULT 0,
      sign_streak   INTEGER NOT NULL DEFAULT 0,
      last_sign_date TEXT,
      games_played  INTEGER NOT NULL DEFAULT 0,
      games_won     INTEGER NOT NULL DEFAULT 0,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sign_log (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL REFERENCES users(id),
      sign_date     TEXT NOT NULL,
      coins_earned  INTEGER NOT NULL DEFAULT 0,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sign_log_user_date ON sign_log(user_id, sign_date);

    CREATE TABLE IF NOT EXISTS game_config (
      key           TEXT PRIMARY KEY,
      value         TEXT NOT NULL,
      updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
      updated_by    INTEGER
    );

    -- 排行榜周期基线：每个周期开始时对全体用户做一次快照，
    -- 周期榜 = 当前值 - 基线值；历史周期的基线即归档
    CREATE TABLE IF NOT EXISTS leaderboard_baseline (
      period_key    TEXT NOT NULL,
      user_id       INTEGER NOT NULL REFERENCES users(id),
      coins         INTEGER NOT NULL,
      exp           INTEGER NOT NULL,
      games_played  INTEGER NOT NULL,
      games_won     INTEGER NOT NULL,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (period_key, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_users_coins ON users(coins DESC);
    CREATE INDEX IF NOT EXISTS idx_users_games_won ON users(games_won DESC);
    CREATE INDEX IF NOT EXISTS idx_users_exp ON users(exp DESC);

    CREATE TABLE IF NOT EXISTS invite_codes (
      code          TEXT PRIMARY KEY,
      created_by    INTEGER NOT NULL REFERENCES users(id),
      max_uses      INTEGER NOT NULL DEFAULT 1,
      used_count    INTEGER NOT NULL DEFAULT 0,
      reward_coins  INTEGER NOT NULL DEFAULT 0,
      reward_exp    INTEGER NOT NULL DEFAULT 0,
      expires_at    TEXT,
      status        TEXT NOT NULL DEFAULT 'active',
      note          TEXT NOT NULL DEFAULT '',
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invite_redemptions (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      code          TEXT NOT NULL REFERENCES invite_codes(code),
      user_id       INTEGER NOT NULL REFERENCES users(id),
      redeemed_at   TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(code, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_invite_redemptions_user ON invite_redemptions(user_id);
  `);
}

// 对已存在的旧库做增量迁移（CREATE TABLE IF NOT EXISTS 不会补新列）
function migrateSchema(): void {
  const cols = db.pragma('table_info(users)') as { name: string }[];
  if (!cols.some((c) => c.name === 'is_admin')) {
    db.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0');
  }
}

export interface UserRow {
  id: number;
  username: string;
  name: string;
  avatar_url: string;
  trust_level: number;
  is_admin: number;
  gender: number;
  level: number;
  exp: number;
  coins: number;
  sign_streak: number;
  last_sign_date: string | null;
  games_played: number;
  games_won: number;
  created_at: string;
  updated_at: string;
}

const LEVEL_THRESHOLDS = [0, 0, 100, 500, 1500, 5000, 15000, 50000, 100000];
const LEVEL_TITLES = ['', '平民百姓', '村长', '县令', '太守', '将军', '丞相', '王', '始皇帝'];

export function calcLevel(exp: number): number {
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 1; i--) {
    if (exp >= LEVEL_THRESHOLDS[i]) return i;
  }
  return 1;
}

export function getLevelTitle(level: number): string {
  return LEVEL_TITLES[level] || '平民百姓';
}

export function getNextLevelExp(level: number): number {
  return LEVEL_THRESHOLDS[Math.min(level + 1, LEVEL_THRESHOLDS.length - 1)] || 999999;
}

export function upsertUser(linuxDoUser: {
  id: number;
  username: string;
  name: string;
  avatar_template: string;
  trust_level: number;
}): UserRow {
  const d = getDb();
  const avatarUrl = linuxDoUser.avatar_template.replace('{size}', '120');

  const existing = d.prepare('SELECT * FROM users WHERE id = ?').get(linuxDoUser.id) as UserRow | undefined;
  if (existing) {
    d.prepare(`
      UPDATE users SET username = ?, name = ?, avatar_url = ?, trust_level = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(linuxDoUser.username, linuxDoUser.name, avatarUrl, linuxDoUser.trust_level, linuxDoUser.id);
    return { ...existing, username: linuxDoUser.username, name: linuxDoUser.name, avatar_url: avatarUrl, trust_level: linuxDoUser.trust_level };
  }

  d.prepare(`
    INSERT INTO users (id, username, name, avatar_url, trust_level)
    VALUES (?, ?, ?, ?, ?)
  `).run(linuxDoUser.id, linuxDoUser.username, linuxDoUser.name, avatarUrl, linuxDoUser.trust_level);

  return d.prepare('SELECT * FROM users WHERE id = ?').get(linuxDoUser.id) as UserRow;
}

export function getUserById(id: number): UserRow | undefined {
  return getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
}

export function updateUserProfile(id: number, updates: { gender?: number; name?: string }): void {
  const sets: string[] = [];
  const vals: (string | number)[] = [];
  if (updates.gender !== undefined) { sets.push('gender = ?'); vals.push(updates.gender); }
  if (updates.name !== undefined) { sets.push('name = ?'); vals.push(updates.name); }
  if (sets.length === 0) return;
  sets.push("updated_at = datetime('now')");
  vals.push(id);
  getDb().prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
}

export function addExp(userId: number, amount: number): void {
  const d = getDb();
  d.prepare('UPDATE users SET exp = exp + ?, updated_at = datetime(\'now\') WHERE id = ?').run(amount, userId);
  const user = getUserById(userId);
  if (user) {
    const newLevel = calcLevel(user.exp);
    if (newLevel !== user.level) {
      d.prepare('UPDATE users SET level = ? WHERE id = ?').run(newLevel, userId);
    }
  }
}

export function recordGameResult(userId: number, won: boolean): void {
  const d = getDb();
  d.prepare('UPDATE users SET games_played = games_played + 1, games_won = games_won + ? WHERE id = ?').run(won ? 1 : 0, userId);
  addExp(userId, won ? 20 : 10);
}

export function closeDb(): void {
  if (db) { db.close(); }
}

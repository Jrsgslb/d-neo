import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { upsertUser, getUserById, updateUserProfile, getLevelTitle, getNextLevelExp } from './db';
import type { UserRow } from './db';

const LINUXDO_AUTH_URL = 'https://connect.linux.do/oauth2/authorize';
const LINUXDO_TOKEN_URL = 'https://connect.linux.do/oauth2/token';
const LINUXDO_USER_URL = 'https://connect.linux.do/api/user';

const CLIENT_ID = process.env.LINUXDO_CLIENT_ID || 'YOUR_CLIENT_ID';
const CLIENT_SECRET = process.env.LINUXDO_CLIENT_SECRET || 'YOUR_CLIENT_SECRET';
const JWT_SECRET = process.env.JWT_SECRET || 'ddz-dev-secret-change-in-production';
const CALLBACK_URL = process.env.AUTH_CALLBACK_URL || 'http://localhost:3001/api/auth/callback';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// 显式管理员白名单（逗号分隔的用户 ID）。一旦设置，trust_level 不再自动授予管理权。
const ADMIN_USER_IDS = new Set(
  (process.env.ADMIN_USER_IDS || '')
    .split(',')
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isInteger(n)),
);

export function isAdminUser(user: UserRow): boolean {
  if (user.is_admin === 1) return true;
  if (ADMIN_USER_IDS.size > 0) return ADMIN_USER_IDS.has(user.id);
  // 未配置白名单时保留旧行为：论坛信任等级 >= 3 即视为管理员（仅建议用于开发环境）
  return user.trust_level >= 3;
}

const MAX_PENDING_STATES = 1000;
const pendingStates = new Map<string, number>();

function generateState(): string {
  if (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (oldest) pendingStates.delete(oldest);
  }
  const s = crypto.randomUUID();
  pendingStates.set(s, Date.now());
  setTimeout(() => pendingStates.delete(s), 300000);
  return s;
}

export function signToken(userId: number): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): { userId: number } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: number };
  } catch {
    return null;
  }
}

export function userToProfile(user: UserRow) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    avatarUrl: user.avatar_url,
    trustLevel: user.trust_level,
    isAdmin: isAdminUser(user),
    gender: user.gender,
    level: user.level,
    levelTitle: getLevelTitle(user.level),
    exp: user.exp,
    nextLevelExp: getNextLevelExp(user.level),
    coins: user.coins,
    signStreak: user.sign_streak,
    lastSignDate: user.last_sign_date,
    gamesPlayed: user.games_played,
    gamesWon: user.games_won,
  };
}

export function createAuthRouter(): Router {
  const router = Router();

  router.get('/login', (_req, res) => {
    const state = generateState();
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: CLIENT_ID,
      redirect_uri: CALLBACK_URL,
      state,
    });
    res.redirect(`${LINUXDO_AUTH_URL}?${params.toString()}`);
  });

  router.get('/callback', async (req, res) => {
    const { code, state } = req.query as { code?: string; state?: string };
    if (!code || !state || !pendingStates.has(state)) {
      res.status(400).send('Invalid OAuth callback');
      return;
    }
    pendingStates.delete(state);

    try {
      const basicAuth = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
      const tokenRes = await fetch(LINUXDO_TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${basicAuth}`,
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: CALLBACK_URL,
        }),
      });

      if (!tokenRes.ok) {
        res.status(502).send('Token exchange failed');
        return;
      }

      const tokenData = await tokenRes.json() as { access_token: string };
      const userRes = await fetch(LINUXDO_USER_URL, {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });

      if (!userRes.ok) {
        res.status(502).send('User info fetch failed');
        return;
      }

      const linuxDoUser = await userRes.json() as {
        id: number; username: string; name: string;
        avatar_template: string; trust_level: number;
      };

      const user = upsertUser(linuxDoUser);
      const token = signToken(user.id);

      res.redirect(`${FRONTEND_URL}/auth/success?token=${token}`);
    } catch (err) {
      console.error('[auth] callback error:', err);
      res.status(500).send('Auth failed');
    }
  });

  router.get('/me', (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'No token' });
      return;
    }
    const payload = verifyToken(authHeader.slice(7));
    if (!payload) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    const user = getUserById(payload.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(userToProfile(user));
  });

  router.post('/profile', (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'No token' });
      return;
    }
    const payload = verifyToken(authHeader.slice(7));
    if (!payload) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    const { gender, name } = req.body as { gender?: number; name?: string };
    const validGender = typeof gender === 'number' && [0, 1, 2].includes(gender) ? gender : undefined;
    const validName = typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 16 ? name.trim() : undefined;
    updateUserProfile(payload.userId, { gender: validGender, name: validName });
    const user = getUserById(payload.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(userToProfile(user));
  });

  return router;
}

// Middleware: require JWT with minimum trust level
export function requireAuth(minTrustLevel = 0) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const payload = verifyToken(authHeader.slice(7));
    if (!payload) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    const user = getUserById(payload.userId);
    if (!user || user.trust_level < minTrustLevel) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    (req as Request & { user: UserRow }).user = user;
    next();
  };
}

// Middleware: require JWT + admin identity (explicit whitelist / is_admin / trust fallback)
export function requireAdmin() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const payload = verifyToken(authHeader.slice(7));
    if (!payload) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }
    const user = getUserById(payload.userId);
    if (!user || !isAdminUser(user)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    (req as Request & { user: UserRow }).user = user;
    next();
  };
}

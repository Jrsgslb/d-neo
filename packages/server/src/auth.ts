import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { upsertUser, getUserById, updateUserProfile, getLevelTitle, getNextLevelExp } from './db';
import type { UserRow } from './db';
import { redeemInvite } from './invite';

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
const pendingStates = new Map<string, { ts: number; invite: string | null }>();

function generateState(invite: string | null = null): string {
  if (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (oldest) pendingStates.delete(oldest);
  }
  const s = crypto.randomUUID();
  pendingStates.set(s, { ts: Date.now(), invite });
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

  router.get('/login', (req, res) => {
    // 登录链接可携带邀请码（/api/auth/login?invite=XXXX），新用户注册后自动兑换
    const rawInvite = req.query.invite;
    const invite =
      typeof rawInvite === 'string' && /^[A-Za-z0-9]{4,16}$/.test(rawInvite.trim())
        ? rawInvite.trim().toUpperCase()
        : null;
    const state = generateState(invite);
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
    const pending = state ? pendingStates.get(state) : undefined;
    if (!code || !state || !pending) {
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

      const isNewUser = !getUserById(linuxDoUser.id);
      const user = upsertUser(linuxDoUser);

      // 新用户经邀请链接注册：自动兑换邀请码（失败不阻断登录）
      if (isNewUser && pending.invite) {
        try {
          redeemInvite(pending.invite, user.id);
        } catch {
          // 码无效/已用完等，忽略
        }
      }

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

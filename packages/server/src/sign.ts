import { Router } from 'express';
import type { GameConfig } from '@ddz/shared';
import { verifyToken } from './auth';
import { userToProfile } from './auth';
import { getDb, getUserById, addExp } from './db';
import { getConfig } from './config';

/**
 * 按连签天数计算当日签到积分：命中的最高梯度生效，未命中任何梯度用基础值。
 * （梯度在配置校验时已保证 days 严格递增）
 */
export function calcSignCoins(
  streak: number,
  config: Pick<GameConfig, 'signBaseCoins' | 'signStreakTiers'>,
): number {
  let coins = config.signBaseCoins;
  for (const tier of config.signStreakTiers) {
    if (streak >= tier.days) coins = tier.coins;
  }
  return coins;
}

export function createSignRouter(): Router {
  const router = Router();

  router.post('/', (req, res) => {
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

    const today = new Date().toISOString().slice(0, 10);
    if (user.last_sign_date === today) {
      res.status(400).json({ error: 'Already signed today', profile: userToProfile(user) });
      return;
    }

    const d = getDb();
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const newStreak = user.last_sign_date === yesterday ? user.sign_streak + 1 : 1;

    const config = getConfig();
    const baseCoins = calcSignCoins(newStreak, config);

    d.prepare(`
      UPDATE users SET coins = coins + ?, sign_streak = ?, last_sign_date = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(baseCoins, newStreak, today, user.id);

    d.prepare('INSERT INTO sign_log (user_id, sign_date, coins_earned) VALUES (?, ?, ?)').run(user.id, today, baseCoins);

    addExp(user.id, config.signExpReward);

    const updated = getUserById(user.id)!;
    res.json({
      coinsEarned: baseCoins,
      totalCoins: updated.coins,
      streak: newStreak,
      profile: userToProfile(updated),
    });
  });

  return router;
}

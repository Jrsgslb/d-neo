// ---------------------------------------------------------------------------
// Admin: 管理后台 API（配置中心 + 服务器状态）
// ---------------------------------------------------------------------------

import { Router } from 'express';
import type { Request } from 'express';
import { getRoomCount } from './room-manager';
import { requireAdmin } from './auth';
import { getDb } from './db';
import type { UserRow } from './db';
import { getConfig, setConfig } from './config';
import { getOnlineCount } from './ws-server';
import { createInviteAdminRouter } from './invite';

function adminId(req: Request): number {
  return (req as Request & { user: UserRow }).user.id;
}

export function createAdminRouter(): Router {
  const router = Router();
  router.use(requireAdmin());

  router.use('/invites', createInviteAdminRouter());

  /**
   * GET /api/admin/config
   * 返回全量配置。
   */
  router.get('/config', (_req, res) => {
    res.json({ success: true, data: getConfig() });
  });

  /**
   * PUT /api/admin/config
   * 部分更新配置；任一项非法则整体拒绝（400）。
   */
  router.put('/config', (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      res.status(400).json({ success: false, errors: ['请求体必须是对象'] });
      return;
    }
    const result = setConfig(body, adminId(req));
    if (result.errors.length > 0) {
      res.status(400).json({ success: false, errors: result.errors });
      return;
    }
    res.json({ success: true, data: result.config });
  });

  /**
   * GET /api/admin/switches
   * 兼容旧管理页的开关接口（由配置中心派生）。
   */
  router.get('/switches', (_req, res) => {
    const { publicMatching, thirdPartyLogin } = getConfig();
    res.json({ success: true, data: { publicMatching, thirdPartyLogin } });
  });

  /**
   * POST /api/admin/switches
   * 兼容旧管理页的开关更新（写入配置中心）。
   */
  router.post('/switches', (req, res) => {
    const body = req.body as { publicMatching?: unknown; thirdPartyLogin?: unknown };
    const partial: Record<string, unknown> = {};
    if (typeof body.publicMatching === 'boolean') partial.publicMatching = body.publicMatching;
    if (typeof body.thirdPartyLogin === 'boolean') partial.thirdPartyLogin = body.thirdPartyLogin;

    const result = setConfig(partial, adminId(req));
    if (result.errors.length > 0) {
      res.status(400).json({ success: false, errors: result.errors });
      return;
    }
    const { publicMatching, thirdPartyLogin } = result.config!;
    res.json({ success: true, data: { publicMatching, thirdPartyLogin } });
  });

  /**
   * GET /api/admin/stats
   * 服务器运行状态。
   */
  router.get('/stats', (_req, res) => {
    const userCount = (getDb().prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
    res.json({
      success: true,
      data: {
        roomCount: getRoomCount(),
        onlineCount: getOnlineCount(),
        userCount,
        uptime: process.uptime(),
      },
    });
  });

  return router;
}

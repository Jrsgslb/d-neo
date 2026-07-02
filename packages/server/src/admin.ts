// ---------------------------------------------------------------------------
// Admin: Express routes for server configuration switches
// ---------------------------------------------------------------------------

import { Router } from 'express';
import { getRoomCount } from './room-manager';
import { requireAdmin } from './auth';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AdminSwitches {
  publicMatching: boolean;
  thirdPartyLogin: boolean;
}

// ---------------------------------------------------------------------------
// In-memory switch storage (persisted across requests, reset on restart)
// ---------------------------------------------------------------------------

let switches: AdminSwitches = {
  publicMatching: false,
  thirdPartyLogin: false,
};

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export function createAdminRouter(): Router {
  const router = Router();
  router.use(requireAdmin());

  /**
   * GET /api/admin/switches
   * Returns current admin switches.
   */
  router.get('/switches', (_req, res) => {
    res.json({
      success: true,
      data: switches,
    });
  });

  /**
   * POST /api/admin/switches
   * Update admin switches. Accepts partial updates.
   */
  router.post('/switches', (req, res) => {
    const body = req.body as Partial<AdminSwitches>;

    if (typeof body.publicMatching === 'boolean') {
      switches.publicMatching = body.publicMatching;
    }
    if (typeof body.thirdPartyLogin === 'boolean') {
      switches.thirdPartyLogin = body.thirdPartyLogin;
    }

    res.json({
      success: true,
      data: switches,
    });
  });

  /**
   * GET /api/admin/stats
   * Returns server statistics.
   */
  router.get('/stats', (_req, res) => {
    res.json({
      success: true,
      data: {
        roomCount: getRoomCount(),
        uptime: process.uptime(),
      },
    });
  });

  return router;
}

/**
 * Get current switches (for use by other modules).
 */
export function getSwitches(): AdminSwitches {
  return { ...switches };
}

import { describe, it, expect } from 'vitest';
import { setConfig } from '../config';
import { createRoom, deleteRoom } from '../room-manager';

describe('房间并发限制', () => {
  it('超过 maxRooms 拒绝建房', () => {
    setConfig({ maxRooms: 2, maxRoomsPerUser: 100 }, 1);

    const a = createRoom('p1', '玩家1');
    const b = createRoom('p2', '玩家2');
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);

    const c = createRoom('p3', '玩家3');
    expect(c).toEqual({ ok: false, reason: 'max_rooms' });

    // 释放一个后可再建
    if (a.ok) deleteRoom(a.room.code);
    const d = createRoom('p4', '玩家4');
    expect(d.ok).toBe(true);

    if (b.ok) deleteRoom(b.room.code);
    if (d.ok) deleteRoom(d.room.code);
  });

  it('登录用户受 maxRoomsPerUser 限制，游客不受该限制', () => {
    setConfig({ maxRooms: 100, maxRoomsPerUser: 1 }, 1);

    const a = createRoom('p1', '玩家1', 42);
    expect(a.ok).toBe(true);

    const b = createRoom('p2', '玩家2', 42);
    expect(b).toEqual({ ok: false, reason: 'user_room_limit' });

    const c = createRoom('p3', '玩家3', 43); // 其他用户不受影响
    expect(c.ok).toBe(true);

    const g1 = createRoom('g1', '游客1', null);
    const g2 = createRoom('g2', '游客2', null);
    expect(g1.ok).toBe(true);
    expect(g2.ok).toBe(true);
  });
});

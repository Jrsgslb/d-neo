// ---------------------------------------------------------------------------
// OverviewPanel: 服务器运行状态
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react';
import { adminFetch, AS } from './shared';

interface ServerStats {
  roomCount: number;
  onlineCount: number;
  userCount: number;
  uptime: number;
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export default function OverviewPanel({ token }: { token: string }) {
  const [stats, setStats] = useState<ServerStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const result = await adminFetch<ServerStats>('/api/admin/stats', token);
    if (result.success && result.data) {
      setStats(result.data);
      setError(null);
    } else {
      setError(result.error || '加载失败');
    }
  }, [token]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, [refresh]);

  if (error) return <div style={{ fontSize: 13, color: '#C0392B' }}>{error}</div>;
  if (!stats) return <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>加载中...</div>;

  const items = [
    { label: '在线玩家', value: String(stats.onlineCount) },
    { label: '活跃房间', value: String(stats.roomCount) },
    { label: '注册用户', value: String(stats.userCount) },
    { label: '运行时间', value: formatUptime(stats.uptime) },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      {items.map((item) => (
        <div key={item.label} style={{ ...AS.fieldRow, flexDirection: 'column', alignItems: 'center', gap: 4, padding: '18px 12px' }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--color-primary-red, #B03A2E)' }}>{item.value}</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>{item.label}</div>
        </div>
      ))}
    </div>
  );
}

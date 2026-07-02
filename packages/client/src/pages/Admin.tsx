// ---------------------------------------------------------------------------
// Admin: Simple admin panel for server switches
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react';
import { useUserStore } from '../store/user-store';

interface AdminSwitches {
  publicMatching: boolean;
  thirdPartyLogin: boolean;
}

interface ServerStats {
  roomCount: number;
  uptime: number;
}

export default function Admin() {
  const [switches, setSwitches] = useState<AdminSwitches>({
    publicMatching: false,
    thirdPartyLogin: false,
  });
  const [stats, setStats] = useState<ServerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const token = useUserStore((s) => s.token);

  // Fetch initial data
  useEffect(() => {
    if (!token) { setLoading(false); return; }
    const authHeaders = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch('/api/admin/switches', { headers: authHeaders }).then((r) => r.json()),
      fetch('/api/admin/stats', { headers: authHeaders }).then((r) => r.json()),
    ])
      .then(([switchesRes, statsRes]) => {
        if (switchesRes.success) setSwitches(switchesRes.data);
        if (statsRes.success) setStats(statsRes.data);
      })
      .catch(() => {
        // Silently fail
      })
      .finally(() => setLoading(false));
  }, [token]);

  const handleToggle = useCallback(
    async (key: keyof AdminSwitches) => {
      if (!token) return;
      const newValue = !switches[key];
      const update = { [key]: newValue };

      try {
        const res = await fetch('/api/admin/switches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(update),
        });
        const data = await res.json();
        if (data.success) {
          setSwitches(data.data);
        }
      } catch {
        // Revert optimistic update if needed
      }
    },
    [switches, token],
  );

  if (loading) {
    return (
      <div style={containerStyle}>
        <div style={cardStyle}>
          <p style={{ color: 'var(--color-text-secondary)' }}>加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <div style={cardStyle}>
        {/* Title */}
        <h1 style={{ fontSize: 'var(--font-size-xl)', fontWeight: 700, color: 'var(--color-text-dark)', margin: 0 }}>
          管理面板
        </h1>

        {/* Switches */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
          <SwitchRow
            label="公共匹配"
            description="允许陌生玩家随机匹配对局"
            checked={switches.publicMatching}
            onToggle={() => handleToggle('publicMatching')}
          />
          <SwitchRow
            label="第三方登录"
            description="启用微信/QQ等第三方登录"
            checked={switches.thirdPartyLogin}
            onToggle={() => handleToggle('thirdPartyLogin')}
          />
        </div>

        {/* Stats */}
        {stats && (
          <div style={statsContainerStyle}>
            <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, color: 'var(--color-text-dark)', margin: 0 }}>
              服务器状态
            </h3>
            <div style={{ display: 'flex', gap: 'var(--spacing-xl)' }}>
              <StatItem label="活跃房间" value={String(stats.roomCount)} />
              <StatItem label="运行时间" value={formatUptime(stats.uptime)} />
            </div>
          </div>
        )}

        {/* Back link */}
        <a href="/" style={{ color: 'var(--color-jade)', fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>
          返回大厅
        </a>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function SwitchRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 'var(--spacing-md)',
        backgroundColor: 'rgba(0,0,0,0.04)',
        borderRadius: 'var(--radius-md)',
      }}
    >
      <div>
        <div style={{ fontWeight: 600, color: 'var(--color-text-dark)' }}>{label}</div>
        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)', marginTop: 2 }}>
          {description}
        </div>
      </div>
      <button
        onClick={onToggle}
        style={{
          width: 48,
          height: 26,
          borderRadius: 13,
          backgroundColor: checked ? 'var(--color-jade)' : 'var(--color-button-disabled)',
          border: 'none',
          cursor: 'pointer',
          position: 'relative',
          transition: 'background-color var(--transition-fast)',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 3,
            left: checked ? 25 : 3,
            width: 20,
            height: 20,
            borderRadius: '50%',
            backgroundColor: 'white',
            transition: 'left var(--transition-fast)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
          }}
        />
      </button>
    </div>
  );
}

function StatItem({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 'var(--font-size-xl)', fontWeight: 700, color: 'var(--color-primary-red)' }}>
        {value}
      </div>
      <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
        {label}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const containerStyle: React.CSSProperties = {
  width: '100vw',
  height: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: 'var(--color-bg)',
};

const cardStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--spacing-lg)',
  padding: 'var(--spacing-2xl)',
  backgroundColor: 'white',
  borderRadius: 'var(--radius-xl)',
  boxShadow: '0 4px 24px rgba(0,0,0,0.1)',
  width: 420,
  maxHeight: '90vh',
};

const statsContainerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--spacing-md)',
  padding: 'var(--spacing-md)',
  backgroundColor: 'rgba(0,0,0,0.02)',
  borderRadius: 'var(--radius-md)',
  borderTop: '1px solid rgba(0,0,0,0.08)',
};

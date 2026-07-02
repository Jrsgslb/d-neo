// ---------------------------------------------------------------------------
// Admin: 管理后台（概览 / 并发与开关 / 签到 / 排行 / 邀请码）
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react';
import type { GameConfig } from '@ddz/shared';
import { useUserStore } from '../store/user-store';
import { adminFetch } from '../components/admin/shared';
import ConfigPanel from '../components/admin/ConfigPanel';
import type { FieldDef } from '../components/admin/ConfigPanel';
import OverviewPanel from '../components/admin/OverviewPanel';
import InvitesPanel from '../components/admin/InvitesPanel';

type TabKey = 'overview' | 'limits' | 'sign' | 'leaderboard' | 'invites';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'overview', label: '概览' },
  { key: 'limits', label: '并发与开关' },
  { key: 'sign', label: '签到' },
  { key: 'leaderboard', label: '排行' },
  { key: 'invites', label: '邀请码' },
];

const LIMITS_FIELDS: FieldDef[] = [
  { key: 'maxRooms', label: '最大房间数', hint: '全服同时存在的房间上限', type: 'number', min: 1, max: 10000 },
  { key: 'maxOnlinePlayers', label: '最大在线人数', hint: '超过后拒绝新的 WebSocket 连接', type: 'number', min: 1, max: 100000 },
  { key: 'maxRoomsPerUser', label: '单用户建房上限', hint: '登录用户同时持有的房间数（游客不受限）', type: 'number', min: 1, max: 100 },
  { key: 'publicMatching', label: '公共匹配', hint: '允许陌生玩家随机匹配对局', type: 'boolean' },
  { key: 'thirdPartyLogin', label: '第三方登录', hint: '启用 linux.do 之外的第三方登录', type: 'boolean' },
];

const SIGN_FIELDS: FieldDef[] = [
  { key: 'signBaseCoins', label: '基础签到积分', hint: '未命中任何连签档位时的每日积分', type: 'number', min: 0, max: 100000 },
  { key: 'signExpReward', label: '签到经验奖励', hint: '每次签到额外获得的经验', type: 'number', min: 0, max: 100000 },
  { key: 'signStreakTiers', label: '连签梯度', type: 'tiers' },
];

const LEADERBOARD_FIELDS: FieldDef[] = [
  { key: 'leaderboardEnabled', label: '开启排行榜', hint: '关闭后排行 API 与入口均不可用', type: 'boolean' },
  { key: 'leaderboardCycle', label: '周期榜周期', hint: '周期切换时自动落新基线快照，历史留档', type: 'cycle' },
  { key: 'leaderboardTopN', label: '榜单长度', hint: '每个榜单展示的名次数量', type: 'number', min: 1, max: 1000 },
  { key: 'leaderboardMinGames', label: '胜率榜最少对局', hint: '对局数达到该值才计入胜率榜', type: 'number', min: 0, max: 10000 },
];

export default function Admin() {
  const token = useUserStore((s) => s.token);
  const [tab, setTab] = useState<TabKey>('overview');
  const [config, setConfig] = useState<GameConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    adminFetch<GameConfig>('/api/admin/config', token).then((result) => {
      if (result.success && result.data) setConfig(result.data);
      else setError(result.error || '配置加载失败');
    });
  }, [token]);

  if (!token) return null; // AdminGuard 已兜底

  return (
    <div style={S.container}>
      <div style={S.card}>
        <div style={S.header}>
          <h1 style={S.title}>管理后台</h1>
          <a href="/" style={S.backLink}>返回大厅</a>
        </div>

        <div style={S.tabRow}>
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{ ...S.tab, ...(tab === t.key ? S.tabActive : {}) }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={S.body}>
          {error && <div style={{ fontSize: 13, color: '#C0392B' }}>{error}</div>}
          {tab === 'overview' && <OverviewPanel token={token} />}
          {!error && !config && tab !== 'overview' && (
            <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>加载中...</div>
          )}
          {config && tab === 'limits' && (
            <ConfigPanel fields={LIMITS_FIELDS} config={config} token={token} onSaved={setConfig} />
          )}
          {config && tab === 'sign' && (
            <ConfigPanel fields={SIGN_FIELDS} config={config} token={token} onSaved={setConfig} />
          )}
          {config && tab === 'leaderboard' && (
            <ConfigPanel fields={LEADERBOARD_FIELDS} config={config} token={token} onSaved={setConfig} />
          )}
          {config && tab === 'invites' && <InvitesPanel token={token} config={config} />}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const S: Record<string, React.CSSProperties> = {
  container: {
    width: '100vw', minHeight: '100vh',
    display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
    backgroundColor: 'var(--color-bg)', padding: '40px 16px',
  },
  card: {
    display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)',
    padding: 'var(--spacing-2xl)',
    backgroundColor: 'white', borderRadius: 'var(--radius-xl)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.1)',
    width: 560, maxWidth: '96vw',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
  },
  title: {
    fontSize: 'var(--font-size-xl)', fontWeight: 700,
    color: 'var(--color-text-dark)', margin: 0,
  },
  backLink: {
    color: 'var(--color-jade)', fontSize: 'var(--font-size-sm)', fontWeight: 600,
  },
  tabRow: {
    display: 'flex', gap: 4,
    borderBottom: '1.5px solid rgba(0,0,0,0.08)', paddingBottom: 0,
  },
  tab: {
    padding: '8px 14px', fontSize: 14, fontWeight: 600,
    background: 'none', border: 'none', cursor: 'pointer',
    color: 'var(--color-text-secondary)',
    borderBottom: '2.5px solid transparent', marginBottom: -1.5,
  },
  tabActive: {
    color: 'var(--color-jade)',
    borderBottom: '2.5px solid var(--color-jade)',
  },
  body: { minHeight: 260 },
};

// ---------------------------------------------------------------------------
// Leaderboard: 排行榜页（总榜 + 周期榜，四个维度）
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CSSProperties } from 'react';
import { useUserStore } from '../store/user-store';
import { useConfigStore } from '../store/config-store';

type Dimension = 'coins' | 'wins' | 'winrate' | 'exp';
type Scope = 'total' | 'period';

interface BoardEntry {
  rank: number;
  userId: number;
  name: string;
  avatarUrl: string;
  level: number;
  value: number;
}

interface BoardData {
  dimension: Dimension;
  scope: Scope;
  cycle: 'daily' | 'weekly' | 'monthly';
  periodKey: string;
  list: BoardEntry[];
  me: { rank: number; value: number } | null;
}

const DIMENSION_TABS: { key: Dimension; label: string }[] = [
  { key: 'coins', label: '积分' },
  { key: 'wins', label: '胜场' },
  { key: 'winrate', label: '胜率' },
  { key: 'exp', label: '经验' },
];

const CYCLE_LABELS = { daily: '日榜', weekly: '周榜', monthly: '月榜' };

function formatValue(dimension: Dimension, value: number): string {
  if (dimension === 'winrate') return `${Math.round(value * 100)}%`;
  return String(value);
}

export default function Leaderboard() {
  const navigate = useNavigate();
  const token = useUserStore((s) => s.token);
  const user = useUserStore((s) => s.user);
  const fetchConfig = useConfigStore((s) => s.fetchConfig);

  const [dimension, setDimension] = useState<Dimension>('coins');
  const [scope, setScope] = useState<Scope>('total');
  const [data, setData] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { fetchConfig(); }, [fetchConfig]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    fetch(`/api/leaderboard?dimension=${dimension}&scope=${scope}`, { headers })
      .then((r) => r.json())
      .then((body: { success: boolean; data?: BoardData; error?: string }) => {
        if (cancelled) return;
        if (body.success && body.data) setData(body.data);
        else setError(body.error || '加载失败');
      })
      .catch(() => { if (!cancelled) setError('网络错误，请稍后再试'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [dimension, scope, token]);

  const cycleLabel = data ? CYCLE_LABELS[data.cycle] : '周期榜';

  return (
    <div style={S.root}>
      <div style={S.bg} />
      <div style={S.bgOverlay} />

      <div style={S.content}>
        <div style={S.header}>
          <button onClick={() => navigate('/')} style={S.backBtn}>返回</button>
          <h2 style={S.title}>排行榜</h2>
          <div style={{ width: 52 }} />
        </div>

        {/* 总榜 / 周期榜 */}
        <div style={S.scopeRow}>
          {(['total', 'period'] as Scope[]).map((s) => (
            <button
              key={s}
              onClick={() => setScope(s)}
              style={{ ...S.scopeBtn, ...(scope === s ? S.scopeBtnActive : {}) }}
            >
              {s === 'total' ? '总榜' : cycleLabel}
            </button>
          ))}
        </div>

        {/* 维度 Tab */}
        <div style={S.tabRow}>
          {DIMENSION_TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setDimension(tab.key)}
              style={{ ...S.tab, ...(dimension === tab.key ? S.tabActive : {}) }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 榜单 */}
        <div style={S.list}>
          {loading && <div style={S.hint}>加载中...</div>}
          {!loading && error && <div style={S.hint}>{error}</div>}
          {!loading && !error && data && data.list.length === 0 && (
            <div style={S.hint}>暂无上榜数据</div>
          )}
          {!loading && !error && data && data.list.map((entry) => (
            <div
              key={entry.userId}
              style={{
                ...S.row,
                ...(user && entry.userId === user.id ? S.rowMine : {}),
              }}
            >
              <span style={{ ...S.rank, ...(entry.rank <= 3 ? S.rankTop : {}) }}>
                {entry.rank}
              </span>
              <img src={entry.avatarUrl} alt={entry.name} style={S.avatar} draggable={false} />
              <div style={S.nameCol}>
                <span style={S.name}>{entry.name}</span>
                <span style={S.level}>Lv.{entry.level}</span>
              </div>
              <span style={S.value}>{formatValue(dimension, entry.value)}</span>
            </div>
          ))}
        </div>

        {/* 我的排名 */}
        {data?.me && (
          <div style={S.myRank}>
            我的排名：第 {data.me.rank} 名（{formatValue(dimension, data.me.value)}）
          </div>
        )}
        {token && data && !data.me && !loading && !error && (
          <div style={S.myRank}>你暂未上榜，继续加油！</div>
        )}
      </div>
    </div>
  );
}

const S: Record<string, CSSProperties> = {
  root: {
    width: '100vw', height: '100vh',
    position: 'relative', overflow: 'auto',
    display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
    paddingTop: 32, paddingBottom: 32,
  },
  bg: {
    position: 'fixed', inset: 0,
    backgroundImage: 'url(/assets-ui/table-bg.png)',
    backgroundSize: 'cover', backgroundPosition: 'center',
  },
  bgOverlay: {
    position: 'fixed', inset: 0,
    background: 'radial-gradient(ellipse 80% 60% at 50% 45%, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.6) 100%)',
  },
  content: {
    position: 'relative', zIndex: 2,
    display: 'flex', flexDirection: 'column',
    gap: 12, width: 420, maxWidth: '94vw',
    padding: 20,
    background: 'rgba(30,22,16,0.85)',
    borderRadius: 'var(--radius-xl)',
    backdropFilter: 'blur(12px)',
    border: '1px solid rgba(200,155,60,0.2)',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
  },
  backBtn: {
    padding: '4px 12px', fontSize: 13, fontWeight: 600,
    background: 'rgba(255,255,255,0.08)', border: 'none',
    borderRadius: 'var(--radius-pill)', color: 'var(--color-text-light)',
    cursor: 'pointer', width: 52,
  },
  title: {
    fontSize: 20, fontWeight: 800, color: 'var(--color-gold)',
    margin: 0, letterSpacing: 4,
  },
  scopeRow: { display: 'flex', gap: 8, justifyContent: 'center' },
  scopeBtn: {
    padding: '5px 20px', fontSize: 13, fontWeight: 700,
    background: 'rgba(255,255,255,0.05)', border: '1.5px solid rgba(255,255,255,0.15)',
    borderRadius: 'var(--radius-pill)', color: 'var(--color-text-light)',
    cursor: 'pointer',
  },
  scopeBtnActive: {
    background: 'rgba(200,155,60,0.2)', border: '1.5px solid var(--color-gold)',
    color: 'var(--color-gold)',
  },
  tabRow: { display: 'flex', gap: 6 },
  tab: {
    flex: 1, padding: '7px 0', fontSize: 13, fontWeight: 700,
    background: 'rgba(255,255,255,0.05)', border: 'none',
    borderRadius: 'var(--radius-md)', color: 'rgba(255,255,255,0.6)',
    cursor: 'pointer',
  },
  tabActive: {
    background: 'rgba(200,155,60,0.25)', color: 'var(--color-gold)',
  },
  list: {
    display: 'flex', flexDirection: 'column', gap: 6,
    minHeight: 200, maxHeight: '52vh', overflowY: 'auto',
  },
  hint: {
    padding: '40px 0', textAlign: 'center',
    fontSize: 13, color: 'rgba(255,255,255,0.45)',
  },
  row: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '8px 10px',
    background: 'rgba(0,0,0,0.3)', borderRadius: 'var(--radius-md)',
  },
  rowMine: {
    border: '1px solid var(--color-gold)',
    background: 'rgba(200,155,60,0.12)',
  },
  rank: {
    width: 28, textAlign: 'center',
    fontSize: 15, fontWeight: 800, color: 'rgba(255,255,255,0.55)',
  },
  rankTop: { color: 'var(--color-gold)', fontSize: 17 },
  avatar: {
    width: 34, height: 34, borderRadius: 'var(--radius-round)',
    border: '1.5px solid rgba(200,155,60,0.4)', objectFit: 'cover',
  },
  nameCol: { flex: 1, display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 },
  name: {
    fontSize: 14, fontWeight: 700, color: 'var(--color-text-light)',
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  },
  level: { fontSize: 10, color: 'rgba(255,255,255,0.4)' },
  value: { fontSize: 15, fontWeight: 800, color: 'var(--color-gold)' },
  myRank: {
    padding: '9px 0', textAlign: 'center',
    fontSize: 13, fontWeight: 700, color: 'var(--color-gold)',
    background: 'rgba(200,155,60,0.1)', borderRadius: 'var(--radius-md)',
    border: '1px solid rgba(200,155,60,0.25)',
  },
};

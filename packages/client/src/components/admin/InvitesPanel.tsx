// ---------------------------------------------------------------------------
// InvitesPanel: 邀请码管理（批量生成 / 列表 / 作废）
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback } from 'react';
import type { GameConfig } from '@ddz/shared';
import { adminFetch, NumberInput, Message, AS } from './shared';

interface InviteItem {
  code: string;
  maxUses: number;
  usedCount: number;
  rewardCoins: number;
  rewardExp: number;
  expiresAt: string | null;
  status: string;
  note: string;
  createdAt: string;
}

export default function InvitesPanel({ token, config }: { token: string; config: GameConfig }) {
  const [count, setCount] = useState(1);
  const [maxUses, setMaxUses] = useState(config.inviteDefaultMaxUses);
  const [rewardCoins, setRewardCoins] = useState(config.inviteDefaultRewardCoins);
  const [rewardExp, setRewardExp] = useState(config.inviteDefaultRewardExp);
  const [expiresAt, setExpiresAt] = useState('');
  const [note, setNote] = useState('');

  const [creating, setCreating] = useState(false);
  const [createdCodes, setCreatedCodes] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [list, setList] = useState<InviteItem[]>([]);

  const refresh = useCallback(async () => {
    const result = await adminFetch<{ list: InviteItem[] }>('/api/admin/invites', token);
    if (result.success && result.data) setList(result.data.list);
  }, [token]);

  useEffect(() => { refresh(); }, [refresh]);

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    setMsg(null);
    const result = await adminFetch<{ codes: string[] }>('/api/admin/invites', token, {
      method: 'POST',
      body: { count, maxUses, rewardCoins, rewardExp, expiresAt: expiresAt || null, note },
    });
    setCreating(false);
    if (result.success && result.data) {
      setCreatedCodes(result.data.codes);
      setMsg({ ok: true, text: `已生成 ${result.data.codes.length} 个邀请码` });
      refresh();
    } else {
      setMsg({ ok: false, text: result.error || '生成失败' });
    }
  };

  const handleDisable = async (code: string) => {
    const result = await adminFetch<never>(`/api/admin/invites/${code}`, token, { method: 'DELETE' });
    if (result.success) refresh();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 生成表单 */}
      <div style={{ ...AS.fieldRow, flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={AS.fieldLabel}>批量生成</div>
        <div style={rowStyle}><span style={labelStyle}>数量</span><NumberInput value={count} min={1} max={100} width={80} onChange={setCount} /></div>
        <div style={rowStyle}><span style={labelStyle}>每码可用次数</span><NumberInput value={maxUses} min={1} max={1000000} width={80} onChange={setMaxUses} /></div>
        <div style={rowStyle}><span style={labelStyle}>奖励积分</span><NumberInput value={rewardCoins} min={0} max={1000000} width={80} onChange={setRewardCoins} /></div>
        <div style={rowStyle}><span style={labelStyle}>奖励经验</span><NumberInput value={rewardExp} min={0} max={1000000} width={80} onChange={setRewardExp} /></div>
        <div style={rowStyle}>
          <span style={labelStyle}>过期时间（可选）</span>
          <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} style={{ ...AS.numberInput, width: 150, textAlign: 'left' }} />
        </div>
        <div style={rowStyle}>
          <span style={labelStyle}>备注</span>
          <input value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} placeholder="活动名称等" style={{ ...AS.numberInput, flex: 1, textAlign: 'left' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button style={{ ...AS.primaryBtn, opacity: creating ? 0.5 : 1 }} onClick={handleCreate} disabled={creating}>
            {creating ? '生成中...' : '生成邀请码'}
          </button>
          <Message msg={msg} />
        </div>
        {createdCodes.length > 0 && (
          <div style={{ padding: 10, background: '#fff', borderRadius: 'var(--radius-md)', border: '1px dashed rgba(0,0,0,0.2)' }}>
            <div style={{ ...AS.fieldHint, marginBottom: 6 }}>新生成的邀请码（请及时复制）：</div>
            <div style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: 700, color: 'var(--color-text-dark)', wordBreak: 'break-all', userSelect: 'all' }}>
              {createdCodes.join('  ')}
            </div>
          </div>
        )}
      </div>

      {/* 列表 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
        {list.length === 0 && <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', textAlign: 'center', padding: 20 }}>暂无邀请码</div>}
        {list.map((item) => (
          <div key={item.code} style={{ ...AS.fieldRow, gap: 10, opacity: item.status === 'active' ? 1 : 0.55 }}>
            <span style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: 700, color: 'var(--color-text-dark)', userSelect: 'all' }}>
              {item.code}
            </span>
            <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', flex: 1 }}>
              {item.usedCount}/{item.maxUses} 次 · +{item.rewardCoins}分
              {item.rewardExp > 0 ? ` +${item.rewardExp}经验` : ''}
              {item.expiresAt ? ` · ${item.expiresAt.slice(0, 10)} 过期` : ''}
              {item.note ? ` · ${item.note}` : ''}
            </span>
            {item.status === 'active' ? (
              <button style={AS.dangerBtn} onClick={() => handleDisable(item.code)}>作废</button>
            ) : (
              <span style={{ fontSize: 12, fontWeight: 600, color: '#C0392B' }}>已作废</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const rowStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10 };
const labelStyle: React.CSSProperties = { fontSize: 13, color: 'var(--color-text-dark)', width: 110, flexShrink: 0 };

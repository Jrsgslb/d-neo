// ---------------------------------------------------------------------------
// ConfigPanel: 数据驱动的配置编辑面板（按 Tab 提交各自字段的部分更新）
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { GameConfig, SignStreakTier, LeaderboardCycle } from '@ddz/shared';
import { adminFetch, FieldRow, NumberInput, Toggle, Message, AS } from './shared';

export interface FieldDef {
  key: keyof GameConfig;
  label: string;
  hint?: string;
  type: 'number' | 'boolean' | 'cycle' | 'tiers';
  min?: number;
  max?: number;
}

const CYCLE_OPTIONS: { value: LeaderboardCycle; label: string }[] = [
  { value: 'daily', label: '日榜' },
  { value: 'weekly', label: '周榜' },
  { value: 'monthly', label: '月榜' },
];

export default function ConfigPanel({ fields, config, token, onSaved }: {
  fields: FieldDef[];
  config: GameConfig;
  token: string;
  onSaved: (config: GameConfig) => void;
}) {
  const [draft, setDraft] = useState<Partial<GameConfig>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const valueOf = <K extends keyof GameConfig>(key: K): GameConfig[K] =>
    (draft[key] !== undefined ? draft[key] : config[key]) as GameConfig[K];

  const setValue = (key: keyof GameConfig, value: unknown) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setMsg(null);
  };

  const dirty = Object.keys(draft).length > 0;

  const handleSave = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setMsg(null);
    const result = await adminFetch<GameConfig>('/api/admin/config', token, { method: 'PUT', body: draft });
    setSaving(false);
    if (result.success && result.data) {
      onSaved(result.data);
      setDraft({});
      setMsg({ ok: true, text: '已保存，即时生效' });
    } else {
      setMsg({ ok: false, text: (result.errors || [result.error || '保存失败']).join('；') });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {fields.map((field) => (
        <FieldRow key={field.key} label={field.label} hint={field.hint}>
          {field.type === 'number' && (
            <NumberInput
              value={valueOf(field.key) as number}
              min={field.min}
              max={field.max}
              onChange={(v) => setValue(field.key, v)}
            />
          )}
          {field.type === 'boolean' && (
            <Toggle
              checked={valueOf(field.key) as boolean}
              onToggle={() => setValue(field.key, !(valueOf(field.key) as boolean))}
            />
          )}
          {field.type === 'cycle' && (
            <div style={{ display: 'flex', gap: 6 }}>
              {CYCLE_OPTIONS.map((opt) => {
                const active = valueOf(field.key) === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setValue(field.key, opt.value)}
                    style={{
                      padding: '5px 14px', fontSize: 13, fontWeight: 600,
                      borderRadius: 'var(--radius-pill)', cursor: 'pointer',
                      border: active ? '1.5px solid var(--color-jade)' : '1.5px solid rgba(0,0,0,0.15)',
                      background: active ? 'rgba(46,107,90,0.12)' : '#fff',
                      color: active ? 'var(--color-jade)' : 'var(--color-text-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </FieldRow>
      ))}

      {fields.some((f) => f.type === 'tiers') && (
        <TiersEditor
          tiers={valueOf('signStreakTiers')}
          onChange={(tiers) => setValue('signStreakTiers', tiers)}
        />
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
        <button
          style={{ ...AS.primaryBtn, opacity: dirty && !saving ? 1 : 0.5, cursor: dirty ? 'pointer' : 'default' }}
          onClick={handleSave}
          disabled={!dirty || saving}
        >
          {saving ? '保存中...' : '保存修改'}
        </button>
        <Message msg={msg} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 连签梯度编辑器
// ---------------------------------------------------------------------------

function TiersEditor({ tiers, onChange }: {
  tiers: SignStreakTier[];
  onChange: (tiers: SignStreakTier[]) => void;
}) {
  const update = (i: number, patch: Partial<SignStreakTier>) => {
    onChange(tiers.map((t, idx) => (idx === i ? { ...t, ...patch } : t)));
  };

  return (
    <div style={{ padding: '10px 12px', backgroundColor: 'rgba(0,0,0,0.04)', borderRadius: 'var(--radius-md)' }}>
      <div style={{ ...AS.fieldLabel, marginBottom: 2 }}>连签奖励梯度</div>
      <div style={{ ...AS.fieldHint, marginBottom: 8 }}>连续签到达到 N 天后，基础积分提升为对应值（天数需递增）</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {tiers.map((tier, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--color-text-dark)' }}>
            <span>连签满</span>
            <NumberInput value={tier.days} min={1} max={3650} width={70} onChange={(v) => update(i, { days: v })} />
            <span>天 → 每日</span>
            <NumberInput value={tier.coins} min={0} max={100000} width={80} onChange={(v) => update(i, { coins: v })} />
            <span>积分</span>
            <button style={AS.dangerBtn} onClick={() => onChange(tiers.filter((_, idx) => idx !== i))}>删除</button>
          </div>
        ))}
      </div>
      <button
        style={{ ...AS.dangerBtn, marginTop: 8, color: 'var(--color-jade)', background: 'rgba(46,107,90,0.08)', border: '1px solid rgba(46,107,90,0.3)' }}
        onClick={() => {
          const lastDays = tiers.length ? tiers[tiers.length - 1].days : 0;
          const lastCoins = tiers.length ? tiers[tiers.length - 1].coins : 10;
          onChange([...tiers, { days: lastDays + 7, coins: lastCoins + 5 }]);
        }}
      >
        + 添加档位
      </button>
    </div>
  );
}

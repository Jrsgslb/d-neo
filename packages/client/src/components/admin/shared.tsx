// ---------------------------------------------------------------------------
// Admin shared: 带鉴权的请求封装 + 通用表单控件与样式
// ---------------------------------------------------------------------------

import type { CSSProperties, ReactNode } from 'react';

export interface ApiResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  errors?: string[];
}

export async function adminFetch<T>(
  path: string,
  token: string,
  init?: { method?: string; body?: unknown },
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: init?.method || 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    if (res.status === 401 || res.status === 403) {
      return { success: false, error: '无权限或登录已过期' };
    }
    return await res.json() as ApiResult<T>;
  } catch {
    return { success: false, error: '网络错误' };
  }
}

// ---------------------------------------------------------------------------
// 控件
// ---------------------------------------------------------------------------

export function FieldRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div style={AS.fieldRow}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={AS.fieldLabel}>{label}</div>
        {hint && <div style={AS.fieldHint}>{hint}</div>}
      </div>
      {children}
    </div>
  );
}

export function NumberInput({ value, min, max, onChange, width = 110 }: {
  value: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
  width?: number;
}) {
  return (
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      onChange={(e) => {
        const n = parseInt(e.target.value, 10);
        if (!Number.isNaN(n)) onChange(n);
      }}
      style={{ ...AS.numberInput, width }}
    />
  );
}

export function Toggle({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  return (
    <button onClick={onToggle} style={{ ...AS.toggle, backgroundColor: checked ? 'var(--color-jade)' : 'var(--color-button-disabled, #ccc)' }}>
      <div style={{ ...AS.toggleKnob, left: checked ? 25 : 3 }} />
    </button>
  );
}

export function Message({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return (
    <div style={{ fontSize: 13, fontWeight: 600, color: msg.ok ? 'var(--color-jade)' : '#C0392B' }}>
      {msg.text}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 样式
// ---------------------------------------------------------------------------

export const AS: Record<string, CSSProperties> = {
  fieldRow: {
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '10px 12px',
    backgroundColor: 'rgba(0,0,0,0.04)',
    borderRadius: 'var(--radius-md)',
  },
  fieldLabel: { fontWeight: 600, fontSize: 14, color: 'var(--color-text-dark)' },
  fieldHint: { fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 2 },
  numberInput: {
    padding: '7px 10px', fontSize: 14, fontWeight: 600,
    border: '1.5px solid rgba(0,0,0,0.15)', borderRadius: 'var(--radius-md)',
    outline: 'none', textAlign: 'right', fontFamily: 'var(--font-family)',
    color: 'var(--color-text-dark)', backgroundColor: '#fff',
  },
  toggle: {
    width: 48, height: 26, borderRadius: 13, border: 'none',
    cursor: 'pointer', position: 'relative', flexShrink: 0,
    transition: 'background-color var(--transition-fast)',
  },
  toggleKnob: {
    position: 'absolute', top: 3, width: 20, height: 20,
    borderRadius: '50%', backgroundColor: '#fff',
    transition: 'left var(--transition-fast)',
    boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
  },
  primaryBtn: {
    padding: '9px 22px', fontSize: 14, fontWeight: 700,
    background: 'var(--color-jade)', color: '#fff',
    border: 'none', borderRadius: 'var(--radius-pill)', cursor: 'pointer',
  },
  dangerBtn: {
    padding: '4px 12px', fontSize: 12, fontWeight: 600,
    background: 'rgba(192,57,43,0.1)', color: '#C0392B',
    border: '1px solid rgba(192,57,43,0.3)', borderRadius: 'var(--radius-pill)', cursor: 'pointer',
  },
};

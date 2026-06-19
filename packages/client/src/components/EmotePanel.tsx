// ---------------------------------------------------------------------------
// EmotePanel: Combined quick chat + interactive emotes (扔鸡蛋/泼水 etc.)
// ---------------------------------------------------------------------------

import { useState, useCallback, useRef } from 'react';
import type { EmoteType } from '@ddz/shared';

const QUICK_PHRASES = [
  '快点啊!', '我等的花都谢了', '大哥别杀我', '稳住,我们能赢',
  '你是故意的吧', '厉害厉害', '不可能!', '别走!',
  '我太难了', '给你点颜色看看', '炸弹准备好了', '春天来了',
];

const EMOTES: { type: EmoteType; icon: string; label: string }[] = [
  { type: 'egg',    icon: '/assets-emotes/egg.png',    label: '扔鸡蛋' },
  { type: 'water',  icon: '/assets-emotes/water.png',  label: '泼水' },
  { type: 'tomato', icon: '/assets-emotes/tomato.png', label: '扔番茄' },
  { type: 'flower', icon: '/assets-emotes/flower.png', label: '送花' },
  { type: 'slap',   icon: '/assets-emotes/slap.png',   label: '拍一拍' },
];

interface EmotePanelProps {
  onSendChat: (message: string) => void;
  onSendEmote: (emoteType: EmoteType, targetPlayerIndex: number) => void;
  opponents: { index: number; nickname: string }[];
}

export default function EmotePanel({ onSendChat, onSendEmote, opponents }: EmotePanelProps) {
  const [open, setOpen] = useState(false);
  const [pendingEmote, setPendingEmote] = useState<EmoteType | null>(null);
  const [cooldown, setCooldown] = useState(false);
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSendChat = useCallback((msg: string) => {
    onSendChat(msg);
    setOpen(false);
  }, [onSendChat]);

  const handleSelectEmote = useCallback((type: EmoteType) => {
    if (cooldown) return;
    setPendingEmote((prev) => prev === type ? null : type);
  }, [cooldown]);

  const handleSelectTarget = useCallback((targetIndex: number) => {
    if (!pendingEmote || cooldown) return;
    onSendEmote(pendingEmote, targetIndex);
    setPendingEmote(null);
    setOpen(false);

    setCooldown(true);
    if (cooldownRef.current) clearTimeout(cooldownRef.current);
    cooldownRef.current = setTimeout(() => setCooldown(false), 3000);
  }, [pendingEmote, cooldown, onSendEmote]);

  return (
    <div style={{ position: 'fixed', bottom: 160, right: 16, zIndex: 35 }}>
      {/* Toggle button */}
      <button
        onClick={() => { setOpen((v) => !v); setPendingEmote(null); }}
        style={{
          width: 48, height: 48,
          borderRadius: 'var(--radius-round)',
          background: open ? 'linear-gradient(180deg, #FFD96B 0%, #EFB23C 100%)' : 'rgba(0,0,0,0.5)',
          border: 'none',
          color: open ? '#6B3F12' : '#fff',
          fontSize: 22, fontWeight: 900, cursor: 'pointer',
          boxShadow: '0 3px 10px rgba(0,0,0,0.35)',
          transition: 'all 200ms ease',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        {cooldown ? '⏳' : '💬'}
      </button>

      {/* Panel */}
      {open && (
        <div style={{
          position: 'absolute', bottom: 56, right: 0, width: 280,
          maxHeight: 420, overflowY: 'auto',
          backgroundColor: 'rgba(30, 22, 16, 0.94)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--spacing-sm)',
          display: 'flex', flexDirection: 'column', gap: 6,
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          backdropFilter: 'blur(8px)',
          animation: 'panel-pop 0.2s ease-out',
        }}>
          {/* Emote icons row */}
          <div style={{
            display: 'flex', gap: 6, justifyContent: 'center',
            padding: '6px 4px',
            borderBottom: '1px solid rgba(200,155,60,0.2)',
            marginBottom: 2,
          }}>
            {EMOTES.map((e) => (
              <button
                key={e.type}
                onClick={() => handleSelectEmote(e.type)}
                title={e.label}
                style={{
                  width: 44, height: 44,
                  borderRadius: 'var(--radius-md)',
                  border: pendingEmote === e.type ? '2px solid var(--color-gold)' : '2px solid transparent',
                  background: pendingEmote === e.type ? 'rgba(200,155,60,0.25)' : 'rgba(255,255,255,0.06)',
                  cursor: cooldown ? 'not-allowed' : 'pointer',
                  opacity: cooldown ? 0.4 : 1,
                  transition: 'all 150ms ease',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transform: pendingEmote === e.type ? 'scale(1.15)' : 'scale(1)',
                  padding: 4,
                }}
              >
                <img src={e.icon} alt={e.label} style={{ width: 32, height: 32, objectFit: 'contain' }} draggable={false} />
              </button>
            ))}
          </div>

          {/* Target selection (shown when an emote is selected) */}
          {pendingEmote && (
            <div style={{
              display: 'flex', gap: 8, justifyContent: 'center',
              padding: '8px 4px',
              borderBottom: '1px solid rgba(200,155,60,0.2)',
              marginBottom: 2,
            }}>
              <span style={{ fontSize: 12, color: 'var(--color-gold)', alignSelf: 'center', fontWeight: 700 }}>
                选目标:
              </span>
              {opponents.map((opp) => (
                <button
                  key={opp.index}
                  onClick={() => handleSelectTarget(opp.index)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 'var(--radius-pill)',
                    border: '1.5px solid var(--color-gold)',
                    background: 'rgba(200,155,60,0.15)',
                    color: '#FFD96B',
                    fontSize: 13, fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 150ms ease',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(200,155,60,0.4)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(200,155,60,0.15)'; }}
                >
                  {opp.nickname || `玩家${opp.index + 1}`}
                </button>
              ))}
            </div>
          )}

          {/* Quick chat phrases */}
          <div style={{ fontSize: 11, color: 'rgba(200,155,60,0.6)', fontWeight: 600, padding: '0 4px' }}>
            快捷聊天
          </div>
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              onClick={() => handleSendChat(phrase)}
              style={{
                padding: '7px 12px',
                backgroundColor: 'rgba(255,255,255,0.08)',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                color: '#F4E8D7', fontSize: 'var(--font-size-sm)',
                fontWeight: 600, cursor: 'pointer', textAlign: 'left',
                transition: 'background 150ms ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(200,155,60,0.25)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)')}
            >
              {phrase}
            </button>
          ))}
        </div>
      )}

      <style>{`
        @keyframes panel-pop {
          0% { transform: scale(0.9) translateY(10px); opacity: 0; }
          100% { transform: scale(1) translateY(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

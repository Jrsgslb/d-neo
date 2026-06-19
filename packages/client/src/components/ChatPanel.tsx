// ---------------------------------------------------------------------------
// ChatPanel: Quick chat emotes / preset phrases (QQ斗地主 style)
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react';

const QUICK_PHRASES = [
  '快点啊!',
  '我等的花都谢了',
  '大哥别杀我',
  '稳住,我们能赢',
  '你是故意的吧',
  '厉害厉害',
  '不可能!',
  '别走!',
  '我太难了',
  '给你点颜色看看',
  '炸弹准备好了',
  '春天来了',
];

interface ChatPanelProps {
  onSend: (message: string) => void;
}

export default function ChatPanel({ onSend }: ChatPanelProps) {
  const [open, setOpen] = useState(false);

  const handleSend = useCallback(
    (msg: string) => {
      onSend(msg);
      setOpen(false);
    },
    [onSend],
  );

  return (
    <div style={{ position: 'fixed', bottom: 160, right: 16, zIndex: 35 }}>
      {/* Toggle button */}
      <button
        onClick={() => setOpen((v) => !v)}
        style={{
          width: 48,
          height: 48,
          borderRadius: 'var(--radius-round)',
          background: open
            ? 'linear-gradient(180deg, #FFD96B 0%, #EFB23C 100%)'
            : 'rgba(0,0,0,0.5)',
          border: 'none',
          color: open ? '#6B3F12' : '#fff',
          fontSize: 22,
          fontWeight: 900,
          cursor: 'pointer',
          boxShadow: '0 3px 10px rgba(0,0,0,0.35)',
          transition: 'all 200ms ease',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        title="快捷聊天"
      >
        💬
      </button>

      {/* Phrase grid */}
      {open && (
        <div
          style={{
            position: 'absolute',
            bottom: 56,
            right: 0,
            width: 260,
            maxHeight: 320,
            overflowY: 'auto',
            backgroundColor: 'rgba(30, 22, 16, 0.92)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--spacing-sm)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
            backdropFilter: 'blur(8px)',
          }}
        >
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              onClick={() => handleSend(phrase)}
              style={{
                padding: '8px 12px',
                backgroundColor: 'rgba(255,255,255,0.08)',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                color: '#F4E8D7',
                fontSize: 'var(--font-size-sm)',
                fontWeight: 600,
                cursor: 'pointer',
                textAlign: 'left',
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
    </div>
  );
}

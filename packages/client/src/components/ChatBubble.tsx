// ---------------------------------------------------------------------------
// ChatBubble: floating speech bubble that auto-fades
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';

export interface ChatMessage {
  id: number;
  playerIndex: number;
  message: string;
}

interface ChatBubbleProps {
  messages: ChatMessage[];
  myPlayerIndex: number;
}

export default function ChatBubble({ messages, myPlayerIndex }: ChatBubbleProps) {
  return (
    <>
      {messages.map((msg) => (
        <Bubble key={msg.id} msg={msg} myPlayerIndex={myPlayerIndex} />
      ))}
    </>
  );
}

function Bubble({
  msg,
  myPlayerIndex,
}: {
  msg: ChatMessage;
  myPlayerIndex: number;
}) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setVisible(false), 3500);
    return () => clearTimeout(t);
  }, []);

  if (!visible) return null;

  const offset = (msg.playerIndex - myPlayerIndex + 3) % 3;
  const pos = getPosition(offset);

  return (
    <div
      style={{
        position: 'fixed',
        ...pos,
        zIndex: 36,
        padding: '8px 16px',
        backgroundColor: 'rgba(255,255,255,0.95)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
        color: '#231913',
        fontSize: 'var(--font-size-md)',
        fontWeight: 700,
        maxWidth: 220,
        animation: 'chat-pop 0.3s ease',
        pointerEvents: 'none',
      }}
    >
      {msg.message}
      <style>{`
        @keyframes chat-pop {
          from { opacity: 0; transform: scale(0.7) translateY(8px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}

function getPosition(offset: number): React.CSSProperties {
  switch (offset) {
    case 0:
      return { bottom: 180, left: '50%', transform: 'translateX(-50%)' };
    case 1:
      return { top: '25%', left: 120 };
    case 2:
      return { top: '25%', right: 120 };
    default:
      return { bottom: 180, left: '50%', transform: 'translateX(-50%)' };
  }
}

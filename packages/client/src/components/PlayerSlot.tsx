// ---------------------------------------------------------------------------
// PlayerSlot: Opponent or self display
// ---------------------------------------------------------------------------

import type { CSSProperties } from 'react';
import type { Player } from '@ddz/shared';

interface PlayerSlotProps {
  player: Player | null;
  isLandlord: boolean;
  isCurrentTurn: boolean;
  isTrust: boolean;
  cardCount: number;
  position: 'left' | 'right' | 'bottom';
}

export default function PlayerSlot({
  player,
  isLandlord,
  isCurrentTurn,
  isTrust,
  cardCount,
  position,
}: PlayerSlotProps) {
  if (!player) {
    return (
      <div style={getSlotContainerStyle(position)}>
        <div style={EMPTY_SLOT_STYLE}>
          <span style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>
            等待中...
          </span>
        </div>
      </div>
    );
  }

  const avatarSrc = isLandlord
    ? '/assets-avatars/neo-avatar.png'
    : '/assets-avatars/bear-faction.png';

  const roleLabel = isLandlord ? '秦始皇' : '熊宝宝';

  return (
    <div style={getSlotContainerStyle(position)}>
      {/* Active turn indicator */}
      {isCurrentTurn && (
        <div
          style={{
            position: 'absolute',
            inset: -4,
            borderRadius: 'var(--radius-lg)',
            border: '2px solid var(--color-gold)',
            boxShadow: '0 0 16px rgba(200, 155, 60, 0.5), inset 0 0 8px rgba(200, 155, 60, 0.2)',
            animation: 'pulse-gold 1.5s ease-in-out infinite',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Avatar */}
      <div style={{ position: 'relative' }}>
        <img
          src={avatarSrc}
          alt={roleLabel}
          style={{
            width: position === 'bottom' ? 48 : 56,
            height: position === 'bottom' ? 48 : 56,
            borderRadius: 'var(--radius-round)',
            border: `2px solid ${isLandlord ? 'var(--color-gold)' : 'var(--color-jade)'}`,
            objectFit: 'cover',
          }}
          draggable={false}
        />
        {/* Role badge */}
        <div
          style={{
            position: 'absolute',
            bottom: -6,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '1px 6px',
            fontSize: 10,
            fontWeight: 700,
            borderRadius: 'var(--radius-sm)',
            backgroundColor: isLandlord ? 'var(--color-gold)' : 'var(--color-jade)',
            color: isLandlord ? 'var(--color-table-dark)' : 'white',
            whiteSpace: 'nowrap',
          }}
        >
          {roleLabel}
        </div>
      </div>

      {/* Player info */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: position === 'bottom' ? 'flex-start' : 'center',
          gap: 2,
          marginTop: position === 'bottom' ? 0 : 8,
        }}
      >
        <span
          style={{
            fontSize: 'var(--font-size-sm)',
            fontWeight: 600,
            color: 'var(--color-text-light)',
            maxWidth: 80,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {player.nickname}
        </span>

        {/* Card count */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: position === 'bottom' ? 0 : 4 }}>
          <CardCountBadge count={cardCount} />
        </div>

        {/* Alert: remaining 1-2 cards */}
        {cardCount > 0 && cardCount <= 2 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 3,
              padding: '2px 8px',
              backgroundColor: 'rgba(200, 40, 40, 0.8)',
              borderRadius: 'var(--radius-sm)',
              animation: 'alert-pulse 0.8s ease-in-out infinite',
              marginTop: 4,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 800, color: '#FFD96B' }}>
              {cardCount === 1 ? '剩1张!' : '剩2张'}
            </span>
          </div>
        )}

        {/* Trust mode indicator */}
        {isTrust && (
          <div style={{ fontSize: 10, color: 'var(--color-gold)', fontWeight: 600, marginTop: 2 }}>
            托管中
          </div>
        )}

        {/* Thinking dots when it's their turn (for opponents) */}
        {isCurrentTurn && position !== 'bottom' && (
          <div style={{ display: 'flex', gap: 3, marginTop: 4 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="thinking-dot" style={{ animationDelay: `${i * 0.2}s` }} />
            ))}
          </div>
        )}

        {/* AI indicator */}
        {player.isAI && (
          <div style={{ fontSize: 10, color: 'var(--color-text-secondary)', fontWeight: 500 }}>
            AI
          </div>
        )}
      </div>

      {/* Inline style for animations */}
      <style>{`
        @keyframes pulse-gold {
          0%, 100% { box-shadow: 0 0 16px rgba(200, 155, 60, 0.5), inset 0 0 8px rgba(200, 155, 60, 0.2); }
          50% { box-shadow: 0 0 24px rgba(200, 155, 60, 0.8), inset 0 0 12px rgba(200, 155, 60, 0.3); }
        }
        @keyframes alert-pulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.05); opacity: 0.85; }
        }
        @keyframes thinking-bounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
          40% { transform: translateY(-6px); opacity: 1; }
        }
        .thinking-dot {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: var(--color-gold);
          animation: thinking-bounce 1.2s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Card count badge
// ---------------------------------------------------------------------------

function CardCountBadge({ count }: { count: number }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 8px',
        backgroundColor: 'rgba(0,0,0,0.3)',
        borderRadius: 'var(--radius-sm)',
      }}
    >
      <div
        style={{
          width: 14,
          height: 18,
          backgroundColor: 'var(--color-primary-red)',
          borderRadius: 2,
          border: '1px solid rgba(255,255,255,0.3)',
        }}
      />
      <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'white' }}>
        {count}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Style helpers
// ---------------------------------------------------------------------------

function getSlotContainerStyle(position: 'left' | 'right' | 'bottom'): CSSProperties {
  const base: CSSProperties = {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: 'var(--spacing-sm)',
    minWidth: 80,
  };

  if (position === 'bottom') {
    return {
      ...base,
      flexDirection: 'row',
      gap: 'var(--spacing-sm)',
      alignItems: 'center',
    };
  }

  return base;
}

const EMPTY_SLOT_STYLE: CSSProperties = {
  width: 56,
  height: 56,
  borderRadius: 'var(--radius-round)',
  border: '2px dashed var(--color-text-secondary)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

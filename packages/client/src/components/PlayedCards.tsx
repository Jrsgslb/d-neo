// ---------------------------------------------------------------------------
// PlayedCards: Center play area showing last played cards per player
// ---------------------------------------------------------------------------

import type { CSSProperties } from 'react';
import type { PlayRecord } from '../store/game-store';
import { getHandTypeName } from '../lib/card-render';
import { HandType } from '@ddz/shared';
import Card from './Card';

interface PlayedCardsProps {
  records: PlayRecord[];
  myPlayerIndex: number;
}

// Each player's play pile sits in front of that player rather than stacked in
// the center. Keyed by offset relative to the viewer:
//   0 = me (bottom), 1 = left opponent, 2 = right opponent
const PILE_SLOT_STYLE: Record<number, CSSProperties> = {
  0: { bottom: 210, left: '50%', transform: 'translateX(-50%)' },
  1: { top: '34%', left: '15%' },
  2: { top: '34%', right: '15%' },
};

export default function PlayedCards({ records, myPlayerIndex }: PlayedCardsProps) {
  if (records.length === 0 || myPlayerIndex < 0) {
    return null;
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 'var(--z-ui)',
      }}
    >
      {records.map((record) => {
        // Place each pile in front of its player relative to the viewer.
        const offset = (((record.playerIndex - myPlayerIndex) % 3) + 3) % 3;
        return (
          <div
            key={record.playerIndex}
            style={{
              position: 'absolute',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              ...PILE_SLOT_STYLE[offset],
            }}
          >
            <PlayedCardRow record={record} />
          </div>
        );
      })}
    </div>
  );
}

function PlayedCardRow({
  record,
}: {
  record: PlayRecord;
}) {
  if (record.isPassed) {
    return (
      <div
        className="pass-fade-in"
        style={{
          padding: 'var(--spacing-xs) var(--spacing-lg)',
          backgroundColor: 'rgba(0,0,0,0.35)',
          borderRadius: 'var(--radius-md)',
          color: 'var(--color-text-light)',
          fontSize: 20,
          fontWeight: 700,
          letterSpacing: 4,
        }}
      >
        不要
        <style>{`
          @keyframes pass-pop {
            0% { transform: scale(0.5); opacity: 0; }
            70% { transform: scale(1.1); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
          }
          .pass-fade-in { animation: pass-pop 0.25s ease-out both; }
        `}</style>
      </div>
    );
  }

  const handTypeName = getHandTypeName(record.handType);
  const isBomb = record.handType === HandType.BOMB || record.handType === HandType.KING_BOMB;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
      }}
    >
      {/* Hand type label with pop animation */}
      <div
        className="hand-type-label"
        style={{
          fontSize: isBomb ? 18 : 'var(--font-size-sm)',
          fontWeight: 800,
          color: isBomb ? 'var(--color-primary-red)' : 'var(--color-gold)',
          textShadow: isBomb ? '0 0 12px rgba(139, 31, 37, 0.6)' : '0 0 6px rgba(200,155,60,0.3)',
          letterSpacing: isBomb ? 4 : 1,
        }}
      >
        {handTypeName}
      </div>

      {/* Cards row with fly-in animation */}
      <div
        style={{
          display: 'flex',
          gap: -2,
          position: 'relative',
        }}
      >
        {record.cards.map((card, idx) => (
          <div
            key={card.id}
            className="card-fly-in"
            style={{
              marginLeft: idx > 0 ? -16 : 0,
              zIndex: idx,
              animationDelay: `${idx * 30}ms`,
            }}
          >
            <Card card={card} small />
          </div>
        ))}
      </div>

      <style>{`
        @keyframes card-fly-in {
          0% { transform: translateY(40px) scale(0.7); opacity: 0; }
          60% { transform: translateY(-4px) scale(1.02); opacity: 1; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        .card-fly-in { animation: card-fly-in 0.3s ease-out both; }
        @keyframes label-pop {
          0% { transform: scale(0); opacity: 0; }
          60% { transform: scale(1.25); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .hand-type-label { animation: label-pop 0.35s ease-out both; }
      `}</style>
    </div>
  );
}

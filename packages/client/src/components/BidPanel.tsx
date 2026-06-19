// ---------------------------------------------------------------------------
// BidPanel: Bidding phase UI
// ---------------------------------------------------------------------------

import Timer from './Timer';

interface BidPanelProps {
  isMyTurn: boolean;
  currentMaxBid: number;
  timer: number;
  onBid: (value: number) => void;
}

export default function BidPanel({
  isMyTurn,
  currentMaxBid,
  timer,
  onBid,
}: BidPanelProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--spacing-lg)',
        padding: 'var(--spacing-lg)',
        backgroundColor: 'var(--color-surface-dark)',
        borderRadius: 'var(--radius-xl)',
        border: '2px solid var(--color-gold)',
        minWidth: 320,
      }}
    >
      {/* Title */}
      <div
        style={{
          fontSize: 'var(--font-size-xl)',
          fontWeight: 900,
          color: 'var(--color-gold)',
          letterSpacing: 2,
        }}
      >
        问鼎天下
      </div>

      {/* Timer */}
      <Timer seconds={timer} />

      {/* Bid buttons */}
      {isMyTurn ? (
        <div style={{ display: 'flex', gap: 'var(--spacing-md)', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            className="btn-blue"
            onClick={() => onBid(0)}
          >
            不叫
          </button>
          <button
            className="btn-gold"
            onClick={() => onBid(1)}
            disabled={currentMaxBid >= 1}
          >
            一分
          </button>
          <button
            className="btn-gold"
            onClick={() => onBid(2)}
            disabled={currentMaxBid >= 2}
          >
            二分
          </button>
          <button
            className="btn-gold"
            onClick={() => onBid(3)}
            disabled={currentMaxBid >= 3}
          >
            三分
          </button>
        </div>
      ) : (
        <div
          style={{
            color: 'var(--color-text-light)',
            fontSize: 'var(--font-size-md)',
          }}
        >
          等待其他玩家叫分...
        </div>
      )}
    </div>
  );
}

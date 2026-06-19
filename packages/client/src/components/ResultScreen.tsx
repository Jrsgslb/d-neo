// ---------------------------------------------------------------------------
// ResultScreen: Game over overlay
// ---------------------------------------------------------------------------

import type { GameOverInfo } from '../store/game-store';
import type { Player } from '@ddz/shared';
import CgVideo from './CgVideo';

interface ResultScreenProps {
  info: GameOverInfo;
  players: Player[];
  landlordIndex: number;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
  onChangeTable: () => void;
}

export default function ResultScreen({
  info,
  players,
  landlordIndex,
  onPlayAgain,
  onReturnLobby,
  onChangeTable,
}: ResultScreenProps) {
  const isLandlordWin = info.isLandlordWin;
  const winnerImage = isLandlordWin
    ? '/assets-ui/win-emperor.png'
    : '/assets-ui/lose-bears.png';
  const winnerVideo = isLandlordWin
    ? '/assets-cg/win-emperor.mp4'
    : '/assets-cg/win-bears.mp4';
  const winnerTitle = isLandlordWin ? '秦始皇 胜利!' : '熊宝宝 胜利!';

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: 'var(--color-overlay)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--spacing-lg)',
        zIndex: 'var(--z-modal)',
        animation: 'fade-in 0.5s ease',
      }}
    >
      {/* Winner CG (falls back to static image) */}
      <CgVideo
        src={winnerVideo}
        fallbackImage={winnerImage}
        autoPlay
        muted={false}
        objectFit="cover"
        style={{
          width: 320,
          height: 180,
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 4px 24px rgba(200, 155, 60, 0.4)',
          border: '2px solid rgba(200,155,60,0.5)',
        }}
      />

      {/* Winner title */}
      <div
        style={{
          fontSize: 'var(--font-size-2xl)',
          fontWeight: 900,
          color: isLandlordWin ? 'var(--color-gold)' : 'var(--color-jade)',
          textShadow: '0 2px 8px rgba(0,0,0,0.5)',
          letterSpacing: 4,
        }}
      >
        {winnerTitle}
      </div>

      {/* Spring bonus */}
      {info.isSpring && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--spacing-sm)',
            padding: 'var(--spacing-sm) var(--spacing-lg)',
            backgroundColor: 'rgba(200, 155, 60, 0.2)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-gold)',
          }}
        >
          <img
            src="/assets-vfx/spring.png"
            alt="spring"
            style={{ width: 32, height: 32 }}
            draggable={false}
          />
          <span
            style={{
              fontSize: 'var(--font-size-lg)',
              fontWeight: 700,
              color: 'var(--color-gold)',
            }}
          >
            天下一统
          </span>
        </div>
      )}

      {/* Score summary */}
      <div
        style={{
          backgroundColor: 'rgba(0,0,0,0.4)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--spacing-md) var(--spacing-xl)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--spacing-sm)',
          minWidth: 280,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-light)' }}>
          <span>倍数</span>
          <span style={{ fontWeight: 700, color: 'var(--color-gold)' }}>x{info.multiplier}</span>
        </div>
        {players.map((p, i) => (
          <div
            key={p.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              color: 'var(--color-text-light)',
              fontSize: 'var(--font-size-sm)',
            }}
          >
            <span>
              {p.nickname}
              {i === landlordIndex ? ' (秦始皇)' : ' (熊宝宝)'}
            </span>
            <span
              style={{
                fontWeight: 700,
                color:
                  (i === landlordIndex) === isLandlordWin
                    ? 'var(--color-jade)'
                    : 'var(--color-primary-red)',
              }}
            >
              {(i === landlordIndex) === isLandlordWin ? '+' : '-'}
              {i === landlordIndex ? info.multiplier * 2 : info.multiplier}
            </span>
          </div>
        ))}
      </div>

      {/* Buttons */}
      <div style={{ display: 'flex', gap: 'var(--spacing-md)', marginTop: 'var(--spacing-md)', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button className="btn-outline" onClick={onReturnLobby} style={{ color: 'var(--color-text-light)' }}>
          返回大厅
        </button>
        <button className="btn-blue" onClick={onChangeTable}>
          换桌
        </button>
        <button className="btn-gold" onClick={onPlayAgain}>
          再来一局
        </button>
      </div>

      <style>{`
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
    </div>
  );
}

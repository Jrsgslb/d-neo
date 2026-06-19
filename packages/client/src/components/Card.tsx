// ---------------------------------------------------------------------------
// Card Component: Q版 poker card with image-based suit symbols
// Corner index is top-left + left-aligned so it stays visible when cards fan.
// ---------------------------------------------------------------------------

import type { Card as CardType, Suit } from '@ddz/shared';
import { getSuitSymbol, getRankDisplay, getCardColor, isJoker } from '../lib/card-render';

const SUIT_IMAGE: Record<Suit, string> = {
  spade: '/assets-cards/suit-spade.png',
  heart: '/assets-cards/suit-heart.png',
  diamond: '/assets-cards/suit-diamond.png',
  club: '/assets-cards/suit-club.png',
  joker: '',
};

interface CardProps {
  card: CardType;
  selected?: boolean;
  faceDown?: boolean;
  onClick?: () => void;
  small?: boolean;
  className?: string;
}

export default function Card({
  card,
  selected = false,
  faceDown = false,
  onClick,
  small = false,
  className = '',
}: CardProps) {
  const width = small ? 50 : 76;
  const height = small ? 70 : 106;

  if (faceDown) {
    return (
      <div
        className={`card card-back ${className}`}
        style={{
          width,
          height,
          borderRadius: small ? 7 : 10,
          overflow: 'hidden',
          flexShrink: 0,
          boxShadow: '0 2px 6px var(--color-card-shadow)',
        }}
      >
        <img
          src="/assets-ui/card-back.png"
          alt="card back"
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          draggable={false}
        />
      </div>
    );
  }

  const color = getCardColor(card);
  const isJokerCard = isJoker(card);

  return (
    <div
      className={`card ${selected ? 'card-selected' : ''} ${className}`}
      onClick={onClick}
      style={{
        width,
        height,
        background: 'linear-gradient(160deg, #FFFFFF 0%, #FFFDF6 55%, #FBF3E2 100%)',
        border: selected ? '2.5px solid var(--color-gold)' : '1px solid var(--color-card-border)',
        borderRadius: small ? 7 : 10,
        boxShadow: selected
          ? '0 -2px 14px var(--color-card-selected), 0 6px 14px var(--color-card-shadow)'
          : '0 2px 6px var(--color-card-shadow)',
        cursor: onClick ? 'pointer' : 'default',
        transform: selected ? 'translateY(-22px)' : 'translateY(0)',
        transition: 'transform 150ms ease, box-shadow 150ms ease, border 150ms ease',
        animation: selected ? 'card-bounce 150ms ease' : undefined,
        position: 'relative',
        overflow: 'hidden',
        userSelect: 'none',
        flexShrink: 0,
      }}
    >
      {isJokerCard ? (
        <JokerContent card={card} small={small} />
      ) : (
        <NormalContent card={card} color={color} small={small} />
      )}
      <style>{`
        @keyframes card-bounce {
          0% { transform: translateY(0) scale(1); }
          40% { transform: translateY(-24px) scale(1.06); }
          100% { transform: translateY(-22px) scale(1); }
        }
        .card:not(.card-selected):hover {
          box-shadow: 0 2px 12px rgba(200,155,60,0.3), 0 2px 6px var(--color-card-shadow) !important;
          transform: translateY(-3px) !important;
        }
      `}</style>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Normal card: rank + suit image
// ---------------------------------------------------------------------------

const FACE_CARD_IMAGE: Record<string, string> = {
  J: '/assets-cards/general-j.png',
  Q: '/assets-cards/general-q.png',
  K: '/assets-cards/general-k.png',
};

function NormalContent({
  card,
  color,
  small,
}: {
  card: CardType;
  color: string;
  small: boolean;
}) {
  const rankText = getRankDisplay(card.rank);
  const suitText = getSuitSymbol(card.suit);
  const suitImg = SUIT_IMAGE[card.suit];
  const rankFont = small ? 15 : 22;
  const suitFont = small ? 11 : 16;
  const centerSize = small ? 24 : 38;
  const faceImg = FACE_CARD_IMAGE[card.rank];
  const faceSize = small ? 38 : 62;

  return (
    <>
      {/* Top-left corner index */}
      <div
        style={{
          position: 'absolute',
          top: small ? 2 : 4,
          left: small ? 4 : 6,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          lineHeight: 0.95,
          zIndex: 2,
        }}
      >
        <span style={{ fontSize: rankFont, fontWeight: 900, color, letterSpacing: -1 }}>
          {rankText}
        </span>
        <span style={{ fontSize: suitFont, color, marginTop: 1 }}>{suitText}</span>
      </div>

      {/* Center: face card character OR suit image */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingLeft: small ? 6 : 10,
        }}
      >
        {faceImg ? (
          <img
            src={faceImg}
            alt={rankText}
            style={{ width: faceSize, height: faceSize, objectFit: 'contain' }}
            draggable={false}
          />
        ) : suitImg ? (
          <img
            src={suitImg}
            alt={suitText}
            style={{ width: centerSize, height: centerSize, objectFit: 'contain' }}
            draggable={false}
          />
        ) : (
          <span style={{ fontSize: centerSize, color, opacity: 0.9 }}>{suitText}</span>
        )}
      </div>

      {/* Bottom-right corner (mirrored) */}
      <div
        style={{
          position: 'absolute',
          bottom: small ? 2 : 4,
          right: small ? 4 : 6,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          lineHeight: 0.95,
          transform: 'rotate(180deg)',
        }}
      >
        <span style={{ fontSize: rankFont, fontWeight: 900, color, letterSpacing: -1 }}>
          {rankText}
        </span>
        <span style={{ fontSize: suitFont, color, marginTop: 1 }}>{suitText}</span>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Joker card: cute joker character image
// ---------------------------------------------------------------------------

function JokerContent({
  card,
  small,
}: {
  card: CardType;
  small: boolean;
}) {
  const isRed = card.rank === 'Red';
  const mainColor = isRed ? 'var(--color-card-red)' : 'var(--color-card-black)';
  const jokerImg = isRed ? '/assets-cards/joker-red.png' : '/assets-cards/joker-black.png';
  const labelFont = small ? 11 : 15;
  const imgSize = small ? 36 : 58;

  return (
    <>
      {/* Top-left label */}
      <div
        style={{
          position: 'absolute',
          top: small ? 2 : 4,
          left: small ? 4 : 6,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          lineHeight: 1,
          color: mainColor,
          fontWeight: 900,
        }}
      >
        <span style={{ fontSize: labelFont }}>{isRed ? '大' : '小'}</span>
        <span style={{ fontSize: labelFont }}>王</span>
      </div>

      {/* Center joker image */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingLeft: small ? 4 : 8,
          paddingTop: small ? 4 : 6,
        }}
      >
        <img
          src={jokerImg}
          alt={isRed ? '大王' : '小王'}
          style={{ width: imgSize, height: imgSize, objectFit: 'contain' }}
          draggable={false}
        />
      </div>

      {/* Bottom-right label (mirrored) */}
      <div
        style={{
          position: 'absolute',
          bottom: small ? 2 : 4,
          right: small ? 4 : 6,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          lineHeight: 1,
          color: mainColor,
          fontWeight: 900,
          transform: 'rotate(180deg)',
        }}
      >
        <span style={{ fontSize: labelFont }}>{isRed ? '大' : '小'}</span>
        <span style={{ fontSize: labelFont }}>王</span>
      </div>
    </>
  );
}

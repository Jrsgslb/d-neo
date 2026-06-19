// ---------------------------------------------------------------------------
// Table: Full viewport game table with 3 player positions
// ---------------------------------------------------------------------------

import type { ReactNode } from 'react';

interface TableProps {
  topArea?: ReactNode;       // Center play area / bid panel
  bottomArea?: ReactNode;    // My hand + action bar
  leftPlayer?: ReactNode;    // Left opponent
  rightPlayer?: ReactNode;   // Right opponent
  bottomPlayer?: ReactNode;  // My player info
  overlay?: ReactNode;       // Full screen overlay (result, VFX)
}

export default function Table({
  topArea,
  bottomArea,
  leftPlayer,
  rightPlayer,
  bottomPlayer,
  overlay,
}: TableProps) {
  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        position: 'relative',
        overflow: 'hidden',
        backgroundImage: 'url(/assets-ui/table-bg.png)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundColor: 'var(--color-table-dark)',
      }}
    >
      {/* Soft green-felt glow for a relaxed card-table feel */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 70% 55% at 50% 42%, rgba(58, 133, 112, 0.55) 0%, rgba(46, 107, 90, 0.32) 38%, rgba(35, 25, 19, 0.45) 100%)',
          zIndex: 0,
        }}
      />

      {/* Left opponent slot */}
      <div
        style={{
          position: 'absolute',
          top: '15%',
          left: 20,
          zIndex: 'var(--z-ui)',
        }}
      >
        {leftPlayer}
      </div>

      {/* Right opponent slot */}
      <div
        style={{
          position: 'absolute',
          top: '15%',
          right: 20,
          zIndex: 'var(--z-ui)',
        }}
      >
        {rightPlayer}
      </div>

      {/* Center play area */}
      <div
        style={{
          position: 'absolute',
          top: '20%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '60%',
          maxWidth: 700,
          minHeight: 180,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 'var(--z-ui)',
        }}
      >
        {topArea}
      </div>

      {/* Bottom player info */}
      <div
        style={{
          position: 'absolute',
          bottom: 160,
          left: 20,
          zIndex: 'var(--z-ui)',
        }}
      >
        {bottomPlayer}
      </div>

      {/* Bottom area: hand + action bar */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 'var(--z-cards)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
          paddingBottom: 12,
        }}
      >
        {bottomArea}
      </div>

      {/* Overlay layer */}
      {overlay && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 'var(--z-overlay)',
          }}
        >
          {overlay}
        </div>
      )}
    </div>
  );
}

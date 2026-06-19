// ---------------------------------------------------------------------------
// VFX: Special effect overlays (bomb, king bomb, spring)
// ---------------------------------------------------------------------------

import { useEffect } from 'react';
import type { VFXEffect } from '../store/game-store';
import { useGameStore } from '../store/game-store';

interface VFXProps {
  effects: VFXEffect[];
}

export default function VFX({ effects }: VFXProps) {
  if (effects.length === 0) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 'var(--z-vfx)',
      }}
    >
      {effects.map((effect) => (
        <VFXItem key={effect.id} effect={effect} />
      ))}
    </div>
  );
}

function VFXItem({ effect }: { effect: VFXEffect }) {
  const removeVFX = useGameStore((s) => s.removeVFX);

  useEffect(() => {
    // Screen shake for bomb effects
    if (effect.type === 'bomb' || effect.type === 'kingBomb') {
      document.body.style.animation = 'screen-shake 0.4s ease-out';
      setTimeout(() => { document.body.style.animation = ''; }, 500);
    }

    const timer = setTimeout(() => {
      removeVFX(effect.id);
    }, 1500);
    return () => clearTimeout(timer);
  }, [effect.id, effect.type, removeVFX]);

  const config = VFX_CONFIG[effect.type];

  return (
    <div
      style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        animation: `${config.animation} 1.5s ease-out forwards`,
      }}
    >
      {config.videoSrc ? (
        <video
          src={config.videoSrc}
          autoPlay
          muted
          playsInline
          poster={config.imageSrc}
          style={{
            width: config.imageSize * 1.6,
            height: config.imageSize * 1.6,
            objectFit: 'contain',
            filter: 'drop-shadow(0 0 20px rgba(255, 200, 50, 0.6))',
          }}
        />
      ) : (
        <img
          src={config.imageSrc}
          alt={config.label}
          style={{
            width: config.imageSize,
            height: config.imageSize,
            objectFit: 'contain',
            filter: 'drop-shadow(0 0 20px rgba(255, 200, 50, 0.6))',
          }}
          draggable={false}
        />
      )}
      <div
        style={{
          fontSize: 'var(--font-size-2xl)',
          fontWeight: 900,
          color: config.labelColor,
          textShadow: '0 0 16px rgba(0,0,0,0.5)',
          letterSpacing: 4,
        }}
      >
        {config.label}
      </div>

      <style>{`
        @keyframes vfx-bomb {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
          20% { opacity: 1; transform: translate(-50%, -50%) scale(1.2); }
          40% { transform: translate(-50%, -50%) scale(0.95); }
          60% { transform: translate(-50%, -50%) scale(1.05); }
          80% { transform: translate(-50%, -50%) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(0.8); }
        }
        @keyframes vfx-king-bomb {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2) rotate(-10deg); }
          15% { opacity: 1; transform: translate(-50%, -50%) scale(1.4) rotate(5deg); }
          30% { transform: translate(-50%, -50%) scale(0.9) rotate(-3deg); }
          50% { transform: translate(-50%, -50%) scale(1.1) rotate(2deg); }
          70% { transform: translate(-50%, -50%) scale(1) rotate(0deg); }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(0.7) rotate(0deg); }
        }
        @keyframes vfx-spring {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.5); }
          30% { opacity: 1; transform: translate(-50%, -50%) scale(1.2); }
          60% { transform: translate(-50%, -50%) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -50%) scale(1.3); }
        }
        @keyframes screen-shake {
          0%, 100% { transform: translateX(0); }
          10% { transform: translateX(-5px); }
          20% { transform: translateX(5px); }
          30% { transform: translateX(-4px); }
          40% { transform: translateX(4px); }
          50% { transform: translateX(-2px); }
          60% { transform: translateX(2px); }
          70% { transform: translateX(-1px); }
          80% { transform: translateX(1px); }
        }
      `}</style>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

interface VFXConfig {
  imageSrc: string;
  videoSrc?: string;
  imageSize: number;
  label: string;
  labelColor: string;
  animation: string;
}

const VFX_CONFIG: Record<VFXEffect['type'], VFXConfig> = {
  bomb: {
    imageSrc: '/assets-vfx/bomb.png',
    videoSrc: '/assets-cg/bomb.mp4',
    imageSize: 120,
    label: '炸弹',
    labelColor: 'var(--color-primary-red)',
    animation: 'vfx-bomb',
  },
  kingBomb: {
    imageSrc: '/assets-vfx/king-bomb.png',
    videoSrc: '/assets-cg/kingbomb.mp4',
    imageSize: 160,
    label: '王炸',
    labelColor: 'var(--color-gold)',
    animation: 'vfx-king-bomb',
  },
  spring: {
    imageSrc: '/assets-vfx/spring.png',
    imageSize: 140,
    label: '天下一统',
    labelColor: 'var(--color-gold)',
    animation: 'vfx-spring',
  },
};

// ---------------------------------------------------------------------------
// PhaseBanner: Brief announcement banner for phase transitions
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';

interface PhaseBannerProps {
  text: string;
  color?: string;
  duration?: number;
}

export default function PhaseBanner({ text, color = 'var(--color-gold)', duration = 1200 }: PhaseBannerProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), duration);
    return () => clearTimeout(timer);
  }, [duration]);

  if (!visible) return null;

  return (
    <div style={{
      position: 'fixed',
      top: '40%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      zIndex: 55,
      pointerEvents: 'none',
    }}>
      <div className="phase-banner-text" style={{
        fontSize: 36,
        fontWeight: 900,
        color,
        textShadow: `0 0 20px ${color}, 0 2px 0 rgba(0,0,0,0.3)`,
        letterSpacing: 8,
        whiteSpace: 'nowrap',
      }}>
        {text}
      </div>

      <style>{`
        @keyframes banner-in {
          0% { transform: scale(0.3) translateY(20px); opacity: 0; }
          40% { transform: scale(1.15) translateY(-5px); opacity: 1; }
          60% { transform: scale(1) translateY(0); opacity: 1; }
          100% { transform: scale(0.9) translateY(-10px); opacity: 0; }
        }
        .phase-banner-text {
          animation: banner-in ${duration}ms ease-out forwards;
        }
      `}</style>
    </div>
  );
}

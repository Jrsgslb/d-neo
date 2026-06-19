// ---------------------------------------------------------------------------
// EmoteAnimation: Flying projectile + impact effect for interactive emotes
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';
import type { EmoteAnim } from '../store/game-store';
import { useGameStore } from '../store/game-store';

interface EmoteAnimationProps {
  animations: EmoteAnim[];
}

export default function EmoteAnimation({ animations }: EmoteAnimationProps) {
  if (animations.length === 0) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 45 }}>
      {animations.map((anim) => (
        <EmoteItem key={anim.id} anim={anim} />
      ))}
    </div>
  );
}

// Player offset → screen position (approximate)
function getPosition(offset: number): { x: string; y: string } {
  switch (offset) {
    case 0: return { x: '50%', y: '75%' };  // bottom (me)
    case 1: return { x: '12%', y: '22%' };  // left opponent
    case 2: return { x: '88%', y: '22%' };  // right opponent
    default: return { x: '50%', y: '50%' };
  }
}

const EMOTE_CONFIG: Record<string, {
  img: string;
  impactImg: string;
  impactColor: string;
  flightDuration: number;
  impactDuration: number;
  shake: boolean;
}> = {
  egg:    { img: '/assets-emotes/egg.png',    impactImg: '/assets-emotes/egg-splat.png',    impactColor: 'rgba(255,220,80,0.6)',  flightDuration: 600,  impactDuration: 800,  shake: true },
  water:  { img: '/assets-emotes/water.png',  impactImg: '/assets-emotes/water-splash.png', impactColor: 'rgba(100,180,255,0.5)', flightDuration: 500,  impactDuration: 700,  shake: false },
  tomato: { img: '/assets-emotes/tomato.png', impactImg: '/assets-emotes/tomato-splat.png', impactColor: 'rgba(220,50,50,0.5)',   flightDuration: 600,  impactDuration: 800,  shake: true },
  flower: { img: '/assets-emotes/flower.png', impactImg: '/assets-emotes/flower-petals.png',impactColor: 'rgba(255,150,200,0.5)', flightDuration: 900,  impactDuration: 1000, shake: false },
  slap:   { img: '/assets-emotes/slap.png',   impactImg: '/assets-emotes/slap-mark.png',   impactColor: 'rgba(255,80,80,0.5)',   flightDuration: 300,  impactDuration: 600,  shake: true },
};

function EmoteItem({ anim }: { anim: EmoteAnim }) {
  const removeEmote = useGameStore((s) => s.removeEmote);
  const [phase, setPhase] = useState<'flying' | 'impact'>('flying');

  const config = EMOTE_CONFIG[anim.emoteType] || EMOTE_CONFIG.egg;
  const from = getPosition(anim.fromOffset);
  const to = getPosition(anim.targetOffset);

  useEffect(() => {
    const flyTimer = setTimeout(() => setPhase('impact'), config.flightDuration);
    const removeTimer = setTimeout(
      () => removeEmote(anim.id),
      config.flightDuration + config.impactDuration,
    );
    return () => { clearTimeout(flyTimer); clearTimeout(removeTimer); };
  }, [anim.id, config.flightDuration, config.impactDuration, removeEmote]);

  // Apply shake on impact
  useEffect(() => {
    if (phase === 'impact' && config.shake) {
      document.body.style.animation = 'screen-shake 0.3s ease-out';
      setTimeout(() => { document.body.style.animation = ''; }, 400);
    }
  }, [phase, config.shake]);

  const keyName = `emote-fly-${anim.id}`;

  if (phase === 'flying') {
    return (
      <>
        <style>{`
          @keyframes ${keyName} {
            0% { left: ${from.x}; top: ${from.y}; transform: translate(-50%,-50%) scale(1) rotate(0deg); opacity: 1; }
            50% { transform: translate(-50%,-50%) scale(1.3) rotate(180deg); opacity: 1; }
            100% { left: ${to.x}; top: ${to.y}; transform: translate(-50%,-50%) scale(0.9) rotate(360deg); opacity: 1; }
          }
        `}</style>
        <img
          src={config.img}
          alt=""
          draggable={false}
          style={{
            position: 'fixed',
            left: from.x, top: from.y,
            width: 64, height: 64, objectFit: 'contain',
            animation: `${keyName} ${config.flightDuration}ms cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards`,
            zIndex: 46,
            filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.3))',
          }}
        />
      </>
    );
  }

  // Impact phase
  return (
    <>
      <style>{`
        @keyframes emote-impact-${anim.id} {
          0% { transform: translate(-50%,-50%) scale(0.3); opacity: 1; }
          40% { transform: translate(-50%,-50%) scale(1.5); opacity: 0.9; }
          100% { transform: translate(-50%,-50%) scale(2); opacity: 0; }
        }
        @keyframes emote-impact-emoji-${anim.id} {
          0% { transform: translate(-50%,-50%) scale(0.5); opacity: 1; }
          30% { transform: translate(-50%,-50%) scale(1.8); opacity: 1; }
          100% { transform: translate(-50%,-50%) scale(2.5); opacity: 0; }
        }
      `}</style>
      {/* Impact burst background */}
      <div style={{
        position: 'fixed',
        left: to.x, top: to.y,
        width: 120, height: 120,
        borderRadius: '50%',
        background: `radial-gradient(circle, ${config.impactColor} 0%, transparent 70%)`,
        animation: `emote-impact-${anim.id} ${config.impactDuration}ms ease-out forwards`,
        zIndex: 46,
      }} />
      {/* Impact image */}
      <img
        src={config.impactImg}
        alt=""
        draggable={false}
        style={{
          position: 'fixed',
          left: to.x, top: to.y,
          width: 96, height: 96, objectFit: 'contain',
          animation: `emote-impact-emoji-${anim.id} ${config.impactDuration}ms ease-out forwards`,
          zIndex: 47,
        }}
      />
      {/* Splat particles */}
      {config.shake && (
        <>
          {[0, 1, 2, 3, 4].map((i) => (
            <SplatParticle key={i} x={to.x} y={to.y} index={i} color={config.impactColor} duration={config.impactDuration} />
          ))}
        </>
      )}
    </>
  );
}

function SplatParticle({ x, y, index, color, duration }: { x: string; y: string; index: number; color: string; duration: number }) {
  const angle = (index / 5) * 360 + Math.random() * 30;
  const dist = 40 + Math.random() * 40;
  const dx = Math.cos(angle * Math.PI / 180) * dist;
  const dy = Math.sin(angle * Math.PI / 180) * dist;
  const name = `splat-p-${index}-${Date.now()}`;
  return (
    <>
      <style>{`
        @keyframes ${name} {
          0% { transform: translate(-50%,-50%) translate(0,0) scale(1); opacity: 0.8; }
          100% { transform: translate(-50%,-50%) translate(${dx}px,${dy}px) scale(0.3); opacity: 0; }
        }
      `}</style>
      <div style={{
        position: 'fixed',
        left: x, top: y,
        width: 10, height: 10,
        borderRadius: '50%',
        background: color,
        animation: `${name} ${duration * 0.8}ms ease-out forwards`,
        zIndex: 46,
      }} />
    </>
  );
}

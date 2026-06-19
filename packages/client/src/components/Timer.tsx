// ---------------------------------------------------------------------------
// Timer: Countdown timer display with low-time warning
// ---------------------------------------------------------------------------

interface TimerProps {
  seconds: number;
  maxSeconds?: number;
}

export default function Timer({ seconds, maxSeconds = 30 }: TimerProps) {
  const isLow = seconds <= 5;
  const isCritical = seconds <= 3;
  const progress = Math.max(0, Math.min(1, seconds / maxSeconds));

  const size = 52;
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - progress);

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Critical red glow */}
      {isCritical && (
        <div className="timer-critical-glow" style={{
          position: 'absolute',
          inset: -8,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(200,40,40,0.3) 0%, transparent 70%)',
        }} />
      )}

      <svg
        width={size}
        height={size}
        style={{ position: 'absolute', transform: 'rotate(-90deg)' }}
      >
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none"
          stroke={isLow ? 'var(--color-primary-red)' : 'var(--color-gold)'}
          strokeWidth={isCritical ? 5 : strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s ease' }}
        />
      </svg>

      <span
        style={{
          fontSize: isCritical ? 22 : 'var(--font-size-lg)',
          fontWeight: 900,
          color: isLow ? 'var(--color-primary-red)' : 'var(--color-text-light)',
          animation: isLow ? 'timer-pulse 1s ease-in-out infinite' : 'none',
          zIndex: 1,
        }}
      >
        {seconds}
      </span>

      <style>{`
        @keyframes timer-pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.15); }
        }
        @keyframes critical-glow {
          0%, 100% { opacity: 0.4; }
          50% { opacity: 1; }
        }
        .timer-critical-glow {
          animation: critical-glow 0.8s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}

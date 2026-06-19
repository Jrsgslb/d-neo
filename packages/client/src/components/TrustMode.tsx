// ---------------------------------------------------------------------------
// TrustMode: Floating indicator when trust (auto-play) mode is active
// ---------------------------------------------------------------------------

interface TrustModeProps {
  onDisable: () => void;
}

export default function TrustMode({ onDisable }: TrustModeProps) {
  return (
    <div
      onClick={onDisable}
      style={{
        position: 'fixed',
        top: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        padding: 'var(--spacing-xs) var(--spacing-lg)',
        backgroundColor: 'rgba(200, 155, 60, 0.9)',
        color: 'var(--color-table-dark)',
        borderRadius: 'var(--radius-lg)',
        fontSize: 'var(--font-size-sm)',
        fontWeight: 700,
        cursor: 'pointer',
        zIndex: 'var(--z-panel)',
        boxShadow: '0 2px 12px rgba(200, 155, 60, 0.4)',
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--spacing-sm)',
        userSelect: 'none',
        transition: 'all var(--transition-fast)',
      }}
    >
      <span style={{ animation: 'blink 1.5s ease-in-out infinite' }}>
        托管中
      </span>
      <span style={{ fontSize: 'var(--font-size-xs)', opacity: 0.7 }}>
        (点击取消)
      </span>

      <style>{`
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}

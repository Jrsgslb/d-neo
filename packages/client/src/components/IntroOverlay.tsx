// ---------------------------------------------------------------------------
// IntroOverlay: One-time opening CG, plays on first app load per session
// ---------------------------------------------------------------------------

import { useState, useRef } from 'react';
import CgVideo from './CgVideo';

const SESSION_KEY = 'ddz-intro-shown';

export default function IntroOverlay() {
  const [show, setShow] = useState(() => !sessionStorage.getItem(SESSION_KEY));
  const dismissedRef = useRef(false);

  const dismiss = () => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    sessionStorage.setItem(SESSION_KEY, '1');
    setShow(false);
  };

  if (!show) return null;

  return (
    <div
      onClick={dismiss}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        background: '#000',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
      }}
    >
      <CgVideo
        src="/assets-cg/intro.mp4"
        autoPlay
        muted={false}
        loop={false}
        onEnded={dismiss}
        objectFit="cover"
        style={{ width: '100%', height: '100%' }}
      />
      {/* Skip button */}
      <button
        onClick={(e) => { e.stopPropagation(); dismiss(); }}
        style={{
          position: 'absolute',
          bottom: 32,
          right: 32,
          padding: '8px 20px',
          fontSize: 14,
          fontWeight: 700,
          background: 'rgba(0,0,0,0.5)',
          color: 'rgba(255,255,255,0.9)',
          border: '1px solid rgba(255,255,255,0.3)',
          borderRadius: 999,
          cursor: 'pointer',
        }}
      >
        跳过
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CgVideo: Reusable CG video player with graceful fallback to static image
// ---------------------------------------------------------------------------

import { useState, useRef, useEffect } from 'react';
import type { CSSProperties } from 'react';

interface CgVideoProps {
  src: string;
  fallbackImage?: string;
  loop?: boolean;
  muted?: boolean;
  autoPlay?: boolean;
  style?: CSSProperties;
  onEnded?: () => void;
  objectFit?: 'cover' | 'contain';
}

export default function CgVideo({
  src,
  fallbackImage,
  loop = false,
  muted = true,
  autoPlay = true,
  style,
  onEnded,
  objectFit = 'cover',
}: CgVideoProps) {
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (v && autoPlay) {
      v.play().catch(() => {});
    }
  }, [autoPlay, src]);

  if (failed) {
    if (fallbackImage) {
      return (
        <img
          src={fallbackImage}
          alt=""
          style={{ ...style, objectFit }}
          draggable={false}
        />
      );
    }
    return null;
  }

  return (
    <video
      ref={videoRef}
      src={src}
      loop={loop}
      muted={muted}
      autoPlay={autoPlay}
      playsInline
      onEnded={onEnded}
      onError={() => setFailed(true)}
      style={{ ...style, objectFit }}
    />
  );
}

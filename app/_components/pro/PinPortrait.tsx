'use client';
import { useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import { SITE } from '@/config/site.config';
import { mountPortrait } from '@/lib/pins/portrait';

/**
 * The pin portrait, which opens the page together with the headline. Without
 * WebGL a still of the same portrait takes its place.
 */
export default function PinPortrait() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  preload('/pins/rob.webp', { as: 'image', fetchPriority: 'high' });

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    let gone = false;
    let release = () => {};
    // Two drawings must never share this canvas, not even for a moment.
    Promise.resolve()
      .then(() => (gone ? null : mountPortrait(node)))
      .then((dispose) => {
        if (!dispose) return;
        release = dispose;
        if (gone) release();
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      release();
    };
  }, []);

  const label = `Portrait of ${SITE.legalName}, smiling, made of thousands of small square pins`;
  return (
    <div className="pin-portrait">
      {failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- only fetched when there is no WebGL
        <img src="/pins/rob-still.webp" alt={label} />
      ) : (
        <canvas ref={canvas} role="img" aria-label={label} className="touch-pan-y" />
      )}
    </div>
  );
}

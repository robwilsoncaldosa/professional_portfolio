'use client';
import { useEffect, useRef, useState } from 'react';
import { SITE } from '@/config/site.config';

/**
 * The pin portrait. It is drawn after the words are on screen, so they never
 * wait for it. Without WebGL a still of the same portrait takes its place.
 */
export default function PinPortrait() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    let gone = false;
    let release = () => {};
    import('@/lib/pins/portrait')
      // Two drawings must never share this canvas, not even for a moment.
      .then(({ mountPortrait }) => (gone ? null : mountPortrait(node)))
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
        <canvas ref={canvas} role="img" aria-label={label} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}

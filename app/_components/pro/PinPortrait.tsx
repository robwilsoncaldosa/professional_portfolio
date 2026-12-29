'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * The pin portrait. three.js is loaded after the text is on screen, so the
 * words never wait for the picture. If WebGL is missing, a still of the same
 * portrait stays in place.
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
      // Two renderers must never share this canvas, not even for a moment.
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

  return (
    <div className="absolute inset-x-0 top-[var(--header)] h-[clamp(14rem,34svh,30rem)] side:inset-y-0 side:left-auto side:right-0 side:top-0 side:h-full side:w-[54%]">
      {failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- decorative still, only used without WebGL
        <img src="/hero/relief-still.webp" alt="" className="absolute bottom-0 right-0 h-full w-full object-contain object-bottom" />
      ) : (
        <canvas
          ref={canvas}
          role="img"
          aria-label="Portrait of Rob Caldosa made of thousands of square pins. It is rough until the pointer comes near, then it sharpens."
          className="absolute inset-0 h-full w-full"
        />
      )}
    </div>
  );
}

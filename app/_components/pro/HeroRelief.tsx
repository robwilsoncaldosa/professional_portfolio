'use client';
import { useEffect, useRef, useState } from 'react';
import { THEME_EVENT } from '@/config/themes.config';

/**
 * The pin portrait. three.js is loaded after the text is on screen, so the
 * words never wait for the picture. If WebGL is missing, a still of the same
 * relief stays in place.
 */
export default function HeroRelief() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    let gone = false;
    let release = () => {};
    const colours = () => {
      const { style } = document.documentElement;
      const computed = getComputedStyle(document.documentElement);
      // Inline values are the destination; computed ones may be mid-fade.
      return {
        field: style.getPropertyValue('--field') || toHex(computed.getPropertyValue('--field')),
        ink: style.getPropertyValue('--ink') || toHex(computed.getPropertyValue('--ink')),
      };
    };
    import('@/lib/hero/relief')
      .then(({ mountRelief }) =>
        // Two renderers must never share this canvas, not even for a moment.
        gone ? null : mountRelief(node, { ...colours(), still: window.matchMedia('(prefers-reduced-motion: reduce)').matches })
      )
      .then((relief) => {
        if (!relief) return;
        const onTheme = () => {
          const { field, ink } = colours();
          relief.setTheme(field, ink);
        };
        window.addEventListener(THEME_EVENT, onTheme);
        release = () => {
          window.removeEventListener(THEME_EVENT, onTheme);
          relief.dispose();
        };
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
    <div className="absolute inset-x-0 top-[var(--header)] h-[clamp(14rem,32svh,30rem)] side:inset-y-0 side:left-auto side:right-0 side:top-0 side:h-full side:w-[54%]">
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

function toHex(color: string) {
  const value = color.trim();
  if (value.startsWith('#')) return value;
  const channels = value.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [255, 92, 26];
  return `#${channels.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

'use client';
import Image from 'next/image';
import { useEffect, useRef } from 'react';
import photo from '@/public/personal/rob.webp';

/**
 * The photo as it was taken. Around him it keeps its own dark studio wall, so
 * not a hair is cut; further out it fades into the field, where a coloured
 * light leans towards the pointer.
 */
export default function Portrait() {
  const field = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = field.current;
    if (!node || !window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const rest = { x: 0.5, y: 0.5 };
    const now = { ...rest };
    let goal = rest;
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      const ease = 1 - Math.exp(-Math.min(0.05, (time - last) / 1000) * 4);
      last = time;
      now.x += (goal.x - now.x) * ease;
      now.y += (goal.y - now.y) * ease;
      node.style.setProperty('--x', now.x.toFixed(4));
      node.style.setProperty('--y', now.y.toFixed(4));
      frame = Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) > 0.0008 ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const onMove = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect();
      if (rect.bottom < 0) return;
      goal = { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
      wake();
    };
    const onLeave = () => {
      goal = rest;
      wake();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div ref={field} className="field relative h-[calc(min(47svh,28rem)+var(--header))] overflow-hidden side:absolute side:inset-y-0 side:left-[var(--split)] side:right-0 side:h-auto">
      <div aria-hidden className="field-light" />
      <Image
        src={photo}
        alt="Rob Caldosa, smiling, in a grey shirt"
        priority
        sizes="(orientation: landscape) and (min-width: 700px) 60vw, 110vw"
        className="field-photo"
      />
    </div>
  );
}

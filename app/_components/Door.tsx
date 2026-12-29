'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { glyphRevealKeyframes, prefersReducedMotion } from '@/lib/glyph-reveal';
import { PERSONAL_SYMBOLS, PLUS } from '@/lib/symbol-morph';
import { DOOR_EVENT, type DoorDetail } from './DoorLink';

const GROW_MS = 760;
/** How far the red rim runs ahead of the cover. */
const RIM_MS = 60;

/** The passage between Professional and After Hours: a glyph grows over one side and the other is behind it. */
export default function Door() {
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const [cover, setCover] = useState('#000');

  useEffect(() => {
    const open = (event: Event) => {
      if (prefersReducedMotion()) return;
      event.preventDefault();
      const { to, x, y } = (event as CustomEvent<DoorDetail>).detail;
      const node = root.current;
      if (!node || node.dataset.busy) return;
      node.dataset.busy = '1';
      setCover(to === 'after-hours' ? '#000' : 'var(--field)');
      const glyph = to === 'after-hours' ? PERSONAL_SYMBOLS[Math.floor(Math.random() * PERSONAL_SYMBOLS.length)] : PLUS;
      const href = to === 'after-hours' ? '/after-hours' : '/';
      router.prefetch(href);
      const keyframes = glyphRevealKeyframes(glyph, x, y);
      const [rim, sheet] = [...node.children].map((layer, i) =>
        layer.animate(keyframes, { duration: GROW_MS, delay: i * RIM_MS, easing: 'linear', fill: 'both' })
      );
      node.style.visibility = 'visible';
      Promise.all([rim.finished, sheet.finished])
        .then(() => router.push(href))
        .catch(() => {});
    };
    window.addEventListener(DOOR_EVENT, open);
    return () => window.removeEventListener(DOOR_EVENT, open);
  }, [router]);

  // The new page is in place under the cover: let it go.
  useEffect(() => {
    const node = root.current;
    if (!node?.dataset.busy) return;
    const fade = node.animate({ opacity: [1, 0] }, { duration: 260, easing: 'ease-out', delay: 60, fill: 'forwards' });
    const clear = () => {
      node.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
      node.style.visibility = 'hidden';
      delete node.dataset.busy;
    };
    fade.finished.then(clear).catch(() => {});
  }, [pathname]);

  return (
    <div ref={root} data-door aria-hidden className="fixed inset-0 z-[90]" style={{ visibility: 'hidden' }}>
      <div className="absolute inset-0 bg-signal" />
      <div className="absolute inset-0" style={{ backgroundColor: cover }} />
    </div>
  );
}

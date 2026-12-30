'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Everything on this side that moves with the page, the same on a phone and on
 * a computer. `data-in` arrives once, when it is seen; `data-drift` floats by
 * that many pixels, and `data-read` lights its words, for as long as they pass.
 * What is on screen already is left alone, and without this script nothing is
 * ever hidden.
 */
export default function Motion() {
  const path = usePathname();

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const later = [...document.querySelectorAll<HTMLElement>('[data-in]')].filter((node) => node.getBoundingClientRect().top > window.innerHeight * 0.88);
    later.forEach((node) => node.setAttribute('data-wait', ''));
    // The margin above is endless, so whoever jumps down the page finds everything above in place.
    const arrive = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          arrive.unobserve(target);
          waiting.get(target)?.forEach((node) => node.removeAttribute('data-wait'));
        }
      },
      { rootMargin: '100000px 0px -12% 0px' }
    );
    // What is covered up has no size to be seen by, so the place it stands in is watched instead.
    const waiting = new Map<Element, HTMLElement[]>();
    for (const node of later) {
      const place = node.dataset.in === 'shot' && node.parentElement ? node.parentElement : node;
      waiting.set(place, [...(waiting.get(place) ?? []), node]);
    }
    waiting.forEach((_, place) => arrive.observe(place));

    let frame = 0;
    const passing = new Map<HTMLElement, { drift: number; words: HTMLElement[] }>();
    const step = () => {
      frame = 0;
      const view = window.innerHeight;
      const seen = [...passing].map(([node, plan]) => ({ node, plan, box: node.getBoundingClientRect() }));
      for (const { node, plan, box } of seen) {
        if (plan.words.length) {
          // The first word lights at four fifths of the window, the last one a little above the middle.
          const read = (view * 0.82 - box.top) / (view * 0.36 + box.height);
          plan.words.forEach((word, i) => {
            const lit = Math.min(1, Math.max(0, read * (plan.words.length + 3) - i) / 3);
            word.style.opacity = (0.45 + 0.55 * lit).toFixed(3);
          });
        } else {
          const at = (box.top + box.height / 2) / view - 0.5;
          node.style.translate = `0 ${(Math.min(1, Math.max(-1, at)) * plan.drift).toFixed(1)}px`;
        }
      }
    };
    const queue = () => {
      if (!frame && passing.size) frame = requestAnimationFrame(step);
    };
    const plans = new Map<Element, { drift: number; words: HTMLElement[] }>();
    const near = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (isIntersecting) passing.set(target as HTMLElement, plans.get(target)!);
          else passing.delete(target as HTMLElement);
        }
        queue();
      },
      { rootMargin: '10% 0px' }
    );
    if (!calm) {
      document.querySelectorAll<HTMLElement>('[data-drift], [data-read]').forEach((node) => {
        plans.set(node, { drift: Number(node.dataset.drift ?? 0), words: 'read' in node.dataset ? [...node.querySelectorAll<HTMLElement>('.word')] : [] });
        near.observe(node);
      });
      window.addEventListener('scroll', queue, { passive: true });
      window.addEventListener('resize', queue);
    }
    return () => {
      cancelAnimationFrame(frame);
      arrive.disconnect();
      near.disconnect();
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      later.forEach((node) => node.removeAttribute('data-wait'));
    };
  }, [path]);

  return null;
}

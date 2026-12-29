'use client';
import type { FocusEvent, ReactNode } from 'react';

/**
 * The employer panels slide over each other, so a link the keyboard has just
 * reached can sit under the next panel. Bring its own panel back on top.
 */
export default function StackedPanels({ children }: { children: ReactNode }) {
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const panel = event.target.closest<HTMLElement>('.career-panel');
    if (!panel || !event.target.matches(':focus-visible')) return;
    const { position, top: inset } = getComputedStyle(panel);
    if (position !== 'sticky') return;
    let top = event.currentTarget.getBoundingClientRect().top + window.scrollY - parseFloat(inset);
    for (let above = panel.previousElementSibling; above; above = above.previousElementSibling) {
      top += (above as HTMLElement).offsetHeight;
    }
    // After the browser's own scroll, which does not know about the overlap.
    requestAnimationFrame(() => window.scrollTo({ top, behavior: 'instant' }));
  };
  return <div onFocus={onFocus}>{children}</div>;
}

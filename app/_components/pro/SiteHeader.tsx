'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { NAV, SITE } from '@/config/site.config';
import DoorLink from '../DoorLink';
import { writeTo } from './letters';
import Words from './Words';

/**
 * The bar takes the colours of whichever surface is under it, so it never
 * floats on top of the page as a separate thing.
 */
export default function SiteHeader({ home = true }: { home?: boolean }) {
  const bar = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<string>('');

  useEffect(() => {
    const header = bar.current;
    if (!header) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const y = header.offsetHeight + 1;
      const surface = document
        .elementsFromPoint(window.innerWidth / 2, y)
        .map((element) => element.closest<HTMLElement>('[data-surface]'))
        .find(Boolean);
      if (surface) {
        const { backgroundColor, color } = getComputedStyle(surface);
        header.style.backgroundColor = backgroundColor;
        header.style.color = color;
        header.style.setProperty('--ring', color);
        header.style.setProperty('--under', backgroundColor);
      }
      const middle = window.innerHeight * 0.4;
      const current = NAV.findLast(({ id }) => {
        const section = document.getElementById(id);
        return section && section.getBoundingClientRect().top <= middle;
      });
      setActive(current?.id ?? '');
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, []);

  const to = (id: string) => (home ? `#${id}` : `/#${id}`);

  return (
    <header
      ref={bar}
      className="on-paper shell fixed inset-x-0 top-0 z-40 flex h-[var(--header)] items-center justify-between gap-2 min-[360px]:gap-3 transition-[background-color,color] duration-200 ease-out sm:gap-6"
    >
      <a
        href="#content"
        className="absolute left-4 top-3 -translate-y-20 rounded-lg bg-ink px-4 py-2 font-semibold text-paper focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <Link href="/" className="whitespace-nowrap text-[clamp(0.8rem,4.2vw,1.125rem)] font-bold leading-7 tracking-tight">
        {SITE.mark}
      </Link>

      <nav aria-label="Sections" className="hidden lg:block">
        <ul className="flex gap-5 xl:gap-7">
          {NAV.map(({ id, label }) => (
            <li key={id}>
              <a
                href={to(id)}
                aria-current={active === id ? 'true' : undefined}
                className="block py-2 font-medium decoration-[1.5px] underline-offset-[6px] aria-[current=true]:underline [@media(hover:hover)]:hover:underline"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex items-center gap-1 text-[clamp(0.875rem,4.4vw,1rem)] min-[360px]:gap-2 sm:gap-5">
        <DoorLink to="after-hours" className="hidden py-2 sm:block">
          <span className="link">After Hours</span>
        </DoorLink>
        {/* Always in reach, on every screen and at every point of the page. */}
        <a href={writeTo()} className="inline-flex h-10 items-center whitespace-nowrap rounded-lg bg-current px-2.5 font-semibold min-[360px]:px-3 sm:px-4">
          <span className="text-[var(--under,var(--paper))]">Email me</span>
        </a>
        <button
          type="button"
          className="-mr-2 min-h-11 px-2 font-semibold lg:hidden"
          aria-haspopup="dialog"
          onClick={() => menu.current?.showModal()}
        >
          Menu
        </button>
      </div>

      <dialog
        ref={menu}
        aria-label="Menu"
        className="menu on-paper m-0 h-dvh max-h-none w-screen max-w-none overflow-auto p-0"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('a')) menu.current?.close();
        }}
      >
        <div className="shell flex min-h-full flex-col pb-8">
          <div className="flex h-[var(--header)] items-center justify-between">
            <span className="text-lg font-bold tracking-tight">{SITE.mark}</span>
            <button type="button" className="-mr-2 min-h-11 px-2 font-semibold" onClick={() => menu.current?.close()}>
              Close
            </button>
          </div>
          <ul className="mt-6">
            {NAV.map(({ id, label }, i) => (
              <li key={id}>
                <a href={to(id)} className="t-display block py-2.5 text-[clamp(2.1rem,10vw,3.5rem)]">
                  <Words from={i}>{label}</Words>
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-wrap gap-3 pt-10">
            <a href={writeTo()} className="button button-solid">
              Email me
            </a>
            <a href={SITE.resume} target="_blank" rel="noopener" className="button button-soft">
              Resume
            </a>
            <DoorLink to="after-hours" className="button button-soft">
              After Hours
            </DoorLink>
          </div>
        </div>
      </dialog>
    </header>
  );
}

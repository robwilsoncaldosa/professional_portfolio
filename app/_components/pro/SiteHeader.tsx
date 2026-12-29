'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { NAV, SITE } from '@/config/site.config';
import DoorLink from '../DoorLink';
import ThemeShuffle from './ThemeShuffle';

/**
 * The bar takes the colours of whichever surface is under it, including the
 * employer panels that slide over each other, so it never floats on top of
 * the page as a separate thing.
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
    // Theme changes fade; follow them to the end.
    document.documentElement.addEventListener('transitionrun', queue);
    document.documentElement.addEventListener('transitionend', queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      document.documentElement.removeEventListener('transitionrun', queue);
      document.documentElement.removeEventListener('transitionend', queue);
    };
  }, []);

  const to = (id: string) => (home ? `#${id}` : `/#${id}`);

  return (
    <header
      ref={bar}
      className="on-field shell fixed inset-x-0 top-0 z-40 flex h-[var(--header)] items-center justify-between gap-6 transition-[background-color,color] duration-200 ease-out"
    >
      <a
        href="#content"
        className="on-ink absolute left-4 top-3 -translate-y-20 px-4 py-2 font-bold focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <Link href="/" className="text-lg font-extrabold tracking-tight [font-stretch:115%]">
        {SITE.name}
      </Link>

      <nav aria-label="Sections" className="hidden lg:block">
        <ul className="flex gap-5 xl:gap-7">
          {NAV.map(({ id, label }) => (
            <li key={id}>
              <a
                href={to(id)}
                aria-current={active === id ? 'true' : undefined}
                className="block py-2 font-semibold decoration-2 underline-offset-[6px] aria-[current=true]:underline [@media(hover:hover)]:hover:underline"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex items-center gap-2 sm:gap-5">
        <ThemeShuffle />
        <a href={SITE.resume} target="_blank" rel="noopener" className="hidden py-2 font-bold sm:block">
          <span className="link">Resume</span>
        </a>
        <DoorLink
          to="after-hours"
          className="hidden h-10 items-center rounded-[0.3rem] bg-current px-4 font-bold sm:inline-flex"
        >
          <span className="text-[var(--under,var(--field))]">After Hours</span>
        </DoorLink>
        <button
          type="button"
          className="-mr-2 min-h-11 px-2 font-bold lg:hidden"
          aria-haspopup="dialog"
          onClick={() => menu.current?.showModal()}
        >
          Menu
        </button>
      </div>

      <dialog
        ref={menu}
        aria-label="Menu"
        className="on-field m-0 [--ring:var(--ink)] h-dvh max-h-none w-screen max-w-none overflow-auto p-0"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('a')) menu.current?.close();
        }}
      >
        <div className="shell flex min-h-full flex-col pb-8">
          <div className="flex h-[var(--header)] items-center justify-between">
            <span className="text-lg font-extrabold tracking-tight [font-stretch:115%]">{SITE.name}</span>
            <button type="button" className="-mr-2 min-h-11 px-2 font-bold" onClick={() => menu.current?.close()}>
              Close
            </button>
          </div>
          <ul className="mt-6">
            {NAV.map(({ id, label }) => (
              <li key={id}>
                <a href={to(id)} className="t-loud block py-2 text-[clamp(2.4rem,12vw,4rem)]">
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-wrap gap-3 pt-10">
            <a href={SITE.resume} target="_blank" rel="noopener" className="button button-solid">
              Resume
            </a>
            <DoorLink to="after-hours" className="button button-line">
              After Hours
            </DoorLink>
          </div>
        </div>
      </dialog>
    </header>
  );
}

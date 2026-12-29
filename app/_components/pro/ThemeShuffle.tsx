'use client';
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_THEME, THEMES, THEME_STORAGE_KEY, applyTheme, findTheme } from '@/config/themes.config';
import { glyphRevealKeyframes, prefersReducedMotion } from '@/lib/glyph-reveal';
import { THEME_SYMBOLS, blendGlyphs, easeInOut, glyphContours, toPath } from '@/lib/symbol-morph';

const STEP_MS = 120;
const LAND_MS = 260;
const REVEAL_MS = 1000;
const START = 4; // the "+"

const pickOther = (exclude: number[]) => {
  const pool = THEME_SYMBOLS.map((_, i) => i).filter((i) => !exclude.includes(i));
  return pool[Math.floor(Math.random() * pool.length)];
};

/**
 * Re-inks the page. The glyph shuffles, lands on a new shape, and that shape
 * grows out of the button to uncover the next pair of colours.
 */
export default function ThemeShuffle() {
  const button = useRef<HTMLButtonElement>(null);
  const path = useRef<SVGPathElement>(null);
  const shape = useRef(START);
  const busy = useRef(false);
  const frame = useRef(0);
  const [label, setLabel] = useState('');

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    if (!label) return;
    const timer = setTimeout(() => setLabel(''), 2200);
    return () => clearTimeout(timer);
  }, [label]);

  const morph = (sequence: number[], done: () => void) => {
    let leg = 0;
    let began = performance.now();
    const tick = (now: number) => {
      const landing = leg === sequence.length - 2;
      const progress = Math.min(1, Math.max(0, now - began) / (landing ? LAND_MS : STEP_MS));
      const from = THEME_SYMBOLS[sequence[leg]];
      const to = THEME_SYMBOLS[sequence[leg + 1]];
      path.current?.setAttribute('d', toPath(blendGlyphs(from, to, landing ? easeInOut(progress) : progress)));
      if (progress >= 1) {
        if (landing) return done();
        leg += 1;
        began = now;
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const shuffle = () => {
    if (busy.current) return;
    busy.current = true;
    let current = DEFAULT_THEME.id;
    try {
      current = findTheme(localStorage.getItem(THEME_STORAGE_KEY)).id;
    } catch {}
    const next = THEMES[(THEMES.findIndex(({ id }) => id === current) + 1) % THEMES.length];
    const from = shape.current;
    const first = pickOther([from]);
    const target = pickOther([from, first]);
    shape.current = target;

    const finish = () => {
      busy.current = false;
    };
    const commit = () => {
      applyTheme(next);
      setLabel(next.name);
    };
    if (prefersReducedMotion()) {
      path.current?.setAttribute('d', toPath(glyphContours(THEME_SYMBOLS[target])));
      commit();
      finish();
      return;
    }
    morph([from, first, target], () => {
      const box = button.current?.getBoundingClientRect();
      if (!box || typeof document.startViewTransition !== 'function') {
        commit();
        finish();
        return;
      }
      const root = document.documentElement;
      root.classList.add('theme-vt');
      const transition = document.startViewTransition(commit);
      transition.ready
        .then(() =>
          root.animate(glyphRevealKeyframes(THEME_SYMBOLS[target], box.left + box.width / 2, box.top + box.height / 2), {
            duration: REVEAL_MS,
            easing: 'linear',
            pseudoElement: '::view-transition-new(root)',
          })
        )
        .catch(() => {});
      transition.finished.finally(() => {
        root.classList.remove('theme-vt');
        finish();
      });
    });
  };

  return (
    <div className="relative">
      <button
        ref={button}
        type="button"
        onClick={shuffle}
        aria-label="Change the colours"
        className="group flex h-11 w-11 items-center justify-center transition-transform duration-150 ease-out active:scale-[0.92]"
      >
        <svg aria-hidden viewBox="-1.25 -1.25 2.5 2.5" className="h-7 w-7 transition-transform duration-300 ease-out [@media(hover:hover)]:group-hover:rotate-90">
          <path ref={path} d={toPath(glyphContours(THEME_SYMBOLS[START]))} fill="currentColor" />
        </svg>
      </button>
      <p
        role="status"
        className={`pointer-events-none absolute left-1/2 top-full mt-3 -translate-x-1/2 whitespace-nowrap rounded-full bg-bone px-3 py-1.5 text-sm font-bold text-ink transition-[opacity,transform] duration-200 ease-out ${
          label ? '' : '-translate-y-2 opacity-0'
        }`}
      >
        {label}
      </p>
    </div>
  );
}

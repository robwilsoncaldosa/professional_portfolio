'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { INTRO_KEY, SIGNAL } from '@/config/after-hours.config';
import { PERSONAL_SYMBOLS, blendGlyphs, easeInOut, toPath } from '@/lib/symbol-morph';
import { CUE, loadSting, playSting } from './sting';

type Phase = 'gate' | 'playing' | 'closing' | 'gone';

function glyphAt(elapsed: number) {
  const last = PERSONAL_SYMBOLS.length - 1;
  const local = Math.max(0, elapsed - CUE.first);
  const step = Math.min(last, Math.floor(local / CUE.step));
  const within = local - step * CUE.step;
  const hold = CUE.step - CUE.morph;
  const amount = step === last || within <= hold ? 0 : easeInOut((within - hold) / CUE.morph);
  const kick = step === 0 ? 0 : Math.max(0, 1 - within / 150);
  return {
    d: toPath(blendGlyphs(PERSONAL_SYMBOLS[step], PERSONAL_SYMBOLS[Math.min(last, step + 1)], amount)),
    scale: (1 + 0.14 * kick * kick) * Math.min(1, elapsed / 90),
  };
}

/**
 * A cold open, once per session. Browsers only allow sound after a click, so
 * the first screen asks how the visitor wants to watch, and that click is
 * what unlocks the audio.
 */
export default function TitleSequence({
  onSound,
  onOpenChange,
}: {
  onSound: () => AudioContext;
  /** Lets the page make everything behind the sequence unreachable while it plays. */
  onOpenChange: (open: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>('gate');
  const [step, setStep] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const path = useRef<SVGPathElement>(null);
  const mark = useRef<SVGSVGElement>(null);

  const finish = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {}
    document.documentElement.style.overflow = '';
    setPhase('gone');
    onOpenChange(false);
  }, [onOpenChange]);

  // Before paint: arriving from the other side of the site, there is no
  // server-rendered page for the script in the head to have hidden it on.
  useLayoutEffect(() => {
    const forced = new URLSearchParams(location.search).has('intro');
    let seen = false;
    try {
      seen = sessionStorage.getItem(INTRO_KEY) === '1';
    } catch {}
    // A link to one part of the page goes straight there. Do not look at
    // scrollY: coming from the home page it is still that page's position.
    if ((seen && !forced) || location.hash || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows whether it was seen
      setPhase('gone');
      return;
    }
    onOpenChange(true);
    document.documentElement.style.overflow = 'hidden';
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      document.documentElement.style.overflow = '';
    };
  }, [onOpenChange]);

  useEffect(() => {
    if (phase === 'gone') return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && finish();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, finish]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const began = performance.now();
    let frame = 0;
    const tick = () => {
      const { d, scale } = glyphAt(performance.now() - began);
      path.current?.setAttribute('d', d);
      if (mark.current) mark.current.style.transform = `scale(${scale.toFixed(3)})`;
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  const play = (withSound: boolean) => {
    if (withSound) {
      playSting(onSound());
    }
    setPhase('playing');
    const at = (ms: number, run: () => void) => timers.current.push(setTimeout(run, ms));
    at(CUE.name, () => setStep(1));
    at(CUE.plus, () => setStep(2));
    at(CUE.second, () => setStep(3));
    at(CUE.close, () => setPhase('closing'));
    at(CUE.done, finish);
  };

  if (phase === 'gone') return null;

  const word = (on: boolean, text: string) => (
    <span
      className="ah-split"
      style={{ opacity: on ? 1 : 0, transform: on ? 'none' : 'scale(1.16)', transition: 'opacity 80ms linear, transform 160ms var(--out)' }}
    >
      {text}
      <i aria-hidden>{text}</i>
      <i aria-hidden>{text}</i>
    </span>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="After Hours title sequence"
      className="ah-intro fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black"
      style={{
        // Like switching off an old tube: the frame collapses to a line.
        transform: phase === 'closing' ? 'scaleY(0.004)' : 'none',
        opacity: phase === 'closing' ? 0 : 1,
        transition: phase === 'closing' ? 'transform 280ms cubic-bezier(0.7,0,0.84,0), opacity 120ms ease-out 240ms' : 'none',
      }}
    >
      {phase === 'gate' ? (
        <div className="px-6 text-center">
          <p className="ah-show ah-flicker text-[clamp(3rem,11vw,10rem)]">
            After
            <br />
            Hours
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              autoFocus
              onPointerEnter={loadSting}
              onKeyDown={loadSting}
              onClick={() => play(true)}
              className="button bg-signal-deep text-white"
            >
              Play with sound
            </button>
            <button type="button" onClick={() => play(false)} className="button bg-white/15 text-white">
              Play muted
            </button>
          </div>
        </div>
      ) : (
        <>
          {step === 0 && (
            <svg
              ref={mark}
              aria-hidden
              viewBox="-1.25 -1.25 2.5 2.5"
              className="h-[min(44vw,44vh)] w-[min(44vw,44vh)] overflow-visible"
              style={{ filter: `drop-shadow(0 0 34px ${SIGNAL}88)` }}
            >
              <path ref={path} fill={SIGNAL} />
            </svg>
          )}
          {step > 0 && (
            <p className="ah-show ah-flicker text-center text-[clamp(3rem,13vw,13rem)]">
              {word(step >= 1, 'After')}
              {word(step >= 3, 'Hours')}
            </p>
          )}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-white transition-opacity duration-100"
            style={{ opacity: step === 2 ? 0.12 : 0 }}
          />
        </>
      )}
      <button type="button" onClick={finish} className="absolute bottom-5 right-6 min-h-11 px-2 font-bold text-white/75 hover:text-white">
        Skip
      </button>
    </div>
  );
}

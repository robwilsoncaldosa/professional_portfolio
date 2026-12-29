'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { INTRO_KEY } from '@/config/after-hours.config';
import { now as clock } from '@/lib/after-hours/now';
import { CUE, drawFilm } from './film';
import { loadSting, playSting, stopSting } from './sting';

type Phase = 'gate' | 'playing' | 'gone';
export type Rest = 'loading' | 'asleep' | null;

/**
 * A cold open, once per session. Browsers only allow sound after a click, so
 * the first screen shows the visitor's own time and asks how they want to
 * watch, and that click is what unlocks the audio.
 */
export default function TitleSequence({
  onSound,
  onStart,
  onOpenChange,
  onRest,
}: {
  /** Inside the click: gives the audio context the film plays through. */
  onSound: () => AudioContext;
  /** The film is over (or skipped) and the show may be heard. */
  onStart: () => void;
  /** Lets the page make everything behind the film unreachable while it plays. */
  onOpenChange: (open: boolean) => void;
  /** What the show behind the film may do: get ready, keep still so that the film runs smoothly, or play. */
  onRest: (rest: Rest) => void;
}) {
  const [phase, setPhase] = useState<Phase>('gate');
  const canvas = useRef<HTMLCanvasElement>(null);
  const heard = useRef(false);

  const finish = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {}
    document.documentElement.style.overflow = '';
    setPhase('gone');
    if (heard.current) onStart();
    onRest(null);
    onOpenChange(false);
  }, [onOpenChange, onRest, onStart]);
  const skip = useCallback(() => {
    stopSting();
    finish();
  }, [finish]);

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
    // Whoever prefers less motion is asked like everyone else: the first screen stands still until it is pressed.
    if ((seen && !forced) || location.hash) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows whether it was seen
      setPhase('gone');
      return;
    }
    onOpenChange(true);
    onRest('loading');
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = '';
    };
  }, [onOpenChange, onRest]);

  useEffect(() => {
    if (phase === 'gone') return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && skip();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, skip]);

  // The clock ticks on the first screen already; the film picks it up there.
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (phase === 'gone' || !node || !ctx) return;
    const family = getComputedStyle(node).fontFamily;
    void document.fonts.load(`900 expanded 100px ${family}`, '0123456789AFTEROUS').catch(() => {});
    const began = performance.now();
    // The first screen keeps time. The film starts from the minute it was pressed in, and turns to the next.
    let time: [string, string] = [clock().digits, clock(1).digits];
    let frame = 0;
    let awake = false;
    const tick = (now: number) => {
      const { clientWidth: width, clientHeight: height } = node;
      const ratio = Math.min(2, window.devicePixelRatio);
      const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
      if (node.width !== w || node.height !== h) Object.assign(node, { width: w, height: h });
      const t = Math.max(0, now - began);
      if (phase === 'playing' && t >= CUE.end) {
        finish();
        return;
      }
      // The last second is a hole in the film, and the first scene moves behind it.
      if (phase === 'playing' && !awake && t >= CUE.open - 250) {
        awake = true;
        onRest(null);
        // Its music comes in under the last notes of the film.
        if (heard.current) onStart();
      }
      if (phase === 'gate') time = [clock().digits, clock(1).digits];
      drawFilm({ ctx, width, height, family, time }, phase === 'gate' ? (t % 1000) * 0.5 : t);
      frame = requestAnimationFrame(tick);
    };
    tick(began);
    return () => cancelAnimationFrame(frame);
  }, [phase, finish, onRest, onStart]);

  const play = (withSound: boolean) => {
    heard.current = withSound;
    if (withSound) playSting(onSound());
    onRest('asleep');
    setPhase('playing');
  };

  if (phase === 'gone') return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="After Hours title film" className={`ah-intro fixed inset-0 z-50 overflow-hidden ${phase === 'gate' ? 'bg-[#090909]' : ''}`}>
      <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
      {phase === 'gate' && (
        <div className="absolute inset-x-6 top-[calc(50%+min(18svh,20vw))] text-center">
          <p className="text-lg font-semibold md:text-xl">One minute left of the work day.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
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
      )}
      <button
        type="button"
        onClick={skip}
        className="absolute bottom-5 right-6 min-h-11 rounded-md bg-[#090909] px-3 font-bold text-white/80 hover:text-white"
      >
        Skip
      </button>
    </div>
  );
}

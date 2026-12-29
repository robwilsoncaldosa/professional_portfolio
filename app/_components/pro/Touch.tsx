'use client';
import { useEffect, useRef } from 'react';

/** What was changed, and why a customer would notice. */
const CHANGES = [
  { what: 'Facts before slogans', why: 'Open or closed, where, and until when. That is what people came for.' },
  { what: 'One clear button', why: 'It says what happens next, and it is easy to hit with a thumb.' },
  { what: 'Real words', why: 'A person would say this out loud. Nobody “elevates a journey”.' },
];

/**
 * The same page before and after a person has worked on it. A range input does
 * the work, so it can be dragged, tapped or moved with the arrow keys.
 */
export default function Touch() {
  const stage = useRef<HTMLDivElement>(null);
  const goal = useRef(50);
  const wake = useRef(() => {});

  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let now = 50;
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      const ease = still ? 1 : 1 - Math.exp(-Math.min(0.05, (time - last) / 1000) * 16);
      last = time;
      now += (goal.current - now) * ease;
      const done = Math.abs(goal.current - now) < 0.02;
      node.style.setProperty('--cut', `${(done ? goal.current : now).toFixed(2)}%`);
      frame = done ? 0 : requestAnimationFrame(tick);
    };
    wake.current = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      <div ref={stage} className="touch mt-12 lg:mt-16">
        <div className="touch-page touch-after" aria-hidden>
          <div className="flex items-baseline justify-between gap-6 font-semibold">
            <span className="text-[1.25em] tracking-tight">Kanto Coffee</span>
            <span>Menu</span>
          </div>
          <div className="touch-copy">
            <p className="font-semibold text-[#1d6b3a]">Open now, until 9 tonight</p>
            <p className="mt-[0.4em] text-[clamp(1.9rem,4.7vw,4.6rem)] font-[640] leading-[0.98] tracking-[-0.045em]">
              Coffee from the hills, roasted on Tuesday.
            </p>
            <p className="mt-[1em] max-w-[30em]">Order now and it is ready in ten minutes. Pay at the counter.</p>
            <span className="mt-[1.4em] inline-block rounded-lg bg-[#20140c] px-[1.4em] py-[0.8em] font-semibold text-[#fff8ec]">
              Order for pickup
            </span>
          </div>
          <span className="touch-cup" />
        </div>

        <div className="touch-page touch-before" aria-hidden>
          <div className="flex items-center justify-between gap-6">
            <span className="font-bold">☕ BrewVerse</span>
            <span className="rounded-full border border-white/30 px-[0.9em] py-[0.35em] text-[0.8em]">✨ Get Started →</span>
          </div>
          <div className="mt-[7%] text-center">
            <span className="inline-block rounded-full border border-white/30 bg-white/10 px-[1em] py-[0.3em] text-[0.78em]">🚀 Now powered by AI</span>
            <p className="mx-auto mt-[0.5em] max-w-[14em] bg-gradient-to-r from-[#c4b5fd] to-[#67e8f9] bg-clip-text text-[clamp(1.5rem,3.9vw,3.7rem)] font-bold leading-[1.08] text-transparent">
              Elevate Your Coffee Journey
            </p>
            <p className="mx-auto mt-[0.8em] max-w-[34em] text-[0.88em] text-white/70">
              Unlock a seamless, next-generation experience that empowers you to discover coffee like never before.
            </p>
            <p className="mt-[1.2em] flex justify-center gap-[0.7em] text-[0.85em]">
              <span className="rounded-full bg-gradient-to-r from-[#7c3aed] to-[#2563eb] px-[1.3em] py-[0.6em]">Get Started</span>
              <span className="rounded-full border border-white/30 px-[1.3em] py-[0.6em]">Learn More</span>
            </p>
          </div>
          <div className="mt-[5%] grid grid-cols-3 gap-[2%] text-[0.75em]">
            {['⚡ Lightning Fast', '🔒 Secure & Reliable', '💡 Smart Insights'].map((text) => (
              <span key={text} className="rounded-2xl border border-white/15 bg-white/5 px-[1em] py-[1.3em]">
                {text}
              </span>
            ))}
          </div>
        </div>

        <span aria-hidden className="touch-handle" />
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          defaultValue={50}
          aria-label="Compare: the page straight from a prompt on the left, the finished page on the right"
          className="touch-range"
          onInput={(event) => {
            goal.current = event.currentTarget.valueAsNumber;
            wake.current();
          }}
        />
      </div>
      <div className="mt-4 flex justify-between gap-6 font-semibold">
        <p>Straight from a prompt</p>
        <p className="text-right text-accent">After my work</p>
      </div>
      <p className="mt-1 text-ash">An invented shop, made for this comparison.</p>

      <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-3">
        {CHANGES.map(({ what, why }) => (
          <li key={what}>
            <p className="text-xl font-semibold tracking-tight">{what}</p>
            <p className="mt-1.5 text-ash">{why}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

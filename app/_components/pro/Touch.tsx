'use client';
import { useEffect, useRef } from 'react';

const SHOP = 'Kanto Coffee';
const PHOTO = '/work/coffee.webp';
const MENU = [
  { drink: 'Americano', price: 110 },
  { drink: 'Iced latte', price: 145 },
  { drink: 'Spanish latte', price: 160 },
];

/** Where the handle rests: a little more of the finished page than of the other. */
const REST = 46;

/** What was changed, and why a customer would notice. */
const CHANGES = [
  { what: 'The menu, not a promise', why: 'What there is and what it costs, before anyone has to tap.' },
  { what: 'Where and until when', why: 'The two things people check on the way out of the door.' },
  { what: 'One photo, used well', why: 'It is the same picture on both sides. Only the judgement is different.' },
];

/**
 * The same shop, with the same photo, before and after a person has worked on
 * it. A range input does the work, so it can be dragged, tapped or moved with
 * the arrow keys. The first time it is seen, the finished page wipes the other
 * one away by itself, which also shows what the handle is for.
 */
export default function Touch() {
  const stage = useRef<HTMLDivElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const goal = useRef(REST);
  const wake = useRef(() => {});

  useEffect(() => {
    const node = stage.current;
    const input = range.current;
    if (!node || !input) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let now = REST;
    let frame = 0;
    let last = 0;
    /** By itself it takes its time, under a hand it follows at once. */
    let rate = 16;
    const show = (at: number) => node.style.setProperty('--cut', `${at.toFixed(2)}%`);
    const tick = (time: number) => {
      const ease = still ? 1 : 1 - Math.exp(-Math.min(0.05, (time - last) / 1000) * rate);
      last = time;
      now += (goal.current - now) * ease;
      const done = Math.abs(goal.current - now) < 0.02;
      show(done ? goal.current : now);
      frame = done ? 0 : requestAnimationFrame(tick);
    };
    wake.current = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const touched = () => {
      rate = 16;
      seen.disconnect();
    };
    const seen = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        if (!isIntersecting) return;
        seen.disconnect();
        rate = 2.6;
        goal.current = REST;
        input.value = String(REST);
        wake.current();
      },
      { threshold: 0.55 }
    );
    if (!still && node.getBoundingClientRect().top > window.innerHeight) {
      now = goal.current = 97;
      input.value = '97';
      show(now);
      seen.observe(node);
    }
    input.addEventListener('pointerdown', touched);
    input.addEventListener('keydown', touched);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      input.removeEventListener('pointerdown', touched);
      input.removeEventListener('keydown', touched);
    };
  }, []);

  return (
    <>
      <div ref={stage} data-in="rise" className="touch mt-12 lg:mt-16">
        <div className="touch-page touch-after" aria-hidden>
          <p className="kanto-name">
            Kanto <br />
            Coffee
          </p>
          <p className="kanto-where">
            Cebu City <br />
            Every day, <span className="whitespace-nowrap">7 am to 8 pm</span>
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- one small file for both pages */}
          <img src={PHOTO} alt="" loading="lazy" decoding="async" className="kanto-photo" />
          <div className="kanto-menu">
            {MENU.map(({ drink, price }) => (
              <p key={drink}>
                <span>{drink}</span>
                <span>
                  {/* The peso sign alone would fetch a second font file. */}
                  <span className="font-[system-ui]">₱</span>
                  {price}
                </span>
              </p>
            ))}
            <span className="kanto-order">Order for pickup</span>
          </div>
        </div>

        <div className="touch-page touch-before" aria-hidden>
          <div className="flex items-center justify-between gap-6">
            <span className="font-bold">☕ {SHOP}</span>
            <span className="rounded-full border border-white/30 px-[0.9em] py-[0.35em] text-[0.8em]">✨ Get Started</span>
          </div>
          <div className="mt-[4%] text-center">
            <span className="inline-block rounded-full border border-white/30 bg-white/10 px-[1em] py-[0.3em] text-[0.78em]">🚀 Now powered by AI</span>
            <p className="mx-auto mt-[0.4em] max-w-[14em] bg-gradient-to-r from-[#c4b5fd] to-[#67e8f9] bg-clip-text text-[2.7em] font-bold leading-[1.08] text-transparent">
              Elevate Your Coffee Journey
            </p>
            <p className="mx-auto mt-[0.7em] max-w-[34em] text-[0.88em] text-white/70">
              Unlock a seamless coffee experience, crafted with passion for people like you.
            </p>
            <p className="mt-[1em] flex justify-center gap-[0.7em] text-[0.85em]">
              <span className="rounded-full bg-gradient-to-r from-[#7c3aed] to-[#2563eb] px-[1.3em] py-[0.6em]">Order Now</span>
              <span className="rounded-full border border-white/30 px-[1.3em] py-[0.6em]">Learn More</span>
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
            <img src={PHOTO} alt="" loading="lazy" decoding="async" className="before-photo" />
          </div>
          <div className="before-boxes">
            {['🌱 Freshly Roasted', '⚡ Easy Ordering', '💜 Made With Love'].map((text) => (
              <span key={text}>{text}</span>
            ))}
          </div>
        </div>

        <span aria-hidden className="touch-handle" />
        <input
          ref={range}
          type="range"
          min={0}
          max={100}
          step={1}
          defaultValue={REST}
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
      <p className="mt-1 text-ash">An invented shop with a real photo, made for this comparison.</p>

      <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-3">
        {CHANGES.map(({ what, why }) => (
          <li key={what} data-in="rise">
            <p className="text-xl font-semibold tracking-tight">{what}</p>
            <p className="mt-1.5 text-ash">{why}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

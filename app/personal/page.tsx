import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { PERSONAL_RED } from '@/config/personal.config';
import { PERSONAL_SYMBOLS } from '@/lib/symbol-morph';
import MorphGlyph from '../_components/MorphGlyph';

export const metadata: Metadata = {
  title: 'Personal',
  description: 'The personal side of Rob Caldosa: coding for fun, three games in the making, the ride home and a first pull-up. A short post with pictures.',
};

// Episode 02. A fixed black-and-signal-red look, inspired by the anthology
// title cards, independent of the professional site's theme. A title card,
// then a short post in still pictures. The moving version is After Hours, on
// the current site.

const AFTER_HOURS = 'https://robwilsoncaldosa.vercel.app/after-hours';

const GAMES = [
  {
    name: 'Bagani',
    image: 'bagani',
    alt: 'Warriors with spears meet armoured soldiers in the shallow water of a reef, with huts and palms on the beach',
    text: 'Mactan, 1521. Hold the reef with Lapulapu, one warrior and one lane at a time.',
  },
  {
    name: 'Not My Trash',
    image: 'not-my-trash',
    alt: 'A small yellow outrigger boat scoops rubbish out of a harbour lined with colourful houses',
    text: 'Everybody says it. You pick it up anyway, one boatload at a time, until the harbour is blue again.',
  },
  {
    name: 'Balay-Balay',
    image: 'balay-balay',
    alt: 'A blanket fort lit by candles in a dark room during a power cut',
    text: 'A brownout in 1998. Your little brother will not come out of his blanket fort, and someone is knocking.',
  },
];

const Still: React.FC<{ image: string; alt: string; sizes: string }> = ({ image, alt, sizes }) => (
  <Image src={`/personal/${image}.webp`} alt={alt} width={1440} height={810} sizes={sizes} className="h-auto w-full" />
);

const WIDE = '(max-width: 1024px) 100vw, 64rem';

/** One part of the post: a red label, a title, a few plain lines, then its picture. */
const Part: React.FC<{ label: string; title: string; text: string; children: React.ReactNode }> = ({ label, title, text, children }) => (
  <section className="mt-24 md:mt-36">
    <div className="mx-auto max-w-2xl px-6">
      <p className="font-hud text-[11px] uppercase tracking-[0.35em]" style={{ color: PERSONAL_RED }}>
        {label}
      </p>
      <h2 className="mt-3 font-display text-[clamp(1.6rem,5vw,2.6rem)] uppercase leading-none tracking-tight">{title}</h2>
      <p className="mt-5 text-lg leading-relaxed text-white/75">{text}</p>
    </div>
    <div className="mt-8 md:mt-12">{children}</div>
  </section>
);

const GlitchText: React.FC<{ children: string }> = ({ children }) => (
  <span className="relative inline-block">
    {children}
    <span aria-hidden className="intro-glitch-a">
      {children}
    </span>
    <span aria-hidden className="intro-glitch-b">
      {children}
    </span>
  </span>
);

export default function PersonalPage() {
  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-black text-white">
      <div aria-hidden className="intro-scanlines pointer-events-none fixed inset-0 z-20 opacity-40" />

      <header className="relative z-30 mx-auto flex max-w-screen-xl items-center justify-between px-6 py-6 font-hud text-[10px] uppercase tracking-[0.35em] text-white/50 md:px-12">
        <Link href="/" className="transition-colors duration-150 [@media(hover:hover)]:hover:text-white">
          ← <span className="hidden sm:inline">Ep. 01 · </span>Professional
        </Link>
        {/* The personal mark: coding → gaming → riding → fitness → "+" */}
        <MorphGlyph
          symbols={PERSONAL_SYMBOLS}
          color={PERSONAL_RED}
          glow={`${PERSONAL_RED}aa`}
          className="absolute left-1/2 h-8 w-8 -translate-x-1/2"
        />
        <span>Ep. 02<span className="hidden sm:inline"> · Personal</span></span>
      </header>

      <section className="relative z-10 mx-auto flex max-w-screen-xl flex-col items-center px-6 pb-16 md:px-12">
        {/* Red light bleeding out from behind the portrait. */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-[12%] h-[70vh] w-[70vh] -translate-x-1/2 rounded-full blur-3xl"
          style={{ background: `radial-gradient(circle, ${PERSONAL_RED}40, transparent 65%)` }}
        />

        <div className="relative w-full max-w-[min(24rem,58vh)]">
          <Image
            src="/personal/portrait.jpg"
            alt="Rob Caldosa, half photograph and half illustration: samurai and anime worlds, late-night code, rides along the coast and pixel art."
            width={1024}
            height={1536}
            priority
            sizes="(max-width: 768px) 90vw, 24rem"
            className="relative h-auto w-full"
            style={{
              // Feather the edges into the black instead of framing the image.
              maskImage: 'radial-gradient(ellipse 50% 50% at 50% 50%, #000 60%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(ellipse 50% 50% at 50% 50%, #000 60%, transparent 100%)',
            }}
          />
        </div>

        <h1 className="relative m-0 -mt-[18%] text-center font-display uppercase leading-[0.9] tracking-tight text-[clamp(1.8rem,8vw,4.4rem)]">
          <span className="intro-flicker block">
            <GlitchText>Code, Play</GlitchText>
          </span>
          <span className="flex items-center justify-center gap-[0.15em]">
            <span style={{ color: PERSONAL_RED, textShadow: `0 0 28px ${PERSONAL_RED}` }}>+</span>
            <GlitchText>Ride</GlitchText>
          </span>
        </h1>

        <p className="mt-8 font-hud text-[11px] uppercase tracking-[0.4em] text-white/60">December 2026</p>
        <p className="mt-10 max-w-2xl text-center text-xl leading-relaxed text-white/85">
          The other page is about my job. This one is about the hours after it: what I make for fun, the road home, and
          the training I keep putting off.
        </p>
      </section>

      <article className="relative z-10 mx-auto max-w-5xl pb-28">
        <Part label="Code" title="One more fix" text="I write code at work, then I come home and write more for fun. Games, visuals, small ideas I want to see move.">
          <Still image="code" alt="A tiny Rob sits on a giant key and looks up at a bright screen with the first line of code" sizes={WIDE} />
        </Part>

        <Part label="Play" title="Three games I am making" text="I grew up on games like Red Alert, Battle Realms and Warcraft. Now I am making my own. All three are still in development.">
          <ul className="grid gap-x-5 gap-y-10 md:grid-cols-3">
            {GAMES.map(({ name, image, alt, text }) => (
              <li key={name}>
                <Still image={image} alt={alt} sizes="(max-width: 768px) 100vw, 21rem" />
                <h3 className="mt-4 px-6 font-display text-lg uppercase leading-none tracking-tight md:px-0">{name}</h3>
                <p className="mt-2 px-6 leading-relaxed text-white/70 md:px-0">{text}</p>
              </li>
            ))}
          </ul>
        </Part>

        <Part label="Ride" title="The way home" text="The same road, every day. Work is behind me, the visor is down and the last light is on the water.">
          <Still image="ride" alt="Rob on his scooter in a black helmet, the headlight on, under a burning orange sky by the water" sizes={WIDE} />
        </Part>

        <Part label="Lift" title="One more rep" text="I am out of shape and I know it. So I start with one bar, my own weight, and showing up again tomorrow. This is day one.">
          <Still image="lift" alt="Drawing in black and white: Rob sits on the edge of his bed and looks at the open door, while his shadow is already on its feet" sizes={WIDE} />
        </Part>

        <footer className="mx-auto mt-24 max-w-2xl px-6 md:mt-36">
          <p className="text-lg leading-relaxed text-white/75">
            These are stills. On my current site they move, and you can play with them.
          </p>
          <ul className="mt-7 flex flex-wrap gap-x-10 gap-y-5 font-hud text-xs uppercase tracking-[0.25em]">
            <li>
              <a
                href={AFTER_HOURS}
                className="border-b pb-1.5 transition-colors duration-150 [@media(hover:hover)]:hover:text-white/70"
                style={{ borderColor: PERSONAL_RED }}
              >
                Watch After Hours →
              </a>
            </li>
            <li>
              <Link href="/" className="border-b border-white/30 pb-1.5 text-white/70 transition-colors duration-150 [@media(hover:hover)]:hover:text-white">
                ← Back to the professional side
              </Link>
            </li>
          </ul>
        </footer>
      </article>
    </main>
  );
}

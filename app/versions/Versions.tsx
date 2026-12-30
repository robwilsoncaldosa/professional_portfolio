'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import DoorLink from '../_components/DoorLink';
import PinPortrait from '../_components/pro/PinPortrait';
import Book from './Book';
import DarkRoom from './DarkRoom';

type Id = 'book' | 'dark' | 'pins';

function Out({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="link">
      {children}
    </a>
  );
}

const V2 = 'https://robwilsoncaldosa-v1.vercel.app';

const VERSIONS: { id: Id; since: string; tab: string; name: string; text: ReactNode; links: ReactNode[] }[] = [
  {
    id: 'book',
    since: 'January 2024',
    tab: 'Book',
    name: 'It began as a book.',
    text: 'My first portfolio, in plain HTML, CSS and JavaScript. Press it to turn a page.',
    links: [
      <Out key="open" href="https://robwilsoncaldosa.github.io/Portfolio/">Open the book</Out>,
      <Out key="code" href="https://github.com/robwilsoncaldosa/Portfolio">Read its code</Out>,
    ],
  },
  {
    id: 'dark',
    since: 'January 2025',
    tab: 'Dark room',
    name: 'Then I turned off the lights.',
    text: (
      <>
        My second, in Next.js, with a layout inspired by <Out href="https://brittanychiang.com/">Brittany Chiang</Out>. Move the light to
        see each company’s colours.
      </>
    ),
    links: [
      <Out key="open" href={V2}>Open version 2</Out>,
      <Out key="personal" href={`${V2}/personal?skipintro`}>Read its Personal page</Out>,
    ],
  },
  {
    id: 'pins',
    since: 'December 2026',
    tab: 'Pins',
    name: 'Now it is made of pins.',
    text: 'The one you are on. Touch them, they answer.',
    links: [
      <Link key="home" href="/" className="link">Back to the front page</Link>,
      <DoorLink key="after" to="after-hours" className="link">See After Hours</DoorLink>,
    ],
  },
];

const STAGE: Record<Id, () => ReactNode> = { book: () => <Book />, dark: () => <DarkRoom />, pins: () => <PinPortrait /> };

/**
 * All portfolios on one screen. The page turns into the one that is picked: its
 * colours run up from the tab, and it opens the way it was built.
 */
export default function Versions() {
  const [at, setAt] = useState(0);
  // What is still behind while the new colours run over it.
  const [ground, setGround] = useState<Id>('book');
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const { id } = VERSIONS[at];

  // The header takes its colours from what is under it, and only looks when the page moves.
  useEffect(() => {
    window.dispatchEvent(new Event('resize'));
  }, [ground]);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (at + step + VERSIONS.length) % VERSIONS.length;
    setAt(next);
    tabs.current[next]?.focus();
  };

  return (
    <section data-surface data-version={id} data-ground={ground} className="versions shell" aria-labelledby="versions-title">
      {ground !== id && (
        <div key={id} aria-hidden className="versions-wash" style={{ '--from': `${(at + 0.5) * (100 / 3)}%` } as CSSProperties} onAnimationEnd={() => setGround(id)} />
      )}

      <h1 id="versions-title" className="relative font-semibold text-ash">
        Every version of this site
      </h1>

      <div className="versions-body">
        <div key={id} className="versions-stage" data-stage={id}>
          {STAGE[id]()}
        </div>
        {VERSIONS.map((version) => (
          <div key={version.id} role="tabpanel" id={`version-${version.id}`} aria-labelledby={`tab-${version.id}`} hidden={version.id !== id} className="versions-words">
            <p className="text-ash">{version.since}</p>
            <h2 className="t-display mt-2 text-[clamp(2rem,4.3vw,4.4rem)]">{version.name}</h2>
            <p className="t-lead mt-4 max-w-[26rem] lg:mt-6">{version.text}</p>
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-accent lg:mt-7">
              {version.links.map((link, i) => (
                <li key={i}>{link}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div role="tablist" aria-label="Versions" className="versions-tabs" style={{ '--at': at } as CSSProperties} onKeyDown={onKeyDown}>
        {VERSIONS.map((version, i) => (
          <button
            key={version.id}
            ref={(node) => {
              tabs.current[i] = node;
            }}
            type="button"
            role="tab"
            id={`tab-${version.id}`}
            aria-selected={i === at}
            aria-controls={`version-${version.id}`}
            tabIndex={i === at ? 0 : -1}
            onClick={() => setAt(i)}
          >
            <span className="block text-xl font-semibold tracking-tight lg:text-2xl">{version.since.slice(-4)}</span>
            <span className="block">{version.tab}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

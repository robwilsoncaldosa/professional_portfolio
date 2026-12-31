'use client';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import { ENDING, EPISODES, GAMES, type EpisodeKey, type GameCopy } from '@/config/after-hours.config';
import { SITE } from '@/config/site.config';
import type { Meeting } from '@/lib/after-hours/meet';
import { settleBetweenScenes } from '@/lib/after-hours/settle';
import { createSampler } from '@/lib/after-hours/sampler';
import type { SceneSlot, Stage } from '@/lib/after-hours/stage';
import { HANDOVER, offsetFor, sceneProgress } from '@/lib/after-hours/timeline';
import { CODE, DOTS, GAMEPAD, SCOOTER, PULL_UP, glyphContours, toPath, type Glyph } from '@/lib/symbol-morph';
import DoorLink from '../../_components/DoorLink';
import TitleSequence, { type Rest } from './TitleSequence';
import { stopSting } from './sting';
import Trailer from './Trailer';

const GLYPHS: Record<EpisodeKey, Glyph> = { code: CODE, play: GAMEPAD, ride: SCOOTER, lift: PULL_UP };

/** The frame each episode shares with the scene before it. */
const MEETINGS: Record<EpisodeKey, Meeting> = { code: 'dots', play: 'screen', ride: 'light', lift: 'bar' };

const WORLDS: Record<EpisodeKey, SceneSlot['load']> = {
  code: () => import('@/lib/after-hours/episodes/code').then((m) => m.createCodeEpisode),
  play: () => import('@/lib/after-hours/episodes/play').then((m) => m.createPlayEpisode),
  ride: () => import('@/lib/after-hours/episodes/ride').then((m) => m.createRideEpisode),
  lift: () => import('@/lib/after-hours/episodes/lift').then((m) => m.createLiftEpisode),
};

/** What each episode reports live, in the order it is worth showing. */
const READOUT: Record<EpisodeKey, string[]> = {
  code: ['time', 'idea'],
  play: ['a', 'b'],
  ride: ['district', 'speed'],
  lift: ['day', 'reps'],
};
const SLOTS = [0, 1];

/** When a game's words show. The first is there from the start, the last stays to the end. */
const turn = ({ from, to }: GameCopy, index: number) =>
  ({ '--from': index ? from + 0.028 : -1, '--to': index < GAMES.length - 1 ? to - 0.02 : 9 }) as CSSProperties;
/** The length of a scene plus its share of the cut before it. */
const tall = (screens: number) => `${Math.round((screens + HANDOVER - 1) * 100)}svh`;
/** Without WebGL there is no scene to scroll through, so the games stand below each other. */
const STACKED = { '--turn': 1, gridArea: 'auto', marginBottom: '2.5rem' } as CSSProperties;

export default function Show() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  const [sound, setSound] = useState(false);
  const [current, setCurrent] = useState('opening');
  const [failed, setFailed] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  /** The game on screen in the Play episode, and the one whose trailer is open. */
  const [game, setGame] = useState(0);
  const [trailer, setTrailer] = useState<GameCopy | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const wantsSound = useRef(false);
  const rest = useRef<Rest>(null);

  useEffect(() => {
    const node = canvas.current;
    const main = root.current;
    if (!node || !main) return;
    let gone = false;
    const scene = (id: string) => main.querySelector<HTMLElement>(`[data-scene="${id}"]`)!;
    const slots = [...document.querySelectorAll<HTMLElement>('.ah-readout > span')];
    const steps = new Map(EPISODES.map(({ id }) => [id as string, document.getElementById(`step-${id}`)]));

    import('@/lib/after-hours/stage')
      .then(({ Stage }) => {
        if (gone) return;
        stage.current = new Stage(
          node,
          [
            { id: 'opening', element: scene('opening'), glyph: DOTS, load: () => import('@/lib/after-hours/episodes/opening').then((m) => m.createOpeningEpisode) },
            ...EPISODES.map(({ id }) => ({ id, element: scene(id), glyph: GLYPHS[id], meeting: MEETINGS[id], load: WORLDS[id] })),
            { id: 'credits', element: scene('credits'), glyph: DOTS, meeting: 'eyes', load: () => import('@/lib/after-hours/episodes/ending').then((m) => m.createEndingEpisode) },
          ],
          {
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            // What gets ready behind the first card: what comes first, then the slowest to build.
            // Someone who is saving data only gets what they scroll to.
            ahead: (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData ? ['opening'] : ['opening', 'code', 'lift', 'ride', 'play', 'credits'],
            report: ({ id, index, progress, readout }) => {
              setCurrent(id);
              if (id === 'play') setGame(GAMES.findLastIndex(({ from }) => progress >= from));
              steps.forEach((step, key) => {
                const at = EPISODES.findIndex((episode) => episode.id === key) + 1;
                step?.style.setProperty('--done', String(at < index ? 1 : at === index ? progress.toFixed(3) : 0));
              });
              if (readout?.page) scene(id).style.setProperty('--page', readout.page);
              const fields = READOUT[id as EpisodeKey] ?? [];
              slots.forEach((slot, at) => {
                const text = readout?.[fields[at]] ?? '';
                if (slot.textContent !== text) slot.textContent = text;
              });
            },
          }
        );
        stage.current.backstage = rest.current;
        // Someone may have asked for sound while this was still loading.
        if (audio.current) stage.current.setSound(wantsSound.current, audio.current);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const unsettle = still ? undefined : settleBetweenScenes([...main.querySelectorAll<HTMLElement>('[data-scene]')]);
    return () => {
      gone = true;
      unsettle?.();
      stage.current?.dispose();
      stage.current = null;
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  // Without a stage nobody tells the words when to come and go.
  useEffect(() => {
    const main = root.current;
    if (!failed || !main) return;
    let frame = 0;
    const follow = () => {
      frame = 0;
      main.querySelectorAll<HTMLElement>('[data-scene]').forEach((element, index) => {
        const { top, height } = element.getBoundingClientRect();
        element.style.setProperty('--p', sceneProgress(top, height, window.innerHeight, index === 0).toFixed(4));
      });
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(follow);
    };
    follow();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, [failed]);

  const turnSound = useCallback((on: boolean) => {
    const context = (audio.current ??= new AudioContext());
    wantsSound.current = on;
    if (!on) stopSting();
    stage.current?.setSound(on, context);
    setSound(on);
    return context;
  }, []);

  /** The film plays on its own. The show gets ready behind it, so that its first beat falls on the cut. */
  const filmSound = useCallback(() => {
    const context = (audio.current ??= new AudioContext());
    void context.resume();
    const ahead = createSampler(context, context.destination);
    void ahead.preload('show-bed', 'show-lock');
    return context;
  }, []);
  const startShow = useCallback(() => void turnSound(true), [turnSound]);

  const restShow = useCallback((next: Rest) => {
    rest.current = next;
    if (stage.current) stage.current.backstage = next;
  }, []);

  // Once the title sequence is over, keyboard users continue in the show.
  const introPlayed = useRef(false);
  useEffect(() => {
    if (introOpen) introPlayed.current = true;
    else if (introPlayed.current) root.current?.focus({ preventScroll: true });
  }, [introOpen]);

  /** Buttons that press on the picture itself, from the keyboard, a finger or a mouse. */
  const press: ComponentProps<'button'> = {
    onKeyDown: (event) => {
      if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return;
      event.preventDefault();
      stage.current?.hold(true);
    },
    onKeyUp: () => stage.current?.hold(false),
    onBlur: () => stage.current?.hold(false),
    // Screen readers click without pressing any key.
    onClick: () => {
      stage.current?.hold(true);
      setTimeout(() => stage.current?.hold(false), 250);
    },
  };

  const watch = (next: GameCopy | null) => {
    setTrailer(next);
    // The show goes quiet while a trailer plays.
    if (audio.current && sound) stage.current?.setSound(!next, audio.current);
  };

  const go = (id: string) => {
    // Far enough in for the words to have arrived.
    const scene = root.current?.querySelector(`[data-scene="${id}"]`);
    if (stage.current) stage.current.jump(id, 0.12);
    else if (scene && !failed) {
      const { top, height } = scene.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + top + offsetFor(0.12, height, window.innerHeight, false));
    } else scene?.scrollIntoView();
  };

  const games = (
    <div className="ah-games">
      {GAMES.map((item, index) => (
        <article
          key={item.id}
          className={`ah-game ah-${item.id}`}
          style={failed ? STACKED : turn(item, index)}
          inert={!failed && game !== index}
        >
          <h3>{item.name}</h3>
          <p>
            {item.text} <span className="whitespace-nowrap">In development.</span>
          </p>
          {!failed && (
            <p className="!mt-2 opacity-80">
              <span className="[@media(pointer:coarse)]:hidden">{item.hint.fine}</span>
              <span className="hidden [@media(pointer:coarse)]:inline">{item.hint.touch}</span>
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className="button bg-white text-black" aria-haspopup="dialog" onClick={() => watch(item)}>
              Watch the trailer
            </button>
            {!failed && (
              <button type="button" className="button bg-black/60 text-white" {...press}>
                {item.action}
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );

  return (
    <>
      <canvas ref={canvas} className="ah-canvas" aria-hidden />
      {failed && (
        <Image
          src="/personal/paper.webp"
          alt=""
          width={800}
          height={1200}
          sizes="(max-width: 767px) 100vw, 50vw"
          className="ah-still"
        />
      )}

      <header className="ah-top" inert={introOpen}>
        <DoorLink to="work" className="min-h-11 py-2 font-bold">
          Back to the day job
        </DoorLink>
        {current === 'ride' && !failed && (
          <label className="ah-views">
            Views <span aria-hidden>⌄</span>
            <select
              aria-label="Jump to a ride viewpoint"
              value=""
              onChange={(event) => stage.current?.jump('ride', Number(event.target.value))}
            >
              <option value="" disabled>Choose a view</option>
              <option value="0.12">Through the tunnel</option>
              <option value="0.345">The bay</option>
              <option value="0.615">The fish port</option>
              <option value="0.89">The lights</option>
              <option value="0.99">Rider’s view</option>
            </select>
          </label>
        )}
        {!failed && (
          <button type="button" className="min-h-11 px-1 font-bold" onClick={() => turnSound(!sound)}>
            {sound ? 'Sound on' : 'Sound off'}
          </button>
        )}
      </header>

      <main ref={root} id="content" tabIndex={-1} inert={introOpen} className="relative z-10 outline-none">
        <section data-scene="opening" className="ah-scene" style={{ height: '230svh' }} aria-labelledby="ah-title">
          <div className="ah-frame justify-end">
            <div className="ah-words" style={{ '--in': 1, '--leave': 0.5 } as CSSProperties}>
              <h1 id="ah-title" className="ah-show text-[min(clamp(4rem,15vw,15.5rem),27svh)]">
                After
                <br />
                Hours
              </h1>
              <p className="mt-6 max-w-[26rem] text-lg font-medium leading-snug md:text-xl">
                What {SITE.mark} does when the work day is over.{' '}
                {failed
                  ? 'The four episodes need WebGL, which this browser has switched off, so here is the short version.'
                  : 'Four episodes, one long cut, all drawn live in your browser. Scroll to start.'}
              </p>
            </div>
          </div>
        </section>

        {EPISODES.map((episode) => (
          <section
            key={episode.id}
            data-scene={episode.id}
            className={`ah-scene ah-${episode.id}`}
            style={{ height: failed ? '130svh' : tall(episode.length), '--page': failed ? 1 : 0 } as CSSProperties}
            aria-labelledby={`ah-${episode.id}`}
          >
            <div className="ah-frame">
              <div className="ah-words max-w-[34rem]" style={{ '--enter': episode.enter, '--leave': episode.leave } as CSSProperties}>
                <h2 id={`ah-${episode.id}`} className="ah-title">
                  <span>{episode.title}</span>
                </h2>
                {episode.text.map((line) => (
                  <p key={line} className="ah-text mt-5 max-w-[26rem]">
                    <span>{line}</span>
                  </p>
                ))}
                {episode.id === 'play' ? games : !failed && (
                  <>
                    {episode.id === 'ride' && (
                      <p className="ah-text mt-4 hidden motion-reduce:block">Scroll or choose a stop under Views.</p>
                    )}
                    <p className={`ah-text mt-4 max-w-[26rem] ${episode.id === 'ride' ? 'motion-reduce:hidden' : ''}`}>
                      <span className="[@media(pointer:coarse)]:hidden">{episode.hint.fine}</span>
                      <span className="hidden [@media(pointer:coarse)]:inline">{episode.hint.touch}</span>
                    </p>
                    <button
                      type="button"
                      className={`ah-act button bg-signal-deep text-white ${episode.id === 'ride' ? 'motion-reduce:hidden' : ''}`}
                      {...press}
                    >
                      {episode.action}
                    </button>
                  </>
                )}
              </div>
              {episode.closing && (
                <p className="ah-closing">
                  {episode.closing}
                </p>
              )}
            </div>
          </section>
        ))}

        <section data-scene="credits" className="ah-scene" style={{ height: failed ? '100svh' : '240svh' }} aria-labelledby="ah-name">
          <div className="ah-frame justify-end landscape:justify-center">
            <div className={`ah-words ah-ending [--leave:9] ${failed ? '' : 'landscape:ml-[52%]'}`} style={{ '--in': failed ? 1 : 'clamp(0, calc((var(--p) - 0.22) * 7), 1)' } as CSSProperties}>
              <h2 id="ah-name" className="ah-show ah-name">
                Rob Wilson
                <br />
                Abejo
                <br />
                Caldosa
              </h2>
              <p className="mt-6 max-w-[25rem] text-lg font-medium leading-snug md:mt-8 md:text-xl">{ENDING.fact}</p>
              <ul className="mt-7 flex flex-wrap items-center gap-3 md:mt-9 md:text-lg">
                <li>
                  <a
                    href={`mailto:${SITE.email}?subject=${encodeURIComponent(ENDING.subject)}`}
                    className="button bg-signal-deep text-white"
                    onPointerEnter={() => stage.current?.cue('email')}
                    onPointerLeave={() => stage.current?.cue('')}
                    onFocus={() => stage.current?.cue('email')}
                    onBlur={() => stage.current?.cue('')}
                  >
                    {ENDING.email}
                  </a>
                </li>
                <li>
                  <DoorLink to="work" className="button bg-white text-black">
                    Back to the day job
                  </DoorLink>
                </li>
              </ul>
              <p className="mt-6 text-white/80">
                <a href="/after-hours/audio/CREDITS.md" target="_blank" rel="noopener" className="link">
                  Who recorded the sounds
                </a>
              </p>
            </div>
          </div>
        </section>
      </main>

      <nav className="ah-bar" aria-label="Episodes" inert={introOpen}>
        <ol className="flex gap-1 sm:gap-7">
          {EPISODES.map(({ id, label }) => (
            <li key={id}>
              <button id={`step-${id}`} type="button" className="ah-step" aria-current={current === id} onClick={() => go(id)} aria-label={label}>
                <svg aria-hidden viewBox="-1.25 -1.25 2.5 2.5" className="h-7 w-7">
                  <path d={toPath(glyphContours(GLYPHS[id]))} fill="currentColor" />
                </svg>
                <span className="hidden sm:inline">{label}</span>
              </button>
            </li>
          ))}
        </ol>
        <p className="ah-readout" aria-hidden>
          {SLOTS.map((slot) => (
            <span key={slot} />
          ))}
        </p>
      </nav>

      {trailer && <Trailer game={trailer} onClose={() => watch(null)} />}

      <TitleSequence onSound={filmSound} onStart={startShow} onOpenChange={setIntroOpen} onRest={restShow} />
    </>
  );
}

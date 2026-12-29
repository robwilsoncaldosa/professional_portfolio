'use client';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { CREDITS, EPISODES, ON_ROTATION, type EpisodeKey } from '@/config/after-hours.config';
import { SITE } from '@/config/site.config';
import type { SceneSlot, Stage } from '@/lib/after-hours/stage';
import { CODE, DUMBBELL, GAMEPAD, MOTORCYCLE, PLUS, glyphContours, toPath, type Glyph } from '@/lib/symbol-morph';
import DoorLink from '../../_components/DoorLink';
import TitleSequence from './TitleSequence';

const GLYPHS: Record<EpisodeKey, Glyph> = { code: CODE, play: GAMEPAD, ride: MOTORCYCLE, lift: DUMBBELL };

const WORLDS: Record<EpisodeKey, SceneSlot['load']> = {
  code: () => import('@/lib/after-hours/episodes/code').then((m) => m.createCodeEpisode),
  play: () => import('@/lib/after-hours/episodes/play').then((m) => m.createPlayEpisode),
  ride: () => import('@/lib/after-hours/episodes/ride').then((m) => m.createRideEpisode),
  lift: () => import('@/lib/after-hours/episodes/lift').then((m) => m.createLiftEpisode),
};

/** What each episode reports live, in the order it is worth showing. */
const READOUT: Record<EpisodeKey, { key: string; label: string }[]> = {
  code: [{ key: 'time', label: '' }],
  play: [
    { key: 'sent', label: 'Squads' },
    { key: 'held', label: 'Turned back' },
    { key: 'wave', label: 'Wave' },
    { key: 'next', label: '' },
  ],
  ride: [
    { key: 'speed', label: '' },
    { key: 'place', label: '' },
  ],
  lift: [
    { key: 'rep', label: '' },
    { key: 'load', label: 'Effort' },
  ],
};
const SLOTS = [0, 1, 2, 3];

export default function Show() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  const [sound, setSound] = useState(false);
  const [current, setCurrent] = useState('opening');
  const [failed, setFailed] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const wantsSound = useRef(false);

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
        const portrait = (mode: 'opening' | 'credits'): SceneSlot['load'] => () =>
          import('@/lib/after-hours/episodes/portrait').then((m) => m.createPortraitEpisode(mode));
        stage.current = new Stage(
          node,
          [
            { id: 'opening', element: scene('opening'), glyph: PLUS, load: portrait('opening') },
            ...EPISODES.map(({ id }) => ({ id, element: scene(id), glyph: GLYPHS[id], load: WORLDS[id] })),
            { id: 'credits', element: scene('credits'), glyph: PLUS, load: portrait('credits') },
          ],
          {
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            report: ({ id, index, progress, readout }) => {
              setCurrent(id);
              steps.forEach((step, key) => {
                const at = EPISODES.findIndex((episode) => episode.id === key) + 1;
                step?.style.setProperty('--done', String(at < index ? 1 : at === index ? progress.toFixed(3) : 0));
              });
              if (readout?.page) scene(id).style.setProperty('--page', readout.page);
              const fields = READOUT[id as EpisodeKey] ?? [];
              slots.forEach((slot, at) => {
                const field = fields[at];
                const value = field && readout?.[field.key];
                const text = value ? `${field.label} ${value}`.trim() : '';
                if (slot.textContent !== text) slot.textContent = text;
              });
            },
          }
        );
        // Someone may have asked for sound while this was still loading.
        if (audio.current) stage.current.setSound(wantsSound.current, audio.current);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });

    // The words follow the scroll itself, every frame, not the 11 Hz report.
    let frame = 0;
    const scenes = [...main.querySelectorAll<HTMLElement>('[data-scene]')];
    const follow = () => {
      frame = 0;
      const vh = window.innerHeight;
      for (const element of scenes) {
        const box = element.getBoundingClientRect();
        if (box.bottom < -vh || box.top > vh * 2) continue;
        element.style.setProperty('--p', Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - vh))).toFixed(4));
      }
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(follow);
    };
    follow();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      stage.current?.dispose();
      stage.current = null;
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  const turnSound = useCallback((on: boolean) => {
    const context = (audio.current ??= new AudioContext());
    wantsSound.current = on;
    stage.current?.setSound(on, context);
    setSound(on);
    return context;
  }, []);

  // Once the title sequence is over, keyboard users continue in the show.
  const introPlayed = useRef(false);
  useEffect(() => {
    if (introOpen) introPlayed.current = true;
    else if (introPlayed.current) root.current?.focus({ preventScroll: true });
  }, [introOpen]);

  const go = (id: string) => {
    const element = root.current?.querySelector(`[data-scene="${id}"]`);
    if (!element) return;
    const box = element.getBoundingClientRect();
    // Far enough in for the words to have arrived.
    const top = box.top + window.scrollY + (box.height - window.innerHeight) * 0.15;
    window.scrollTo({ top, behavior: 'instant' });
  };

  return (
    <>
      <canvas ref={canvas} className="ah-canvas" aria-hidden />
      {failed && (
        <Image
          src="/personal/portrait.webp"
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
        {!failed && (
          <button type="button" className="min-h-11 px-1 font-bold" onClick={() => turnSound(!sound)}>
            {sound ? 'Sound on' : 'Sound off'}
          </button>
        )}
      </header>

      <main ref={root} id="content" tabIndex={-1} inert={introOpen} className="relative z-10 outline-none">
        <section data-scene="opening" className="ah-scene" style={{ height: '190svh' }} aria-labelledby="ah-title">
          <div className="ah-frame justify-end">
            <div className="ah-words" style={{ '--in': 1, '--leave': 0.5 } as CSSProperties}>
              <h1 id="ah-title" className="ah-show text-[min(clamp(4rem,15vw,15.5rem),27svh)]">
                After
                <br />
                Hours
              </h1>
              <p className="mt-6 max-w-[26rem] text-lg font-medium leading-snug md:text-xl">
                What Rob Caldosa does when the laptop should be closed.{' '}
                {failed
                  ? 'The four episodes need WebGL, which this browser has switched off, so here is the short version.'
                  : 'Four episodes, four art styles, all drawn live in your browser. Scroll to start.'}
              </p>
            </div>
          </div>
        </section>

        {EPISODES.map((episode) => (
          <section
            key={episode.id}
            data-scene={episode.id}
            className={`ah-scene ah-${episode.id}`}
            style={{ height: failed ? '130svh' : `${episode.length * 100}svh`, '--page': failed ? 1 : 0 } as CSSProperties}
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
                {!failed && (
                  <>
                    <p className="ah-text mt-4">
                      <span className="[@media(pointer:coarse)]:hidden">{episode.hint.fine}</span>
                      <span className="hidden [@media(pointer:coarse)]:inline">{episode.hint.touch}</span>
                    </p>
                    <button
                      type="button"
                      className="ah-act button bg-signal-deep text-white"
                      onKeyDown={(event) => {
                        if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return;
                        event.preventDefault();
                        stage.current?.hold(true);
                      }}
                      onKeyUp={() => stage.current?.hold(false)}
                      onBlur={() => stage.current?.hold(false)}
                      // Screen readers click without pressing any key.
                      onClick={() => {
                        stage.current?.hold(true);
                        setTimeout(() => stage.current?.hold(false), 250);
                      }}
                    >
                      {episode.action}
                    </button>
                  </>
                )}
              </div>
              {episode.id === 'play' && (
                <p
                  className="ah-text ah-words absolute bottom-[calc(var(--letterbox)+2rem)] max-w-[58rem] pr-[var(--gutter)]"
                  style={{ '--in': 'clamp(0, calc((var(--p) - 0.6) * 12), 1)', '--leave': 0.97 } as CSSProperties}
                >
                  <span>On rotation: {ON_ROTATION.join(', ')}.</span>
                </p>
              )}
            </div>
          </section>
        ))}

        <section data-scene="credits" className="ah-scene" style={{ height: '260svh' }} aria-labelledby="ah-credits">
          <div className="ah-frame justify-end landscape:justify-center">
            <div className={`ah-words ah-credits [--leave:9] ${failed ? '' : 'landscape:ml-[60%]'}`} style={{ '--in': 'clamp(0, calc((var(--p) - 0.3) * 5), 1)' } as CSSProperties}>
              <h2 id="ah-credits" className="sr-only">
                Credits
              </h2>
              <dl className="space-y-2.5 md:space-y-4">
                {CREDITS.map(({ role, name }) => (
                  <div key={role}>
                    <dt className="text-white/80">{role}</dt>
                    <dd className="text-lg font-extrabold leading-tight tracking-tight [font-stretch:115%] md:text-2xl">{name}</dd>
                  </div>
                ))}
              </dl>
              <ul className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 md:mt-9 md:text-lg">
                <li>
                  <DoorLink to="work" className="button bg-signal-deep text-white">
                    Back to the day job
                  </DoorLink>
                </li>
                <li>
                  <a href={SITE.github} target="_blank" rel="noopener noreferrer" className="link">
                    GitHub
                  </a>
                </li>
                <li>
                  <a href={SITE.facebook} target="_blank" rel="noopener noreferrer" className="link">
                    Facebook
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      <nav className="ah-bar" aria-label="Episodes" inert={introOpen}>
        <ol className="flex gap-3 sm:gap-7">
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

      <TitleSequence onSound={() => turnSound(true)} onOpenChange={setIntroOpen} />
    </>
  );
}

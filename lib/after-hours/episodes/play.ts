import { NoColorSpace, WebGLRenderTarget } from 'three';
import { createSampler, type Loop, type Sampler } from '../sampler';
import type { EpisodeAudio, EpisodeFactory, Frame } from '../types';
import { smooth, type Chapter, type ChapterContext } from './play/chapter';
import { rehearse } from './opening/rehearse';
import { Handover } from './play/handover';

/**
 * PLAY. Three small playable moments out of the three games Rob is making, one
 * after the other on one scroll. Each game keeps its own look and its own rules;
 * this file only loads them, hands over between them and mixes their sound.
 */

interface Slot {
  /** Where this game ends. The page's words and trailer buttons use the same numbers. */
  until: number;
  create: (context: ChapterContext) => Promise<Chapter>;
  music: 'play-bagani' | 'play-trash' | 'play-balay';
  loudness: number;
  chapter?: Chapter;
  loading?: Promise<void>;
}

/** The change takes this much scroll on each side of a boundary. */
const EDGE = 0.042;

export const createPlayEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const slots: Slot[] = [
    { until: 0.34, music: 'play-bagani', loudness: 0.5, create: (context) => import('./play/bagani').then((m) => m.createBagani(context)) },
    { until: 0.67, music: 'play-trash', loudness: 0.5, create: (context) => import('./play/harbour').then((m) => m.createHarbour(context)) },
    { until: 1, music: 'play-balay', loudness: 0.45, create: (context) => import('./play/sala').then((m) => m.createSala(context)) },
  ];
  const handover = new Handover();
  const half = () => new WebGLRenderTarget(2, 2, { colorSpace: NoColorSpace });
  const halves = [half(), half()];
  /** Which game the first of them shows, or -1. */
  let kept = -1;
  let sampler: Sampler | null = null;
  let gone = false;
  let size = { width: 2, height: 2 };
  let progress = 0;
  let time = 0;

  const context: ChapterContext = { renderer, quality, reducedMotion, cue: (name, shot) => sampler?.shot(name, shot) };

  const ready = (slot: Slot | undefined) => {
    if (!slot) return undefined;
    slot.loading ??= slot.create(context).then(async (chapter) => {
      chapter.resize(64, 40);
      const first: Frame = { time: 0, dt: 1 / 60, progress: 0, velocity: 0, enter: 0, leave: 0, next: null, spread: [1, 1], pointer: { x: 0, y: 0, down: false }, width: 64, height: 40, aspect: 1.6 };
      await rehearse(renderer, chapter.shaders, (target) => {
        chapter.update(first, 0);
        chapter.render(target);
      });
      if (gone) return chapter.dispose();
      chapter.resize(size.width, size.height);
      slot.chapter = chapter;
    });
    return slot.loading;
  };
  const report = (error: unknown) => console.error('After Hours: a game could not start', error);

  /** Which game is on, and how far the change to the next one is (0..1), if there is one. */
  const where: { from: number; change: number | null } = { from: 0, change: null };
  const stand = () => {
    where.from = 0;
    while (where.from < slots.length - 1 && progress >= slots[where.from].until + EDGE) where.from++;
    const past = progress - slots[where.from].until + EDGE;
    where.change = where.from < slots.length - 1 && past > 0 ? past / (EDGE * 2) : null;
    return where;
  };
  const run = (index: number, frame: Frame) => {
    const begin = index ? slots[index - 1].until : 0;
    slots[index].chapter?.update(frame, (progress - begin) / (slots[index].until - begin));
  };
  /** The game that answers the visitor: during a change, the one that is still or already to be seen. */
  const current = () => {
    const { from, change } = stand();
    return slots[change !== null && change > 0.5 ? from + 1 : from];
  };

  const draw = (slot: Slot, target: WebGLRenderTarget | null) => {
    if (slot.chapter) return slot.chapter.render(target);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x05070a, 1);
    renderer.clear();
  };

  return {
    async load() {
      await ready(slots[0]);
      await rehearse(renderer, [handover.material], (target) => handover.render(renderer, target, halves[0], halves[1], 0.5, 0, false));
    },

    resize(width, height) {
      size = { width, height };
      halves.forEach((target) => target.setSize(width, height));
      kept = -1;
      slots.forEach(({ chapter }) => chapter?.resize(width, height));
    },

    update(frame) {
      ({ progress, time } = frame);
      const { from, change } = stand();
      const start = from ? slots[from - 1].until : 0;
      ready(slots[from])?.catch(report);
      // The next game is fetched once this one is under way, not all three at the door.
      if (progress > start + 0.04) ready(slots[from + 1])?.catch(report);
      run(from, frame);
      if (change !== null) run(from + 1, frame);
    },

    render(target) {
      const { from, change } = stand();
      if (change === null) {
        draw(slots[from], target);
        return;
      }
      // Only ever one game is drawn. In the sea they are never seen together, and after
      // the brownout the first one is an afterimage, which stands still anyway.
      const dark = from === 1;
      if (change < (dark ? 0.44 : 0.5) || (dark && kept !== from)) {
        draw(slots[from], halves[0]);
        kept = from;
      }
      if (change >= 0.5) draw(slots[from + 1], halves[1]);
      handover.render(renderer, target, halves[0], halves[1], change, time, dark);
    },

    press: (frame) => current().chapter?.press(frame),

    readout: () => current().chapter?.readout() ?? {},

    audio(audioContext, out): EpisodeAudio {
      const voice = createSampler(audioContext, out);
      sampler = voice;
      const loops: (Loop | undefined)[] = [];
      return {
        update(frame: Frame, level: number) {
          slots.forEach((slot, i) => {
            const begin = i ? slots[i - 1].until : -1;
            const end = i < slots.length - 1 ? slot.until : 2;
            const near = frame.progress > begin - 0.08 && frame.progress < end + EDGE;
            if (near && level > 0.02) loops[i] ??= voice.loop(slot.music);
            // The brownout takes the music with it, so the house starts in silence.
            const fadeIn = i === 2 ? smooth(begin + 0.012, begin + 0.06, frame.progress) : smooth(begin - EDGE, begin + EDGE, frame.progress);
            const fadeOut = i === 1 ? smooth(end - EDGE * 0.2, end - EDGE * 0.9, frame.progress) : 1 - smooth(end - EDGE, end + EDGE, frame.progress);
            loops[i]?.level(slot.loudness * fadeIn * fadeOut, i === 1 && fadeOut < 1 ? 0.08 : 0.5);
          });
        },
        dispose() {
          sampler = null;
          voice.dispose();
        },
      };
    },

    dispose() {
      gone = true;
      slots.forEach(({ chapter }) => chapter?.dispose());
      halves.forEach((target) => target.dispose());
      handover.dispose();
    },
  };
};

import { NoColorSpace, WebGLRenderTarget } from 'three';
import { createSampler, type Loop, type Sampler } from '../sampler';
import type { EpisodeAudio, EpisodeFactory, Frame } from '../types';
import { compileAll, smooth, type Chapter, type ChapterContext } from './play/chapter';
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
const EDGE = 0.03;

export const createPlayEpisode: EpisodeFactory = ({ renderer, quality, reducedMotion }) => {
  const slots: Slot[] = [
    { until: 0.34, music: 'play-bagani', loudness: 0.5, create: (context) => import('./play/bagani').then((m) => m.createBagani(context)) },
    { until: 0.67, music: 'play-trash', loudness: 0.5, create: (context) => import('./play/harbour').then((m) => m.createHarbour(context)) },
    { until: 1, music: 'play-balay', loudness: 0.45, create: (context) => import('./play/sala').then((m) => m.createSala(context)) },
  ];
  const handover = new Handover();
  let halves: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  let sampler: Sampler | null = null;
  let gone = false;
  let size = { width: 2, height: 2 };
  let progress = 0;
  let time = 0;

  const context: ChapterContext = { renderer, quality, reducedMotion, cue: (name, shot) => sampler?.shot(name, shot) };

  const ready = (slot: Slot | undefined) => {
    if (!slot) return undefined;
    slot.loading ??= slot.create(context).then(async (chapter) => {
      await Promise.all([chapter.compile(), compileAll(renderer, [handover.material])]);
      if (gone) return chapter.dispose();
      // One tiny picture nobody sees: the graphics card gets everything ready now, not on arrival.
      const spare = new WebGLRenderTarget(64, 40, { colorSpace: NoColorSpace, depthBuffer: false });
      chapter.resize(64, 40);
      chapter.update({ time: 0, dt: 0, progress, velocity: 0, enter: 0, pointer: { x: 0, y: 0, down: false }, width: 64, height: 40, aspect: 1.6 }, 0);
      chapter.render(spare);
      spare.dispose();
      chapter.resize(size.width, size.height);
      slot.chapter = chapter;
    });
    return slot.loading;
  };
  const report = (error: unknown) => console.error('After Hours: a game could not start', error);

  /** Which game is on, and how far the change to the next one is (0..1), if there is one. */
  const stand = () => {
    const near = slots.findIndex(({ until }, i) => i < slots.length - 1 && Math.abs(progress - until) < EDGE);
    if (near >= 0) return { from: near, change: (progress - slots[near].until + EDGE) / (EDGE * 2) };
    return { from: Math.max(0, slots.findIndex(({ until }) => progress <= until)), change: null };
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
    load: async () => ready(slots[0]),

    resize(width, height) {
      size = { width, height };
      halves?.forEach((half) => half.setSize(width, height));
      slots.forEach(({ chapter }) => chapter?.resize(width, height));
    },

    update(frame) {
      ({ progress, time } = frame);
      const { from, change } = stand();
      const start = from ? slots[from - 1].until : 0;
      ready(slots[from])?.catch(report);
      // The next game is fetched once this one is under way, not all three at the door.
      if (progress > start + 0.04) ready(slots[from + 1])?.catch(report);
      const run = (index: number) => {
        const begin = index ? slots[index - 1].until : 0;
        slots[index].chapter?.update(frame, (progress - begin) / (slots[index].until - begin));
      };
      run(from);
      if (change !== null) run(from + 1);
    },

    render(target) {
      const { from, change } = stand();
      if (change === null) {
        draw(slots[from], target);
        return;
      }
      const make = () => new WebGLRenderTarget(size.width, size.height, { colorSpace: NoColorSpace, depthBuffer: false });
      halves ??= [make(), make()];
      draw(slots[from], halves[0]);
      draw(slots[from + 1], halves[1]);
      handover.render(renderer, target, halves[0], halves[1], change, time, from === 1);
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
      halves?.forEach((half) => half.dispose());
      handover.dispose();
    },
  };
};

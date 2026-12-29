import type { EpisodeAudio } from '../../types';
import { createSampler, type Loop } from '../../sampler';
import { clamp01, mix, smooth } from './math';
import { landedAt, limitAt, onBarAt, pullAt, workAt } from './story';

/** What the sound needs to know about him. */
export interface Effort {
  /** How hard he is working, by scroll or by hand, 0..1. */
  readonly strain: number;
  readonly grab: number;
  readonly pull: number;
  /** Falling to the ground after the visitor let go, 0..1. */
  readonly drop: number;
  readonly cleared: boolean;
}

/** A piano that waits for him, his heart and his breath. The drums only join once they are earned. */
export function createLiftAudio(context: AudioContext, out: AudioNode, him: Effort): EpisodeAudio {
  const sampler = createSampler(context, out);
  const heart = sampler.loop('lift-heart', 0);
  let music: { low: Loop; high: Loop } | null = null;
  let gone = false;
  // Both parts are one recording: they have to start in the same moment.
  void sampler.preload('lift-music', 'lift-music-high').then(() => {
    if (!gone) music = { low: sampler.loop('lift-music'), high: sampler.loop('lift-music-high') };
  });
  void sampler.preload('lift-bar', 'lift-land', 'lift-effort', 'lift-in', 'lift-out', 'lift-done');

  let onBar = false;
  let grounded = false;
  let done = false;
  let up = false;
  /** Out of breath: rises with the work, takes a while to leave again. */
  let spent = 0;
  let last = context.currentTime;
  let nextBreath = 0;
  let breathIn = true;
  let nextEffort = 0;

  return {
    update({ progress: p }, level) {
      const now = context.currentTime;
      const dt = Math.min(0.1, now - last);
      last = now;
      if (level < 0.02) return;

      const height = Math.max(pullAt(p), him.pull * him.grab);
      const earned = p < 0.66 ? 0 : him.cleared ? 1 : smooth(height, 0.25, 0.9);
      if (music) {
        const way = smooth(p, 0.3, 0.8);
        music.low.level(mix(0.3, 0.52, way), 1.5);
        music.low.tone(mix(1500, 14000, way * way));
        music.high.level(0.5 * earned, earned > 0.5 ? 1.2 : 3);
      }

      const { strain } = him;
      spent = clamp01(spent + dt * (strain > spent ? (strain - spent) * 0.9 : -0.09));
      heart.level(0.6 * smooth(spent, 0.12, 0.8), 0.6);
      heart.rate(mix(0.82, 1.25, spent));

      const holding = onBarAt(p) || him.grab > 0.85;
      if (holding && !onBar) sampler.shot('lift-bar', { gain: 0.6, rate: 0.96 + Math.random() * 0.08 });
      onBar = holding;
      const down = landedAt(p) > 0 || him.drop > 0;
      if (down && !grounded) {
        sampler.shot('lift-land', { gain: 0.7 });
        nextBreath = now + 0.25;
        breathIn = false;
      }
      grounded = down;

      if (him.cleared && !done && p > 0.66) {
        done = true;
        sampler.shot('lift-done', { gain: 0.7 });
      } else if (p < 0.5) done = false;

      // In the panels every repetition is one breath out.
      const work = workAt(p);
      if (work > 0.6 && !up) sampler.shot('lift-out', { gain: 0.16 + Math.random() * 0.08, rate: 1.06 + Math.random() * 0.12, pan: 0.25 });
      up = work > 0.6 || (up && work > 0.4);

      const near = strain * smooth(height / limitAt(p), 0.6, 0.95);
      if (near > 0.85 && now > nextEffort) {
        sampler.shot('lift-effort', { gain: 0.5, rate: 0.95 + Math.random() * 0.1 });
        nextEffort = now + 7 + Math.random() * 4;
        nextBreath = now + 1.6;
        breathIn = false;
      }
      // Breath is only heard when he needs it, and held while he pulls his hardest.
      if (now > nextBreath && spent > 0.16 && work === 0 && strain < 0.8) {
        sampler.shot(breathIn ? 'lift-in' : 'lift-out', { gain: mix(0.18, 0.5, spent) * (breathIn ? 0.8 : 1), rate: mix(0.94, 1.08, spent) });
        nextBreath = now + mix(2.1, 1.05, spent) * (breathIn ? 0.75 : 1.25);
        breathIn = !breathIn;
      }
    },
    dispose() {
      gone = true;
      sampler.dispose();
    },
  };
}

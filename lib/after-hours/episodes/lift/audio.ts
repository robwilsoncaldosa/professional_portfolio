import type { EpisodeAudio } from '../../types';
import { createSampler, type Loop } from '../../sampler';
import { clamp01, mix, smooth } from './math';
import { FREEZE, grippedAt, landedAt, limitAt, onBarAt, pullAt, tearAt, workAt } from './story';
import { AWAKE, breathAt, holdsAt, stepAt } from './truth';

/** What the sound needs to know about him. */
export interface Effort {
  /** How hard he is working, by scroll or by hand, 0..1. */
  readonly strain: number;
  readonly grab: number;
  readonly pull: number;
  /** Falling to the ground after the visitor let go, 0..1. */
  readonly drop: number;
  /** How far his shadow has him, and how far he is up from the bed, 0..1. */
  readonly pulled: number;
  readonly up: number;
}

/**
 * The dream has a piano and then drums, more of both than a man's training
 * deserves. The tear stops all of it. Awake there is a room, a clock, his
 * breath, and very little piano once he is on his feet.
 */
export function createLiftAudio(context: AudioContext, out: AudioNode, him: Effort): EpisodeAudio {
  const sampler = createSampler(context, out);
  const heart = sampler.loop('lift-heart', 0);
  const room = sampler.loop('lift-room');
  let music: { low: Loop; high: Loop } | null = null;
  let gone = false;
  // Both parts are one recording: they have to start in the same moment.
  void sampler.preload('lift-music', 'lift-music-high').then(() => {
    if (!gone) music = { low: sampler.loop('lift-music'), high: sampler.loop('lift-music-high') };
  });
  void sampler.preload('lift-bar', 'lift-land', 'lift-effort', 'lift-in', 'lift-out', 'lift-done', 'lift-snap');

  /** True in the moment a condition starts to hold. */
  const watch = () => {
    let was = true;
    return (is: boolean) => {
      const starts = is && !was;
      was = is;
      return starts;
    };
  };
  const [grips, lands, tears, clears, sinks, rises, stands, takes, breathes] = Array.from({ length: 9 }, watch);
  let steps = 0;
  let up = false;
  /** Out of breath: rises with the work, takes a while to leave again. */
  let spent = 0;
  let last = context.currentTime;
  let nextBreath = 0;
  let breathIn = true;
  let nextEffort = 0;

  return {
    update({ progress: p, enter, leave }, level) {
      const now = context.currentTime;
      const dt = Math.min(0.1, now - last);
      last = now;
      if (level < 0.02) return;

      const awake = p >= AWAKE;
      const torn = tearAt(p) > 0;
      const { strain, pulled } = him;
      const height = Math.max(pullAt(p), him.pull * him.grab);
      if (tears(torn)) sampler.shot('lift-snap', { gain: 0.8 });
      if (music) {
        const way = smooth(p, 0.12, 0.5);
        const begin = awake ? smooth(him.up, 0.5, 1) * (1 - leave) : 0;
        music.low.level(torn ? 0.24 * begin : mix(0.5, 0.62, way) * smooth(enter, 0.3, 0.7), torn && !awake ? 0.05 : 1.5);
        music.low.tone(torn ? 1100 : mix(1500, 14000, way * way));
        music.high.level(torn ? 0 : 0.5 * smooth(p, 0.26, 0.5), torn ? 0.05 : 1.2);
      }
      room.level(awake ? 0.42 * (1 - smooth(leave, 0.1, 0.27)) : 0, 0.15);

      spent = torn && !awake ? 0 : clamp01(spent + dt * (strain > spent ? (strain - spent) * 0.9 : -0.09));
      heart.level(awake ? 0.42 * pulled : torn ? 0 : 0.6 * smooth(spent, 0.12, 0.8), torn && !awake ? 0.05 : 0.6);
      heart.rate(awake ? mix(0.7, 0.95, him.up) : mix(0.82, 1.25, spent));

      if (awake) {
        if (sinks(p > 0.728)) sampler.shot('lift-out', { gain: 0.42, rate: 0.86 });
        if (rises(him.up > 0.2)) sampler.shot('lift-effort', { gain: 0.36, rate: 0.9 });
        if (stands(him.up > 0.93)) sampler.shot('lift-out', { gain: 0.3 });
        const step = stepAt(p);
        if (step > steps) sampler.shot('lift-land', { gain: 0.2, rate: 1.15 + Math.random() * 0.1 });
        steps = step;
        if (takes(holdsAt(p))) sampler.shot('lift-bar', { gain: 0.55, rate: 0.9 });
        if (breathes(breathAt(p) > 0.1)) sampler.shot('lift-in', { gain: 0.75, rate: 0.9 });
        return;
      }

      const holding = grippedAt(enter) && (onBarAt(p) || him.grab > 0.85);
      if (grips(holding)) sampler.shot('lift-bar', { gain: enter < 1 ? 0.8 : 0.6, rate: 0.96 + Math.random() * 0.08 });
      const down = landedAt(p) > 0 || him.drop > 0;
      if (lands(down)) {
        sampler.shot('lift-land', { gain: 0.7 });
        nextBreath = now + 0.25;
        breathIn = false;
      }
      if (clears(p > 0.47 && height > 0.9)) sampler.shot('lift-done', { gain: 0.4 });
      if (torn || p >= FREEZE) return;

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

import type { EpisodeAudio } from '../../types';
import { createSampler } from '../../sampler';

/** What the scooter is doing right now, written by the episode every frame. */
export interface RideSound {
  /** Metres per second. */
  speed: number;
  /** 0..1, the visitor holding the throttle. */
  gas: number;
  /** 1 once the engine has been started. */
  running: number;
  /** 1 between the houses in Pasil, 0 on the open road. */
  street: number;
  /** 0..1, how far the camera has been left behind at the end. */
  away: number;
  /** Side of the last vehicle that went by, and a count that rises with each one. */
  passes: number;
  passSide: number;
  passGain: number;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export function createRideAudio(context: AudioContext, out: AudioNode, read: () => RideSound): EpisodeAudio {
  const sampler = createSampler(context, out);
  const music = sampler.loop('ride-music');
  const engine = sampler.loop('ride-engine', 0);
  const wind = sampler.loop('ride-wind');
  const sea = sampler.loop('ride-sea');
  const pasil = sampler.loop('ride-pasil');
  sampler.preload('ride-start', 'ride-pass');
  let started = read().running > 0;
  let passes = read().passes;
  let clock = 0;

  return {
    update(frame, level) {
      const s = read();
      const live = level > 0.02;
      if (s.running > 0 && !started && live) sampler.shot('ride-start', { gain: 0.6 * level, pan: 0.2 });
      started = s.running > 0;
      if (s.passes !== passes && live && s.passGain > 0) {
        sampler.shot('ride-pass', { gain: s.passGain * level * (1 - s.away), pan: s.passSide * 0.7, rate: 0.94 + 0.12 * ((s.passes * 0.618) % 1) });
      }
      passes = s.passes;

      // Parameters glide on their own; ten updates a second is plenty.
      clock += frame.dt;
      if (clock < 0.1) return;
      clock = 0;
      const pace = Math.min(s.speed / 14, 1.5);
      const near = 1 - s.away * 0.85;
      engine.rate(0.72 + 0.46 * pace + 0.14 * s.gas);
      engine.level(s.running * level * near * (0.16 + 0.10 * pace + 0.12 * s.gas), 0.3);
      engine.tone(mix(7000, 900, s.away));
      wind.level(level * near * 0.34 * Math.min(pace, 1.3) ** 1.6, 0.5);
      sea.level(level * (1 - s.street) * mix(0.26, 0.42, s.away), 1.2);
      pasil.level(level * s.street * 0.36, 0.8);
      music.level(level * mix(0.34, 0.5, 1 - s.street), 1.5);
    },
    dispose: () => sampler.dispose(),
  };
}

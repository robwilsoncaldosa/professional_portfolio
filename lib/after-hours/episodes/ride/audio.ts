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
  /** 1 in the yard, 0 once it lies behind. */
  port: number;
  /** 1 inside the tunnel, 0 out by the water. */
  tunnel: number;
  /** 0..1, water close by. */
  water: number;
  /** 0..1, black closing in at the end. */
  gone: number;
  /** 1 while the chin bar is down. */
  visor: number;
  /** 1 while the ramps are overhead. */
  under: number;
  /** A count that rises with each vehicle that goes by, and how loud the last one was. */
  passes: number;
  passGain: number;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export function createRideAudio(context: AudioContext, out: AudioNode, read: () => RideSound): EpisodeAudio {
  const sampler = createSampler(context, out);
  // One theme: narrow and dark in the tunnel, and wide open from the moment he is out.
  const inside = sampler.loop('ride-tunnel');
  const outside = sampler.loop('ride-harbor', 0, true);
  const engine = sampler.loop('ride-engine', 0);
  const wind = sampler.loop('ride-wind');
  const sea = sampler.loop('ride-sea');
  const port = sampler.loop('ride-port');
  sampler.preload('ride-start', 'ride-pass', 'ride-visor', 'ride-bridge');
  const first = read();
  let running = first.running > 0.5;
  let closed = first.visor > 0.5;
  let under = first.under > 0.5;
  let passes = first.passes;
  let clock = 0;
  let wasFree = false;
  let since = Infinity;

  return {
    update(frame, level) {
      const s = read();
      const live = level > 0.02;
      if (live) {
        if (s.running > 0.5 && !running) sampler.shot('ride-start', { gain: 0.62 * level });
        // The same click for both ways; opening it sounds a little lighter.
        if (s.visor > 0.5 !== closed) sampler.shot('ride-visor', { gain: 0.6 * level, pan: 0.15, rate: closed ? 1.14 : 1 });
        if (s.under > 0.5 && !under) sampler.shot('ride-bridge', { gain: 0.6 * level });
        if (s.passes !== passes && s.passGain > 0) {
          sampler.shot('ride-pass', { gain: s.passGain * level, pan: -0.7, rate: 0.94 + 0.12 * ((s.passes * 0.618) % 1) });
        }
      }
      running = s.running > 0.5;
      closed = s.visor > 0.5;
      under = s.under > 0.5;
      passes = s.passes;

      // At the mouth the wide part starts on its first note, unless he was in there only for a moment.
      since += frame.dt;
      const free = s.tunnel < 0.5;
      if (free && !wasFree && since > 4) outside.restart();
      if (free !== wasFree) since = 0;
      wasFree = free;

      // Parameters glide on their own; ten updates a second is plenty.
      clock += frame.dt;
      if (clock < 0.1) return;
      clock = 0;
      const pace = Math.min(s.speed / 12, 1.6);
      const near = 1 - s.gone * 0.8;
      engine.rate(0.72 + 0.42 * pace + 0.16 * s.gas);
      engine.level(s.running * level * near * (0.16 + 0.10 * pace + 0.12 * s.gas), 0.3);
      // Walls and ramps close to the road throw the engine back duller.
      engine.tone(mix(mix(7000, 3800, s.under), 700, s.gone));
      wind.level(level * near * 0.32 * Math.min(pace, 1.3) ** 1.6, 0.5);
      sea.level(level * near * s.water * 0.30, 1.0);
      port.level(level * s.port * 0.38, 0.8);
      const music = level * mix(1, 0.7, s.gone);
      inside.level(music * 0.46 * s.tunnel, s.tunnel > 0.5 ? 1.2 : 2.2);
      outside.level(music * mix(0.46, 0.38, s.port) * (1 - s.tunnel), 0.5);
    },
    dispose: () => sampler.dispose(),
  };
}

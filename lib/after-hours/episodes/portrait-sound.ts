import { createSampler } from '../sampler';
import type { EpisodeAudio } from '../types';

/**
 * A lute somewhere in the night. While the portrait holds it sounds like it is
 * in the next room; when the points scatter the door opens and some wind comes in.
 */
export function createPortraitSound(context: AudioContext, out: AudioNode, looseness: () => number): EpisodeAudio {
  const sampler = createSampler(context, out);
  const music = sampler.loop('show-bed');
  const wind = sampler.loop('ride-wind');

  return {
    update() {
      const loose = Math.min(1, Math.max(0, looseness()));
      music.level(0.42 + loose * 0.12, 1.2);
      music.tone(1500 * 8 ** loose);
      wind.level(loose * 0.4, 0.8);
      wind.tone(500 + loose * 1600);
    },
    dispose: () => sampler.dispose(),
  };
}

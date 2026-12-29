import type { EpisodeAudio } from '../../types';
import { createSampler } from '../../sampler';
import type { Tell } from './reels';

/** The loop, one click for every half side a reel rolls, one clack when it locks. */
export function createOpeningSound(context: AudioContext, out: AudioNode): EpisodeAudio & { tell: Tell; clock: () => number | null } {
  const sampler = createSampler(context, out);
  const bed = sampler.loop('show-bed', 0);
  let heard = 0;
  void sampler.preload('show-roll', 'show-lock');

  return {
    tell(event, band, pressed) {
      const now = context.currentTime;
      const pan = (band % 2 ? 1 : -1) * 0.25 + 0.2;
      if (event === 'lock') {
        sampler.shot('show-lock', { gain: pressed ? 0.75 : 0.5, rate: 1.12 - band * 0.045, pan });
      } else if (now - heard > 0.028) {
        heard = now; // six reels at once would only be noise
        sampler.shot('show-roll', { gain: pressed ? 0.42 : 0.26, rate: 0.94 + band * 0.03, pan });
      }
    },
    clock: bed.position,
    update: (frame, level) => bed.level(level * 0.5 * (1 - frame.leave * 0.8), 0.3),
    dispose: () => sampler.dispose(),
  };
}

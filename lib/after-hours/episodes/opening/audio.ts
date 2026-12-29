import type { EpisodeAudio } from '../../types';
import { createSampler } from '../../sampler';
import type { Tell } from './reels';

/** Semitones from the recorded note (F#3) for each reel, top to bottom: D, B, A, F#, E, D, the notes of the music. */
const NOTE = [8, 5, 3, 0, -2, -4];

/** The music. The reels are silent, until the visitor spins them: then each one comes to rest on a soft low note. */
export function createOpeningSound(context: AudioContext, out: AudioNode): EpisodeAudio & { tell: Tell } {
  const sampler = createSampler(context, out);
  const bed = sampler.loop('show-bed', 0);
  void sampler.preload('show-lock');

  return {
    tell(band, pressed) {
      if (pressed) sampler.shot('show-lock', { gain: 0.4, rate: 2 ** (NOTE[band] / 12), pan: (band % 2 ? 1 : -1) * 0.25 });
    },
    update: (frame, level) => bed.level(level * 0.6 * (1 - frame.leave * 0.8), 0.6),
    dispose: () => sampler.dispose(),
  };
}

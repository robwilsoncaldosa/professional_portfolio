import type { EpisodeAudio, Frame } from '../../types';
import { createSampler } from '../../sampler';
import type { Mood, Noise } from './mood';

/** His bark, his breath, his tail on the floor, the lamp's switch, and the show's music from far away. */
export function createEndingSound(context: AudioContext, out: AudioNode, mood: Mood): EpisodeAudio & { make: (noise: Noise | 'lamp', strength: number) => void } {
  const sampler = createSampler(context, out);
  const bed = sampler.loop('show-bed', 0);
  const breath = sampler.loop('dog-breath', 0.25);
  bed.tone(1600);
  void sampler.preload('dog-bark', 'dog-tail', 'play-torch');
  let count = 0;

  return {
    make(noise, strength) {
      count++;
      const vary = 0.94 + ((count * 7) % 5) * 0.03;
      if (noise === 'bark') sampler.shot('dog-bark', { gain: 0.75, rate: vary, pan: -0.25 });
      else if (noise === 'lamp') sampler.shot('play-torch', { gain: 0.7 });
      else sampler.shot('dog-tail', { gain: (noise === 'land' ? 0.6 : 0.5) * strength, rate: noise === 'land' ? 0.7 : vary, pan: -0.45 });
    },
    update(frame: Frame, level) {
      bed.level(0.24 * level * frame.enter, 0.8);
      breath.level(level * (0.05 * frame.enter + 0.45 * mood.pant), 0.25);
    },
    dispose: () => sampler.dispose(),
  };
}

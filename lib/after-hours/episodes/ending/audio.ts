import type { EpisodeAudio, Frame } from '../../types';
import { createSampler } from '../../sampler';
import type { Mood, Noise } from './mood';

const BARKS = ['dog-bark-1', 'dog-bark-2', 'dog-bark-3'] as const;

/** A real dog: his bark, his breath, his paws when he lands. And the lamp's switch, and the show's music from far away. */
export function createEndingSound(context: AudioContext, out: AudioNode, mood: Mood): EpisodeAudio & { make: (noise: Noise | 'lamp', strength: number) => void } {
  const sampler = createSampler(context, out);
  const bed = sampler.loop('show-bed', 0);
  const pant = sampler.loop('dog-pant');
  bed.tone(1600);
  void sampler.preload(...BARKS, 'dog-bark-double', 'dog-land', 'dog-tail', 'dog-whine', 'play-torch');
  let barks = 0;

  return {
    make(noise, strength) {
      switch (noise) {
        case 'bark': return sampler.shot(BARKS[barks++ % BARKS.length], { gain: 0.8, pan: -0.25 });
        case 'double': return sampler.shot('dog-bark-double', { gain: 0.8, pan: -0.25 });
        case 'whine': return sampler.shot('dog-whine', { gain: 0.6, pan: -0.25 });
        case 'land': return sampler.shot('dog-land', { gain: 0.8 * strength, pan: -0.3 });
        case 'paw': return sampler.shot('dog-land', { gain: 0.35 * strength, pan: -0.3 });
        case 'tail': return sampler.shot('dog-tail', { gain: 0.3 * strength, rate: 0.94 + strength * 0.08, pan: -0.45 });
        case 'lamp': return sampler.shot('play-torch', { gain: 0.7 });
      }
    },
    update(frame: Frame, level) {
      bed.level(0.24 * level * frame.enter, 0.8);
      pant.level(level * 0.5 * mood.pant, 0.12);
      mood.heard = pant.position();
    },
    dispose() {
      mood.heard = null;
      sampler.dispose();
    },
  };
}

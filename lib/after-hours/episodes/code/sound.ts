import { createSampler, type SoundName } from '../../sampler';
import type { EpisodeAudio } from '../../types';

/** What can be heard. The episode writes it, the sound reads it and wipes it clean. */
export interface Heard {
  /** Strength of the key that went down, 0 for none. */
  key: number;
  enter: boolean;
  done: boolean;
  /** Keys push up and become something. */
  rise: boolean;
  /** How much of an idea stands in the city, 0..1. */
  out: number;
}

const KEYS: SoundName[] = ['code-key-1', 'code-key-2', 'code-key-3', 'code-key-4', 'code-key-5', 'code-key-6'];

export function createSound(context: AudioContext, out: AudioNode, heard: Heard): EpisodeAudio {
  const sampler = createSampler(context, out);
  const music = sampler.loop('code-music', 0);
  const room = sampler.loop('code-room', 2);
  let last = -1;
  const wipe = () => {
    heard.key = 0;
    heard.enter = heard.done = heard.rise = false;
  };
  sampler.preload(...KEYS, 'code-enter', 'code-done', 'code-rise');
  wipe();

  return {
    update() {
      // The music opens up when an idea stands in the city.
      music.level(0.52 + heard.out * 0.1, 0.8);
      music.tone(3800 + heard.out * heard.out * 14000);
      room.level(0.32 - heard.out * 0.1, 1.2);
      if (heard.key > 0) {
        // Under the music, a visitor's own key a little above his. Never the same one twice in a row: real keyboards do not repeat themselves.
        last = (last + 1 + Math.floor(Math.random() * (KEYS.length - 1))) % KEYS.length;
        sampler.shot(KEYS[last], { gain: 0.67 * heard.key ** 1.6, rate: 0.94 + Math.random() * 0.12, pan: (Math.random() - 0.5) * 0.5 });
      }
      if (heard.enter) sampler.shot('code-enter', { gain: heard.rise ? 0.36 : 0.2, pan: 0.2 });
      if (heard.rise) sampler.shot('code-rise', { gain: 0.5 });
      if (heard.done) sampler.shot('code-done', { gain: 0.3 });
      wipe();
    },
    dispose: () => sampler.dispose(),
  };
}

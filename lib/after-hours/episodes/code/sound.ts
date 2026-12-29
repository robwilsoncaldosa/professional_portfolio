import { createSampler, type SoundName } from '../../sampler';
import type { EpisodeAudio } from '../../types';

/** What happened in the last frame that can be heard. The episode writes it, the sound reads it. */
export interface Heard {
  /** Strength of the key just pressed, 0 for none. */
  key: number;
  enter: boolean;
  done: boolean;
  /** How far an idea fills the room, 0..1. */
  out: number;
}

const KEYS: SoundName[] = ['code-key-1', 'code-key-2', 'code-key-3', 'code-key-4', 'code-key-5', 'code-key-6'];

export function createSound(context: AudioContext, out: AudioNode, heard: Heard): EpisodeAudio {
  const sampler = createSampler(context, out);
  const music = sampler.loop('code-music', 3);
  const room = sampler.loop('code-room', 2);
  sampler.preload(...KEYS, 'code-enter', 'code-done');
  let last = -1;

  return {
    update() {
      // The music plays in the next room until an idea opens the door.
      music.level(0.42 + heard.out * 0.16, 1.2);
      music.tone(2600 + heard.out * heard.out * 15000);
      room.level(0.35 - heard.out * 0.15, 1.2);
      if (heard.key > 0) {
        // Never the same key twice in a row: real keyboards do not repeat themselves.
        last = (last + 1 + Math.floor(Math.random() * (KEYS.length - 1))) % KEYS.length;
        sampler.shot(KEYS[last], {
          gain: 0.24 + heard.key * 0.28,
          rate: 0.94 + Math.random() * 0.12,
          pan: 0.12 + Math.random() * 0.16,
          delay: Math.random() * 0.025,
        });
      }
      if (heard.enter) sampler.shot('code-enter', { gain: 0.7, pan: 0.2 });
      if (heard.done) sampler.shot('code-done', { gain: 0.6 });
    },
    dispose: () => sampler.dispose(),
  };
}

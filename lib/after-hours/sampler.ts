/**
 * Plays the show's recordings (all CC0, credited in public/after-hours/audio/CREDITS.md).
 * Nothing is downloaded until someone turns the sound on.
 */
const PATH = '/after-hours/audio/';

/** Every recording by name. The files are `<name>.mp3` in public/after-hours/audio. */
export type SoundName =
  | 'show-sting' | 'show-bed' | 'show-lock' | 'show-cut'
  | 'meet-dots' | 'meet-screen' | 'meet-light' | 'meet-bar' | 'meet-eyes'
  | 'code-night' | 'code-room' | 'code-key-1' | 'code-key-2' | 'code-key-3' | 'code-key-4' | 'code-key-5' | 'code-key-6' | 'code-enter' | 'code-done' | 'code-rise'
  | 'play-bagani' | 'play-trash' | 'play-balay' | 'play-send' | 'play-clash-1' | 'play-clash-2' | 'play-clash-3'
  | 'play-scoop-1' | 'play-scoop-2' | 'play-splash' | 'play-torch' | 'play-knock' | 'play-breath'
  | 'ride-tunnel' | 'ride-harbor' | 'ride-engine' | 'ride-start' | 'ride-wind' | 'ride-sea' | 'ride-port' | 'ride-pass' | 'ride-visor' | 'ride-bridge'
  | 'lift-music' | 'lift-music-high' | 'lift-heart' | 'lift-in' | 'lift-out' | 'lift-effort' | 'lift-bar' | 'lift-land' | 'lift-done' | 'lift-room' | 'lift-snap'
  | 'dog-bark-1' | 'dog-bark-2' | 'dog-bark-3' | 'dog-bark-double' | 'dog-pant' | 'dog-whine' | 'dog-land' | 'dog-tail';

/** Loops that were joined end to start, in seconds. Browsers disagree by a few hundredths about how long an mp3 is, and that would trip the music. */
const PERIOD: Partial<Record<SoundName, number>> = {
  'show-bed': 40, 'code-night': 220 / 3, 'ride-tunnel': 40, 'ride-harbor': 82.5, 'play-bagani': 36, 'play-trash': 32, 'lift-heart': 8.28, 'dog-pant': 4.21,
};

/** What is unpacked at the moment. A minute of music takes 20 MB, so each recording goes when its last sampler does. */
const shelves = new WeakMap<BaseAudioContext, Map<SoundName, { buffer: Promise<AudioBuffer | null>; users: number }>>();

function shelf(context: BaseAudioContext) {
  let known = shelves.get(context);
  if (!known) shelves.set(context, (known = new Map()));
  return known;
}

function fetchSound(context: BaseAudioContext, name: SoundName) {
  return fetch(`${PATH}${name}.mp3`)
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
    .then((data) => context.decodeAudioData(data))
    .catch(() => null); // a missing sound is silence, never an error on the page
}

export interface Loop {
  /** Glides to a new loudness. `seconds` is roughly how long it takes. */
  level(value: number, seconds?: number): void;
  /** Playback speed, 1 is as recorded. For engines and wind. */
  rate(value: number): void;
  /** Low-pass in Hz, for sounds behind a wall or far away. */
  tone(hz: number): void;
  /** Plays music in `PERIOD` from its first note, whatever it was doing. */
  restart(): void;
  /** Where music in `PERIOD` is, in seconds, as long as nobody changes its speed. */
  position(): number | null;
}

export interface Shot {
  gain?: number;
  rate?: number;
  /** -1 left to 1 right. */
  pan?: number;
  /** Seconds from now. */
  delay?: number;
}

export interface Sampler {
  /**
   * Starts silent; call `level`. Loops overlap themselves, so the file needs no perfect seam.
   * Music in `PERIOD` and sounds called with 0 had their end joined to their start: they repeat without a gap at any speed.
   * With `waits` it plays nothing before `restart`.
   */
  loop(name: SoundName, overlap?: number, waits?: boolean): Loop;
  shot(name: SoundName, options?: Shot): void;
  /** Resolves when all of them can play at once. */
  preload(...names: SoundName[]): Promise<void>;
  dispose(): void;
}

export function createSampler(context: AudioContext, out: AudioNode): Sampler {
  let gone = false;
  const live = new Set<AudioBufferSourceNode>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const nodes: AudioNode[] = [];
  const taken = new Set<SoundName>();

  const load = (name: SoundName): Promise<AudioBuffer | null> => {
    if (gone) return Promise.resolve(null);
    const known = shelf(context);
    let sound = known.get(name);
    if (!sound) known.set(name, (sound = { buffer: fetchSound(context, name), users: 0 }));
    if (!taken.has(name)) {
      taken.add(name);
      sound.users++;
    }
    return sound.buffer;
  };

  const play = (buffer: AudioBuffer, into: AudioNode, at: number, rate: number) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(into);
    source.onended = () => {
      live.delete(source);
      source.disconnect();
    };
    live.add(source);
    source.start(at);
    return source;
  };

  return {
    loop(name, overlap = name in PERIOD ? 0 : 1.5, waits = false) {
      const gain = context.createGain();
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 20000;
      gain.gain.value = 0;
      filter.connect(gain).connect(out);
      nodes.push(filter, gain);
      let rate = 1;
      let current: AudioBufferSourceNode[] = [];
      let began: number | null = null;
      let wanted = !waits;
      let begin: (() => void) | null = null;

      void load(name).then((buffer) => {
        if (!buffer || gone) return;
        if (overlap === 0) begin = () => {
          for (const source of current) source.stop();
          const source = play(buffer, filter, context.currentTime, rate);
          source.loop = true;
          source.loopStart = 0.06; // skips the silence mp3 adds at both ends
          const period = PERIOD[name];
          source.loopEnd = period ? source.loopStart + period : buffer.duration - 0.06;
          current = [source];
          // It starts in the silence before the first beat.
          if (period) began = context.currentTime + source.loopStart;
        };
        if (begin) {
          if (wanted) begin();
          return;
        }
        const fade = Math.min(overlap, buffer.duration / 3);
        const turn = (first: boolean) => {
          if (gone) return;
          const now = context.currentTime;
          const length = buffer.duration / rate;
          const edge = context.createGain();
          edge.connect(filter);
          edge.gain.setValueAtTime(first ? 1 : 0, now);
          if (!first) edge.gain.linearRampToValueAtTime(1, now + fade);
          edge.gain.setValueAtTime(1, now + length - fade);
          edge.gain.linearRampToValueAtTime(0, now + length);
          const source = play(buffer, edge, now, rate);
          source.addEventListener('ended', () => edge.disconnect());
          current = [...current.slice(-1), source];
          const timer = setTimeout(() => {
            timers.delete(timer);
            turn(false);
          }, (length - fade) * 1000);
          timers.add(timer);
        };
        turn(true);
      });

      return {
        level: (value, seconds = 0.4) => gain.gain.setTargetAtTime(value, context.currentTime, seconds / 3),
        rate: (value) => {
          rate = value;
          for (const source of current) source.playbackRate.setTargetAtTime(value, context.currentTime, 0.08);
        },
        tone: (hz) => filter.frequency.setTargetAtTime(hz, context.currentTime, 0.1),
        restart: () => {
          wanted = true;
          if (!gone) begin?.();
        },
        position: () => (began === null || gone ? null : Math.max(0, context.currentTime - began) % PERIOD[name]!),
      };
    },

    shot(name, { gain = 1, rate = 1, pan = 0, delay = 0 } = {}) {
      void load(name).then((buffer) => {
        if (!buffer || gone) return;
        const level = context.createGain();
        const place = context.createStereoPanner();
        level.gain.value = gain;
        place.pan.value = pan;
        level.connect(place).connect(out);
        play(buffer, level, context.currentTime + delay, rate).addEventListener('ended', () => {
          level.disconnect();
          place.disconnect();
        });
      });
    },

    preload: async (...names) => {
      await Promise.all(names.map(load));
    },

    dispose() {
      if (gone) return;
      gone = true;
      timers.forEach(clearTimeout);
      live.forEach((source) => source.stop());
      nodes.forEach((node) => node.disconnect());
      const known = shelf(context);
      for (const name of taken) {
        const sound = known.get(name);
        if (sound && --sound.users === 0) known.delete(name);
      }
      taken.clear();
    },
  };
}

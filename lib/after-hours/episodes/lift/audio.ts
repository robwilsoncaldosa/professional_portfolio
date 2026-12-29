import type { EpisodeAudio, Frame } from '../../types';
import { beatAt, IMPACT, PLATES_LAND, smooth } from './story';

/** Struck iron: ratio, level, decay in seconds. */
const IRON = [
  [1, 0.5, 1.7],
  [1.47, 0.42, 1.3],
  [2.09, 0.34, 1.05],
  [2.76, 0.26, 0.8],
  [3.61, 0.2, 0.55],
  [5.13, 0.13, 0.34],
  [6.88, 0.08, 0.2],
] as const;

export function createLiftAudio(context: AudioContext, out: AudioNode): EpisodeAudio {
  const rate = context.sampleRate;
  const buffer = (seconds: number, channels: number, fill: (t: number) => number) => {
    const made = context.createBuffer(channels, Math.floor(seconds * rate), rate);
    for (let c = 0; c < channels; c++) {
      const data = made.getChannelData(c);
      for (let i = 0; i < data.length; i++) data[i] = fill(i / rate);
    }
    return made;
  };
  const noise = buffer(2.3, 1, () => Math.random() * 2 - 1);

  const master = context.createGain();
  master.gain.value = 0;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -20;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;
  limiter.connect(master).connect(out);

  // A large empty hall.
  const hall = context.createConvolver();
  hall.buffer = buffer(2.4, 2, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 3.1));
  const wet = context.createGain();
  wet.gain.value = 0.2;
  hall.connect(wet).connect(limiter);
  const dry = context.createGain();
  dry.connect(limiter);
  dry.connect(hall);

  // Drone: three slightly detuned low voices behind one filter.
  const droneFilter = context.createBiquadFilter();
  droneFilter.type = 'lowpass';
  droneFilter.frequency.value = 90;
  droneFilter.Q.value = 3;
  const drone = context.createGain();
  drone.gain.value = 0;
  droneFilter.connect(drone).connect(dry);
  const voices = [36.7, 55.3, 73.1].map((frequency, i) => {
    const voice = context.createOscillator();
    voice.type = i === 1 ? 'triangle' : 'sawtooth';
    voice.frequency.value = frequency;
    voice.connect(droneFilter);
    voice.start();
    return { voice, frequency };
  });

  // One looping noise feeds both the brush on paper and the chalk.
  const hiss = context.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  const brushTone = context.createBiquadFilter();
  brushTone.type = 'bandpass';
  brushTone.frequency.value = 1700;
  brushTone.Q.value = 0.7;
  const brush = context.createGain();
  brush.gain.value = 0;
  const chalkTone = context.createBiquadFilter();
  chalkTone.type = 'highpass';
  chalkTone.frequency.value = 5200;
  const chalk = context.createGain();
  chalk.gain.value = 0;
  hiss.connect(brushTone).connect(brush).connect(dry);
  hiss.connect(chalkTone).connect(chalk).connect(dry);
  hiss.start();

  const envelope = (at: number, level: number, decay: number) => {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    gain.connect(dry);
    return gain;
  };
  const tone = (at: number, from: number, to: number, level: number, decay: number) => {
    const osc = context.createOscillator();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + decay * 0.45);
    osc.connect(envelope(at, level, decay));
    osc.start(at);
    osc.stop(at + decay + 0.05);
  };
  const burst = (at: number, cutoff: number, level: number, decay: number) => {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    source.connect(filter).connect(envelope(at, level, decay));
    source.start(at, Math.random());
    source.stop(at + decay + 0.05);
  };
  const drum = (at: number, level: number) => {
    tone(at, 128, 47, level, 0.75);
    tone(at, 212, 96, level * 0.28, 0.22);
    burst(at, 900, level * 0.4, 0.07);
  };
  const iron = (at: number, level: number, pitch: number) => {
    for (const [ratio, amount, decay] of IRON) {
      const bend = pitch * ratio * (1 + (Math.random() - 0.5) * 0.012);
      tone(at, bend, bend * 0.998, level * amount, decay);
    }
    burst(at, 4200, level * 0.55, 0.05);
  };

  let before = -1;
  let held = false;
  let effort = 0;
  let nextHit = 0;
  let count = 0;

  return {
    update(frame: Frame, level: number) {
      const now = context.currentTime;
      const p = frame.progress;
      const last = before < 0 ? p : before;
      before = p;
      const beat = beatAt(p);
      effort += ((frame.pointer.down ? 1 : 0) - effort) * (1 - Math.exp(-frame.dt * 4));
      const speed = Math.min(1, Math.abs(frame.velocity));
      const crossed = (mark: number) => last < mark && p >= mark && p - last < 0.12 && level > 0.05;
      const set = (param: AudioParam, value: number, lag: number) => param.setTargetAtTime(value, now, lag);

      set(master.gain, level * 0.21, 0.12);
      // The hall holds its breath at lockout.
      const hold = smooth(p, 0.63, 0.67) * (1 - smooth(p, 0.8, 0.815));
      const load = beat.strain * (1 - hold);
      set(drone.gain, (0.05 * smooth(p, 0.1, 0.2) + 0.3 * load + 0.08 * effort * (1 - beat.flood)) * (1 - hold * 0.94) * (1 - beat.flood), 0.18);
      set(droneFilter.frequency, 80 + 190 * load * beat.rise + 90 * load + 240 * effort, 0.2);
      for (const { voice, frequency } of voices) set(voice.frequency, frequency * (1 + 0.335 * beat.rise * (1 - hold) + 0.03 * effort), 0.25);
      const drawing = beat.stroke > 0 && beat.stroke < 1 ? 1 : 0;
      const inking = beat.draw > 0 && beat.draw < 1 ? 0.45 : 0;
      set(brush.gain, Math.max(drawing, inking) * Math.min(1, speed * 1.6) * 0.16, 0.05);
      set(brushTone.frequency, 1100 + 1500 * beat.stroke, 0.05);
      set(chalk.gain, (0.012 * speed * load + 0.03 * effort * beat.strain) * (1 - hold), 0.09);

      if (crossed(PLATES_LAND)) {
        iron(now, 0.2, 286);
        iron(now + 0.045, 0.13, 331);
        drum(now, 0.42);
      }
      if (crossed(IMPACT)) {
        iron(now, 0.34, 232);
        iron(now + 0.03, 0.24, 271);
        tone(now, 74, 29, 0.95, 1.9);
        burst(now, 520, 0.5, 0.55);
      }

      // Sparse drums that close in as the bar climbs, none at lockout.
      const drumming = p > 0.2 && p < 0.64 && level > 0.05;
      if (!drumming) nextHit = Math.max(nextHit, now + 0.12);
      else if (now >= nextHit) {
        const strong = count % 4 === 0;
        drum(now + 0.01, (strong ? 0.62 : 0.3) * (0.55 + 0.45 * beat.strain));
        if (strong && beat.rise > 0.3) drum(now + 0.17, 0.2);
        nextHit = now + 1.55 - 0.75 * beat.rise;
        count++;
      }

      if (held && !frame.pointer.down && level > 0.05) {
        drum(now, 0.34);
        burst(now + 0.02, 2600, 0.1, 0.12);
      }
      held = frame.pointer.down;
    },
    dispose() {
      hiss.stop();
      for (const { voice } of voices) voice.stop();
      master.disconnect();
      limiter.disconnect();
    },
  };
}

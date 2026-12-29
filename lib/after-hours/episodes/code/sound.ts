import type { EpisodeAudio, Frame } from '../../types';
import { beatAt, keyOn } from './typing';

const clamp = (value: number) => Math.min(1, Math.max(0, value));

function noise(context: AudioContext, seconds: number): AudioBuffer {
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Room tone, rain on the glass, and a mechanical keyboard that follows the same score as the hands. */
export function createSound(context: AudioContext, out: AudioNode): EpisodeAudio {
  const master = new GainNode(context, { gain: 0 });
  master.connect(out);
  const hiss = noise(context, 3.7);
  const sources: AudioScheduledSourceNode[] = [];

  const loop = (rate: number) => {
    const source = new AudioBufferSourceNode(context, { buffer: hiss, loop: true, playbackRate: rate });
    source.start();
    sources.push(source);
    return source;
  };

  // Room: mains hum with a slightly detuned twin, plus air.
  const room = new GainNode(context, { gain: 0 });
  room.connect(master);
  for (const [frequency, gain] of [[60, 0.05], [60.35, 0.035], [120.2, 0.012]]) {
    const hum = new OscillatorNode(context, { frequency });
    hum.connect(new GainNode(context, { gain })).connect(room);
    hum.start();
    sources.push(hum);
  }
  loop(0.5).connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 170 })).connect(new GainNode(context, { gain: 0.09 })).connect(room);

  // Rain: a soft wash, and a brighter layer that comes and goes.
  const rain = new GainNode(context, { gain: 0 });
  const pane = new BiquadFilterNode(context, { type: 'lowpass', frequency: 5200 });
  pane.connect(rain).connect(master);
  loop(1).connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: 1500, Q: 0.4 })).connect(new GainNode(context, { gain: 0.05 })).connect(pane);
  const patter = new GainNode(context, { gain: 0.016 });
  loop(0.83).connect(new BiquadFilterNode(context, { type: 'highpass', frequency: 3600 })).connect(patter).connect(pane);
  const gust = new OscillatorNode(context, { frequency: 0.13 });
  gust.connect(new GainNode(context, { gain: 0.008 })).connect(patter.gain);
  gust.start();
  sources.push(gust);

  // Inside the screen: air rushing past, tuned by speed.
  const rush = new GainNode(context, { gain: 0 });
  const wind = new BiquadFilterNode(context, { type: 'bandpass', frequency: 300, Q: 0.9 });
  loop(0.7).connect(wind).connect(rush).connect(master);

  // Keys share one short echo that only opens inside the screen.
  const keys = new GainNode(context, { gain: 1 });
  const echo = new DelayNode(context, { delayTime: 0.19, maxDelayTime: 0.5 });
  const send = new GainNode(context, { gain: 0 });
  const again = new GainNode(context, { gain: 0.42 });
  keys.connect(master);
  keys.connect(send).connect(echo).connect(again).connect(echo);
  echo.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 1800 })).connect(master);

  const tap = (at: number, centre: number, q: number, decay: number, gain: number, pan: number) => {
    const source = new AudioBufferSourceNode(context, { buffer: hiss, playbackRate: 0.9 + Math.random() * 0.2 });
    const body = new GainNode(context, { gain: 0 });
    const place = new StereoPannerNode(context, { pan });
    source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: centre, Q: q })).connect(body).connect(place).connect(keys);
    body.gain.setValueAtTime(0, at);
    body.gain.linearRampToValueAtTime(gain, at + 0.0015);
    body.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    source.start(at, Math.random() * 3, decay + 0.02);
    source.onended = () => place.disconnect();
  };
  const knock = (at: number, from: number, to: number, decay: number, gain: number) => {
    const tone = new OscillatorNode(context, { frequency: from });
    const body = new GainNode(context, { gain: 0 });
    tone.connect(body).connect(keys);
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.exponentialRampToValueAtTime(to, at + decay);
    body.gain.setValueAtTime(0, at);
    body.gain.linearRampToValueAtTime(gain, at + 0.002);
    body.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    tone.start(at);
    tone.stop(at + decay + 0.02);
    tone.onended = () => body.disconnect();
  };
  const click = (at: number, strength: number) => {
    const pan = Math.random() * 0.5 - 0.05;
    tap(at, 3300 + Math.random() * 900, 1.6, 0.022, 0.2 * strength, pan);
    tap(at + 0.004, 900 + Math.random() * 260, 2.2, 0.05, 0.24 * strength, pan);
    tap(at + 0.055 + Math.random() * 0.03, 4200, 2, 0.014, 0.06 * strength, pan);
  };

  let beat = -1;
  let held = false;
  return {
    update(frame: Frame, level: number) {
      const now = context.currentTime;
      const p = frame.progress;
      const inside = clamp((p - 0.68) / 0.12);
      const ending = clamp((p - 0.92) / 0.08);
      master.gain.setTargetAtTime(level * 0.9, now, 0.08);
      room.gain.setTargetAtTime(1 - inside * 0.8, now, 0.2);
      rain.gain.setTargetAtTime((1 - inside) * (1 - clamp((p - 0.25) / 0.6) * 0.45), now, 0.2);
      pane.frequency.setTargetAtTime(5200 - inside * 4400, now, 0.2);
      const speed = Math.abs(frame.velocity);
      rush.gain.setTargetAtTime(inside * (1 - ending) * (0.035 + speed * 0.13), now, 0.15);
      wind.frequency.setTargetAtTime(260 + speed * 900 + inside * 160, now, 0.15);
      send.gain.setTargetAtTime(inside * 0.5, now, 0.2);
      keys.gain.setTargetAtTime(0.8 * (1 - ending * 0.85), now, 0.1);

      const current = beatAt(frame.time);
      if (current !== beat) {
        beat = current;
        const strength = keyOn(beat, clamp(0.15 + p * 1.1));
        // People are never exactly on the beat.
        if (strength > 0 && level > 0.05) click(now + 0.005 + Math.random() * 0.055, strength);
      }
      if (frame.pointer.down && !held && level > 0.05) {
        knock(now + 0.004, 165, 72, 0.16, 0.22);
        tap(now + 0.004, 620, 1.2, 0.07, 0.3, 0);
        tap(now + 0.006, 2400, 1.4, 0.02, 0.12, 0);
      }
      held = frame.pointer.down;
    },
    dispose() {
      sources.forEach((source) => source.stop());
      master.disconnect();
    },
  };
}

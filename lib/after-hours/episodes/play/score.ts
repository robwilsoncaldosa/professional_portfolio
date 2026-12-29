import type { EpisodeAudio, Frame } from '../../types';
import type { Battle, Cue } from './battle';

/**
 * An original chiptune in the shape of a kulintang piece: a row of eight
 * tuned gongs plays a short pentatonic figure over two slow low gongs, and
 * the drums join only when the fighting does.
 */
const BEAT = 60 / 92 / 2;
const BARS = 8;
/** Leaves peaks near -14 dBFS. */
const LOUDNESS = 0.4;
/** Eight gongs on a D pentatonic with a flat second, low to high. */
const GONGS = [146.83, 155.56, 196.0, 220.0, 233.08, 293.66, 311.13, 392.0];
// One digit per eighth note, '.' rests. Two bars per string.
const FIGURES = [
  '5..34.2.0...2.3.',
  '5..34.5.7..65...',
  '3.23.0..2.0.....',
  '5.6.5.32.3......',
];
const ANSWERS = [
  '0.......3.......',
  '2.......0.......',
  '0.......2...3...',
  '0.......0.......',
];
const ORDER = [0, 1, 0, 2, 3, 1, 0, 2];

export function createScore(context: AudioContext, out: AudioNode, battle: Battle): EpisodeAudio {
  const master = context.createGain();
  master.gain.value = 0;
  // An 8-bit voice is bright; rolling off the top keeps it behind the reader.
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 5200;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -20;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.2;
  master.connect(tone).connect(limiter).connect(out);

  const music = context.createGain();
  const effects = context.createGain();
  music.gain.value = 0.5;
  effects.gain.value = 0.42;
  music.connect(master);
  effects.connect(master);
  const echo = context.createDelay(1);
  echo.delayTime.value = BEAT * 3;
  const feedback = context.createGain();
  feedback.gain.value = 0.32;
  const wet = context.createGain();
  wet.gain.value = 0.28;
  echo.connect(feedback).connect(echo);
  echo.connect(wet).connect(music);

  // Noise held for a few samples at a time, like a console's noise channel.
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  let held = 0;
  let seed = 7;
  for (let i = 0; i < samples.length; i++) {
    if (i % 5 === 0) { seed = (seed * 16807) % 2147483647; held = (seed / 2147483647) * 2 - 1; }
    samples[i] = held;
  }
  const surf = context.createBufferSource();
  surf.buffer = noise;
  surf.loop = true;
  surf.playbackRate.value = 0.5;
  const surfTone = context.createBiquadFilter();
  surfTone.type = 'lowpass';
  surfTone.frequency.value = 420;
  const surfGain = context.createGain();
  surfGain.gain.value = 0;
  surf.connect(surfTone).connect(surfGain).connect(master);
  surf.start();

  function note(at: number, from: number, to: number, seconds: number, level: number, type: OscillatorType, bus: AudioNode, bend = seconds) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + bend);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + seconds);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + seconds + 0.02);
    osc.onended = () => gain.disconnect();
    return gain;
  }

  function burst(at: number, seconds: number, level: number, frequency: number, rate: number, bus: AudioNode, type: BiquadFilterType = 'bandpass') {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = rate;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + seconds);
    source.connect(filter).connect(gain).connect(bus);
    source.start(at, (at * 7.3) % 0.7, seconds + 0.02);
    source.onended = () => gain.disconnect();
  }

  /** A struck gong: square body, triangle an octave up, and a short knock. */
  function gong(at: number, index: number, level: number) {
    const f = GONGS[index];
    note(at, f * 2, f * 2, 0.55, level * 0.34, 'square', music).connect(echo);
    note(at, f * 4.02, f * 4, 0.28, level * 0.3, 'triangle', music);
    burst(at, 0.03, level * 0.2, 2600, 1, music);
  }
  function lowGong(at: number, index: number, level: number) {
    const f = GONGS[index] / 2;
    note(at, f * 1.03, f, 1.9, level, 'triangle', music, 0.12);
    note(at, f * 2.01, f * 2, 0.9, level * 0.16, 'square', music);
  }

  let heat = 0;
  let step = 0;
  let next = context.currentTime + 0.12;
  function play(index: number, at: number) {
    const bar = Math.floor(index / 8) % (BARS * 2);
    const phrase = ORDER[Math.floor(bar / 2)];
    const slot = index % 16;
    const main = FIGURES[phrase][slot];
    // Sparse at first: soft passages drop the notes that fall between the beats.
    if (main !== '.' && (heat > 0.18 || slot % 4 === 0 || slot === 3)) gong(at, Number(main), slot % 8 === 0 ? 0.42 : 0.3);
    const low = ANSWERS[phrase][slot];
    if (low !== '.') lowGong(at, Number(low), 0.42);
    if (heat > 0.28) {
      const drive = Math.min(1, (heat - 0.28) * 2);
      if (slot === 0 || slot === 6 || slot === 8) note(at, 130, 46, 0.2, 0.5 * drive, 'triangle', music, 0.09);
      if (slot === 4 || slot === 12) burst(at, 0.11, 0.26 * drive, 1500, 1, music);
      if (heat > 0.5 && slot % 2 === 0) burst(at, 0.03, 0.09 * drive, 6000, 2, music, 'highpass');
      if (heat > 0.65 && (slot === 14 || slot === 15)) note(at, 190, 90, 0.1, 0.26 * drive, 'triangle', music, 0.08);
    }
  }

  const last: Partial<Record<Cue, number>> = {};
  const gaps: Record<Cue, number> = { hit: 0.09, block: 0.12, fall: 0.11, send: 0.05, champion: 0.1, slam: 0.1, victory: 1, wave: 1 };
  let level = 0;
  battle.onCue = (cue, x, power) => {
    const now = context.currentTime;
    if (level < 0.05 || context.state !== 'running' || now - (last[cue] ?? -9) < gaps[cue]) return;
    last[cue] = now;
    const pan = context.createStereoPanner();
    pan.pan.value = Math.max(-0.6, Math.min(0.6, x / 110));
    pan.connect(effects);
    // Panners are tiny, but one per blow adds up over a long visit.
    setTimeout(() => pan.disconnect(), 2600);
    const wobble = 0.92 + ((now * 37) % 1) * 0.16;
    if (cue === 'hit') { burst(now, 0.07, 0.3 * power, 900 * wobble, 0.8, pan); note(now, 210 * wobble, 80, 0.07, 0.16 * power, 'square', pan); }
    else if (cue === 'block') { note(now, 1240 * wobble, 1180, 0.09, 0.07, 'square', pan); burst(now, 0.04, 0.14, 3800, 1.6, pan); }
    else if (cue === 'fall') { burst(now, 0.2, 0.26 * power, 420, 0.5, pan); [0, 0.05, 0.1].forEach((d, i) => note(now + d, 260 - i * 60, 90, 0.06, 0.07, 'square', pan)); }
    else if (cue === 'send') { [2, 3, 5].forEach((g, i) => note(now + i * 0.07, GONGS[g] * 2, GONGS[g] * 2, 0.14, 0.13, 'square', pan)); burst(now, 0.16, 0.16, 500, 0.6, pan); }
    else if (cue === 'champion') { [0, 2, 3, 5, 7].forEach((g, i) => note(now + i * 0.075, GONGS[g] * 2, GONGS[g] * 2, i === 4 ? 0.7 : 0.16, 0.15, 'square', pan)); note(now, 98, 49, 0.8, 0.4, 'triangle', pan, 0.5); }
    else if (cue === 'slam') { note(now, 150, 32, 0.45, 0.6, 'triangle', pan, 0.28); burst(now, 0.35, 0.4, 260, 0.4, pan, 'lowpass'); }
    else if (cue === 'victory') [3, 5, 5, 7, 6, 5, 7].forEach((g, i) => { note(now + i * BEAT * 0.75, GONGS[g] * 2, GONGS[g] * 2, i === 6 ? 1.4 : 0.26, 0.15, 'square', pan); note(now + i * BEAT * 0.75, GONGS[g], GONGS[g], 0.3, 0.14, 'triangle', pan); });
    else { note(now, 73.4, 73.4, 1.6, 0.3, 'square', pan); note(now + 0.25, 77.8, 73.4, 1.4, 0.2, 'triangle', pan, 0.6); }
  };

  return {
    update(frame: Frame, presence: number) {
      level = presence;
      const now = context.currentTime;
      const p = frame.progress;
      const ashore = Math.min(1, Math.max(0, (p - 0.18) / 0.16)) * Math.min(1, Math.max(0, (0.96 - p) / 0.12));
      master.gain.setTargetAtTime(LOUDNESS * presence * (p > 0.92 ? Math.max(0, (1.02 - p) * 10) : 1), now, 0.12);
      effects.gain.setTargetAtTime(0.42 * ashore, now, 0.15);
      surfGain.gain.setTargetAtTime((0.05 + 0.035 * Math.sin(frame.time * 0.7)) * (0.35 + 0.65 * ashore), now, 0.3);
      // Few colours, few overtones: the filter opens as the picture sharpens.
      tone.frequency.setTargetAtTime(p < 0.045 || p > 0.96 ? 1100 : p < 0.09 || p > 0.915 ? 1900 : p < 0.14 || p > 0.87 ? 3000 : 5200, now, 0.05);
      heat += (battle.heat * ashore - heat) * Math.min(1, frame.dt * 0.8);
      // A background tab stops calling us; skip ahead rather than replay the gap.
      if (next < now) next = now + 0.05;
      while (next < now + 0.18) {
        if (presence > 0.02) play(step, next);
        step++;
        next += BEAT;
      }
    },
    dispose() {
      battle.onCue = null;
      surf.stop();
      for (const node of [surf, surfTone, surfGain, echo, feedback, wet, music, effects, master, tone, limiter]) node.disconnect();
    },
  };
}

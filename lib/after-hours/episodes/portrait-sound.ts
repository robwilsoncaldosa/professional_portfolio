import type { EpisodeAudio } from '../types';

// A low open chord that breathes while the portrait holds, with a layer of
// air that rises as the points scatter.
const CHORD = [73.42, 110, 146.83, 220.5]; // D2 A2 D3 A3, the last one a touch sharp

export function createPortraitSound(context: AudioContext, out: AudioNode, looseness: () => number): EpisodeAudio {
  const mix = context.createGain();
  mix.gain.value = 0.28;
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 520;
  tone.connect(mix).connect(out);

  const sources: AudioScheduledSourceNode[] = CHORD.flatMap((frequency, i) => {
    const voice = context.createOscillator();
    voice.type = i < 2 ? 'triangle' : 'sawtooth';
    voice.frequency.value = frequency;
    const level = context.createGain();
    level.gain.value = i < 2 ? 0.13 : 0.035;
    const breath = context.createOscillator();
    breath.frequency.value = 0.05 + i * 0.023;
    const depth = context.createGain();
    depth.gain.value = level.gain.value * 0.45;
    breath.connect(depth).connect(level.gain);
    voice.connect(level).connect(tone);
    return [voice, breath];
  });

  const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const air = context.createBufferSource();
  air.buffer = buffer;
  air.loop = true;
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.7;
  const airLevel = context.createGain();
  airLevel.gain.value = 0;
  air.connect(band).connect(airLevel).connect(mix);
  sources.push(air);
  sources.forEach((source) => source.start());

  return {
    update() {
      const loose = looseness();
      airLevel.gain.setTargetAtTime(0.015 + loose * 0.16, context.currentTime, 0.2);
      band.frequency.setTargetAtTime(500 + loose * 1900, context.currentTime, 0.2);
      tone.frequency.setTargetAtTime(520 + loose * 900, context.currentTime, 0.3);
    },
    dispose() {
      sources.forEach((source) => {
        source.stop();
        source.disconnect();
      });
      mix.disconnect();
    },
  };
}

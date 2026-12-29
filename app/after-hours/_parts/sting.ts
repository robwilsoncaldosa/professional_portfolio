// The title sting: a riser, a tick for every glyph, two hits, a glitch
// stutter and a pad. Synthesized live, so nothing is downloaded or borrowed.

/** ms after the first glyph, shared with the picture in TitleSequence. */
export const CUE = { first: 80, step: 360, morph: 260, name: 1580, plus: 2000, second: 2300, close: 4000, done: 4320 } as const;

export function playSting(ctx: AudioContext) {
  const t0 = ctx.currentTime + 0.02;

  const compressor = ctx.createDynamicsCompressor();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(compressor);
  compressor.connect(ctx.destination);

  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;

  const noiseBurst = (at: number, length: number, from: number, to: number, peak: number) => {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(master);
    source.start(at, Math.random());
    source.stop(at + length + 0.05);
  };

  // Riser into the first hit.
  const riser = ctx.createOscillator();
  riser.type = 'sawtooth';
  const riseAt = t0 + CUE.name / 1000 - 0.2;
  riser.frequency.setValueAtTime(60, riseAt);
  riser.frequency.exponentialRampToValueAtTime(700, riseAt + 0.18);
  const riserFilter = ctx.createBiquadFilter();
  riserFilter.type = 'lowpass';
  riserFilter.frequency.setValueAtTime(200, riseAt);
  riserFilter.frequency.exponentialRampToValueAtTime(5000, riseAt + 0.18);
  const riserGain = ctx.createGain();
  riserGain.gain.setValueAtTime(0.0001, riseAt);
  riserGain.gain.exponentialRampToValueAtTime(0.22, riseAt + 0.17);
  riserGain.gain.exponentialRampToValueAtTime(0.0001, riseAt + 0.2);
  riser.connect(riserFilter).connect(riserGain).connect(master);
  riser.start(riseAt);
  riser.stop(riseAt + 0.25);

  // A low drone that climbs under the symbols, with a tick on each landing.
  const drone = ctx.createOscillator();
  drone.type = 'sawtooth';
  drone.frequency.setValueAtTime(40, t0);
  drone.frequency.exponentialRampToValueAtTime(130, t0 + CUE.name / 1000);
  const droneFilter = ctx.createBiquadFilter();
  droneFilter.type = 'lowpass';
  droneFilter.frequency.value = 380;
  const droneGain = ctx.createGain();
  droneGain.gain.setValueAtTime(0.0001, t0);
  droneGain.gain.exponentialRampToValueAtTime(0.12, t0 + CUE.name / 1000 - 0.05);
  droneGain.gain.exponentialRampToValueAtTime(0.0001, t0 + CUE.name / 1000 + 0.05);
  drone.connect(droneFilter).connect(droneGain).connect(master);
  drone.start(t0);
  drone.stop(t0 + CUE.name / 1000 + 0.1);

  for (let k = 1; k < 5; k++) {
    const at = t0 + (CUE.first + k * CUE.step) / 1000;
    const tick = ctx.createOscillator();
    tick.type = 'square';
    tick.frequency.setValueAtTime(900 + k * 260, at);
    tick.frequency.exponentialRampToValueAtTime(120, at + 0.09);
    const tickGain = ctx.createGain();
    tickGain.gain.setValueAtTime(0.0001, at);
    tickGain.gain.exponentialRampToValueAtTime(0.14, at + 0.005);
    tickGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
    tick.connect(tickGain).connect(master);
    tick.start(at);
    tick.stop(at + 0.12);
    noiseBurst(at, 0.08, 4000, 900, 0.2);
  }

  // Sub boom on the name.
  const boomAt = t0 + CUE.name / 1000;
  const boom = ctx.createOscillator();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(110, boomAt);
  boom.frequency.exponentialRampToValueAtTime(36, boomAt + 0.9);
  const boomGain = ctx.createGain();
  boomGain.gain.setValueAtTime(0.0001, boomAt);
  boomGain.gain.exponentialRampToValueAtTime(1, boomAt + 0.015);
  boomGain.gain.exponentialRampToValueAtTime(0.0001, boomAt + 1.7);
  boom.connect(boomGain).connect(master);
  boom.start(boomAt);
  boom.stop(boomAt + 1.8);

  noiseBurst(boomAt, 0.35, 5000, 300, 0.5);

  // Glitch stutter while the title tears in.
  const stutter = ctx.createOscillator();
  stutter.type = 'square';
  const stutterGain = ctx.createGain();
  stutterGain.gain.value = 0.0001;
  stutter.connect(stutterGain).connect(master);
  const notes = [440, 220, 880, 110, 660, 330, 990, 165];
  for (let i = 0; i < 14; i++) {
    const at = boomAt + 0.1 + i * 0.045;
    stutter.frequency.setValueAtTime(notes[i % notes.length], at);
    stutterGain.gain.setValueAtTime(i % 3 === 2 ? 0.0001 : 0.05, at);
  }
  stutterGain.gain.setValueAtTime(0.0001, boomAt + 0.8);
  stutter.start(boomAt);
  stutter.stop(boomAt + 0.9);

  // The "+" slam.
  const plusAt = t0 + CUE.plus / 1000;
  const zap = ctx.createOscillator();
  zap.type = 'triangle';
  zap.frequency.setValueAtTime(1400, plusAt);
  zap.frequency.exponentialRampToValueAtTime(90, plusAt + 0.22);
  const zapGain = ctx.createGain();
  zapGain.gain.setValueAtTime(0.0001, plusAt);
  zapGain.gain.exponentialRampToValueAtTime(0.35, plusAt + 0.01);
  zapGain.gain.exponentialRampToValueAtTime(0.0001, plusAt + 0.3);
  zap.connect(zapGain).connect(master);
  zap.start(plusAt);
  zap.stop(plusAt + 0.35);
  noiseBurst(plusAt, 0.18, 3000, 600, 0.35);

  // Second hit as the surname lands.
  const hitAt = t0 + CUE.second / 1000;
  const hit = ctx.createOscillator();
  hit.type = 'sine';
  hit.frequency.setValueAtTime(90, hitAt);
  hit.frequency.exponentialRampToValueAtTime(32, hitAt + 0.7);
  const hitGain = ctx.createGain();
  hitGain.gain.setValueAtTime(0.0001, hitAt);
  hitGain.gain.exponentialRampToValueAtTime(0.9, hitAt + 0.012);
  hitGain.gain.exponentialRampToValueAtTime(0.0001, hitAt + 1.4);
  hit.connect(hitGain).connect(master);
  hit.start(hitAt);
  hit.stop(hitAt + 1.5);
  noiseBurst(hitAt, 0.28, 4200, 220, 0.45);

  // Low, detuned pad that swells under the subtitle and fades with the cut.
  const padAt = t0 + CUE.second / 1000 + 0.1;
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.setValueAtTime(300, padAt);
  padFilter.frequency.exponentialRampToValueAtTime(1400, padAt + 1.4);
  const padGain = ctx.createGain();
  padGain.gain.setValueAtTime(0.0001, padAt);
  padGain.gain.exponentialRampToValueAtTime(0.16, padAt + 1.0);
  padGain.gain.exponentialRampToValueAtTime(0.0001, padAt + 2.3);
  padFilter.connect(padGain).connect(master);
  [55, 82.5, 110.7, 164.8].forEach((frequency, index) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = frequency;
    osc.detune.value = index % 2 ? 9 : -9;
    osc.connect(padFilter);
    osc.start(padAt);
    osc.stop(padAt + 2.4);
  });

  // CRT power-down chirp on the cut.
  const offAt = t0 + CUE.close / 1000;
  const off = ctx.createOscillator();
  off.type = 'sine';
  off.frequency.setValueAtTime(2200, offAt);
  off.frequency.exponentialRampToValueAtTime(60, offAt + 0.3);
  const offGain = ctx.createGain();
  offGain.gain.setValueAtTime(0.0001, offAt);
  offGain.gain.exponentialRampToValueAtTime(0.12, offAt + 0.02);
  offGain.gain.exponentialRampToValueAtTime(0.0001, offAt + 0.35);
  off.connect(offGain).connect(master);
  off.start(offAt);
  off.stop(offAt + 0.4);
}

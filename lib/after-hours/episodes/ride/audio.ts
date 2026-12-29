import type { EpisodeAudio, Frame } from '../../types';
import { LAMP_GAP } from './shared';
import { clamp } from './motion';

export interface RideSound {
  /** Metres per second. */
  speed: number;
  /** 0..1 throttle opening. */
  gas: number;
  /** Absolute distance, for the lamps going by. */
  distance: number;
  /** 0 parked with the engine off, 1 running. */
  running: number;
  /** 0 open air, 1 inside the garage. */
  inside: number;
  /** 0 beside the rider, 1 left far behind. */
  away: number;
}

function noise(context: AudioContext, seconds: number, brown: boolean) {
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = brown ? (last + white * 0.02) / 1.02 : white;
    data[i] = brown ? last * 3.4 : white;
  }
  // Cross-fade the ends so the loop point cannot be heard.
  const fade = Math.floor(context.sampleRate * 0.25);
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    data[i] = data[i] * Math.sqrt(k) + data[data.length - fade + i] * Math.sqrt(1 - k);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopEnd = seconds - 0.25;
  return source;
}

/** One soft exhaust pulse: a few harmonics that fall away quickly, so it purrs. */
function pulseWave(context: AudioContext) {
  const amplitudes = [0, 0.55, 0.85, 1, 0.80, 0.58, 0.42, 0.28, 0.20, 0.13, 0.09, 0.06, 0.035, 0.02];
  const real = new Float32Array(amplitudes.length);
  const imag = new Float32Array(amplitudes.length);
  amplitudes.forEach((a, i) => {
    real[i] = a * Math.cos(i * 0.7);
    imag[i] = a * Math.sin(i * 0.7);
  });
  return context.createPeriodicWave(real, imag);
}

/**
 * A 125 cc single behind a belt drive: the revs settle at a cruising note and
 * only lean up with throttle, as a CVT does, while air and water do the rest.
 */
export function createRideAudio(context: AudioContext, out: AudioNode, read: () => RideSound): EpisodeAudio {
  const master = context.createGain();
  master.gain.value = 0;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -18;
  limiter.ratio.value = 4;
  // Small speakers waste power below this, and headphones do not need the rumble.
  const floor = context.createBiquadFilter();
  floor.type = 'highpass';
  floor.frequency.value = 58;
  master.connect(floor).connect(limiter).connect(out);

  const gain = (value: number, target: AudioNode | AudioParam) => {
    const node = context.createGain();
    node.gain.value = value;
    if (target instanceof AudioParam) node.connect(target);
    else node.connect(target);
    return node;
  };
  const filter = (type: BiquadFilterType, frequency: number, q: number, target: AudioNode) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(target);
    return node;
  };

  // Engine: firing pulse, its body an octave up, and a little combustion breath gated by the pulse.
  const engine = gain(0, master);
  const muffler = filter('lowpass', 420, 0.6, engine);
  const box = filter('peaking', 150, 1.1, muffler);
  box.gain.value = 4;
  const wave = pulseWave(context);
  const fire = context.createOscillator();
  fire.setPeriodicWave(wave);
  fire.connect(gain(0.55, box));
  const body = context.createOscillator();
  body.type = 'triangle';
  body.connect(gain(0.16, box));
  const breath = noise(context, 3, false);
  const gate = gain(0.0, filter('bandpass', 520, 0.8, engine));
  breath.connect(gate);
  const gateDepth = gain(0.05, gate.gain);
  fire.connect(gateDepth);
  // Slow unevenness keeps the idle alive.
  const wander = context.createOscillator();
  wander.frequency.value = 0.37;
  const wanderFire = gain(0.5, fire.frequency);
  const wanderBody = gain(1, body.frequency);
  wander.connect(wanderFire);
  wander.connect(wanderBody);
  // Belt whine, barely there.
  const belt = context.createOscillator();
  belt.type = 'sine';
  const beltGain = gain(0, master);
  belt.connect(beltGain);

  const brown = noise(context, 5, true);
  const white = noise(context, 4, false);
  const windGain = gain(0, master);
  const windTone = filter('lowpass', 300, 0.5, filter('highpass', 140, 0.5, windGain));
  brown.connect(windTone);
  const tyreGain = gain(0, master);
  const tyreTone = filter('bandpass', 2600, 0.45, filter('highpass', 900, 0.4, tyreGain));
  white.connect(tyreTone);
  // Sea wash far to the right.
  const seaPan = context.createStereoPanner();
  seaPan.pan.value = 0.45;
  seaPan.connect(master);
  const seaGain = gain(0, seaPan);
  const seaTone = filter('lowpass', 620, 0.3, seaGain);
  brown.connect(seaTone);
  const swell = context.createOscillator();
  swell.frequency.value = 0.11;
  const swellDepth = gain(0, seaGain.gain);
  swell.connect(swellDepth);
  // Lamp pass: a breath of air that crosses from front to right.
  const passPan = context.createStereoPanner();
  passPan.connect(master);
  const passGain = gain(0, passPan);
  const passTone = filter('bandpass', 700, 0.9, passGain);
  white.connect(passTone);

  const sources = [fire, body, wander, belt, swell, breath, brown, white];
  sources.forEach((s) => s.start());

  let lamp = -1;
  let wasRunning = 0;

  return {
    update(_frame: Frame, level: number) {
      const s = read();
      const now = context.currentTime;
      const glide = (param: AudioParam, value: number, time = 0.12) => param.setTargetAtTime(value, now, time);
      const near = 1 - 0.86 * s.away;
      glide(master.gain, level * 0.50, 0.2);

      // Idle about 1700 rpm; the belt holds the engine near 5000 once rolling.
      const clutch = clamp(s.speed / 7);
      const hertz = 14.5 + clutch * 25 + s.speed * 0.22 + s.gas * 9;
      glide(fire.frequency, hertz, 0.18);
      glide(body.frequency, hertz * 2.003, 0.18);
      glide(muffler.frequency, (260 + clutch * 120 + s.gas * 300) * (1 - 0.6 * s.away), 0.15);
      glide(engine.gain, s.running * near * (0.32 - clutch * 0.06 + s.gas * 0.05), 0.14);
      glide(gateDepth.gain, 0.04 + s.gas * 0.06, 0.15);
      glide(belt.frequency, 340 + s.speed * 11 + s.gas * 40, 0.2);
      glide(beltGain.gain, s.running * near * clutch * 0.0028, 0.2);
      if (s.running > 0.5 && wasRunning <= 0.5) {
        // Catching: two quick coughs before the idle settles.
        engine.gain.cancelScheduledValues(now);
        engine.gain.setValueAtTime(0.02, now);
        engine.gain.linearRampToValueAtTime(0.24, now + 0.07);
        engine.gain.linearRampToValueAtTime(0.09, now + 0.18);
        engine.gain.linearRampToValueAtTime(0.27, now + 0.30);
        engine.gain.setTargetAtTime(0.20, now + 0.34, 0.2);
      }
      wasRunning = s.running;

      const v = clamp(s.speed / 26);
      glide(windGain.gain, (0.015 + v * v * 0.34) * (1 - 0.5 * s.away) * (1 - s.inside * 0.9), 0.2);
      glide(windTone.frequency, 180 + v * 900, 0.25);
      glide(tyreGain.gain, v * near * (1 - s.inside) * 0.050, 0.2);
      glide(tyreTone.frequency, 1900 + v * 1500, 0.25);
      glide(seaGain.gain, (1 - s.inside * 0.75) * (0.055 + 0.05 * s.away), 0.4);
      glide(swellDepth.gain, 0.022 * (1 - s.inside), 0.4);

      const index = Math.floor(s.distance / LAMP_GAP + 0.02);
      if (lamp >= 0 && index > lamp && index - lamp < 3 && s.speed > 3 && s.away < 0.6) {
        const length = clamp(5.5 / s.speed, 0.16, 0.6);
        const peak = 0.030 + v * 0.045;
        passGain.gain.cancelScheduledValues(now);
        passGain.gain.setTargetAtTime(peak * near, now, length * 0.22);
        passGain.gain.setTargetAtTime(0, now + length * 0.7, length * 0.45);
        passTone.frequency.cancelScheduledValues(now);
        passTone.frequency.setTargetAtTime(980, now, length * 0.2);
        passTone.frequency.setTargetAtTime(430, now + length * 0.5, length * 0.5);
        passPan.pan.cancelScheduledValues(now);
        passPan.pan.setTargetAtTime(0.1, now, 0.03);
        passPan.pan.setTargetAtTime(0.75, now + length * 0.4, length * 0.5);
      }
      lamp = index;
    },
    dispose() {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, 0.05);
      sources.forEach((source) => source.stop(now + 0.3));
      setTimeout(() => limiter.disconnect(), 400);
    },
  };
}

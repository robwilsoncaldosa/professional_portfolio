/**
 * How a person types: bursts, a pause to think, the odd double stroke. Hands
 * and sound read the same score, so they agree without sharing state.
 */
const BEAT = 8.2;

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

const smooth = (t: number) => {
  const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f);
  return hash(i) * (1 - k) + hash(i + 1) * k;
};

export const beatAt = (time: number) => Math.floor(time * BEAT);

/** Strength of the key pressed on this beat, 0 for none. `drive` 0..1 thins or thickens the pauses. */
export function keyOn(beat: number, drive: number): number {
  const mood = smooth((beat / BEAT) * 0.42);
  if (mood < 0.62 - drive * 0.34) return 0;
  const stroke = hash(beat * 3.3);
  return stroke < 0.22 ? 0 : 0.45 + stroke * 0.55;
}

/** How far a hand is pressed down right now (0..1); hands alternate. */
export function handDip(time: number, side: number, drive: number): number {
  let dip = 0;
  const now = beatAt(time);
  for (let beat = now - 1; beat <= now; beat++) {
    if ((hash(beat * 1.9) > 0.5 ? 1 : -1) !== side) continue;
    const since = time - beat / BEAT;
    if (since >= 0 && since < 0.2) dip = Math.max(dip, keyOn(beat, drive) * Math.sin((since / 0.2) * Math.PI));
  }
  return dip;
}

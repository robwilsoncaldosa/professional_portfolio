import { DataTexture, NearestFilter, RGBAFormat, RedFormat, UnsignedByteType } from 'three';

/** The whole episode is drawn with these 32 colours and nothing else. */
const COLOURS = [
  // 0-9 night violet up to moonlight
  '#0a0612', '#160d29', '#231646', '#342463', '#4a3681', '#67509f', '#8a76bd', '#b3a5d8', '#dcd3ee', '#fff8e7',
  // 10-14 sea
  '#0f1636', '#18295f', '#25478f', '#3f72b8', '#7db2de',
  // 15 lit leaf
  '#5fae7c',
  // 16-19 sand
  '#776380', '#a68f98', '#d3bfab', '#f2e4c6',
  // 20-26 blood, torch, flame
  '#35111f', '#6b1c2c', '#ab2833', '#e0503c', '#f3863d', '#fcbd56', '#ffe9a3',
  // 27-29 wood and skin, 30-31 leaves
  '#4b2a33', '#7f4b41', '#bb8060', '#12343b', '#24655a',
] as const;

export const PALETTE_SIZE = COLOURS.length;

/**
 * Every material is a ramp of eight palette entries from shadow to light,
 * once for moonlight and once for torchlight. Lighting only ever picks a
 * step on a ramp, so no colour outside the palette can appear.
 */
const RAMPS = {
  sky: [[0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 5, 6, 7]],
  sand: [[1, 2, 3, 4, 16, 17, 18, 19], [20, 27, 28, 28, 29, 24, 25, 26]],
  wet: [[1, 10, 2, 3, 4, 5, 16, 17], [20, 20, 27, 28, 28, 29, 24, 25]],
  grass: [[0, 0, 1, 10, 30, 30, 31, 15], [20, 27, 30, 31, 31, 15, 25, 26]],
  rock: [[0, 1, 2, 3, 4, 5, 6, 7], [0, 20, 27, 28, 28, 29, 24, 25]],
  wood: [[0, 1, 20, 27, 27, 28, 28, 29], [20, 20, 27, 28, 28, 29, 24, 25]],
  thatch: [[1, 2, 3, 27, 28, 16, 17, 18], [20, 27, 28, 28, 29, 24, 25, 26]],
  leaf: [[0, 0, 1, 10, 30, 30, 31, 15], [0, 20, 30, 30, 31, 31, 15, 25]],
  // Things too far away to have a colour of their own.
  haze: [[0, 1, 1, 2, 2, 3, 4, 5], [0, 1, 1, 2, 2, 3, 4, 5]],
  skin: [[20, 27, 27, 28, 28, 29, 29, 18], [20, 27, 28, 28, 29, 29, 24, 25]],
  pale: [[27, 28, 28, 29, 29, 18, 18, 19], [27, 28, 29, 29, 24, 25, 26, 26]],
  red: [[1, 20, 21, 21, 22, 22, 23, 23], [20, 21, 22, 22, 23, 23, 24, 25]],
  steel: [[1, 10, 12, 6, 7, 7, 8, 9], [20, 27, 5, 6, 24, 25, 26, 9]],
  blade: [[4, 5, 6, 7, 8, 8, 9, 9], [28, 29, 24, 25, 26, 26, 9, 9]],
  navy: [[0, 1, 10, 10, 11, 11, 12, 13], [20, 20, 2, 3, 3, 4, 28, 29]],
  gold: [[27, 28, 29, 24, 25, 25, 26, 9], [28, 29, 24, 25, 25, 26, 26, 9]],
  cream: [[3, 4, 5, 16, 17, 18, 19, 9], [28, 29, 29, 24, 25, 26, 26, 9]],
  hair: [[0, 0, 0, 1, 1, 2, 2, 3], [0, 0, 0, 20, 20, 27, 27, 28]],
  sea: [[10, 10, 11, 11, 12, 13, 14, 8], [10, 20, 21, 22, 23, 24, 25, 26]],
  foam: [[5, 6, 7, 7, 8, 8, 9, 9], [28, 29, 24, 25, 26, 26, 9, 9]],
  // From here on the ramp ignores the lights.
  glow: [[21, 22, 23, 24, 24, 25, 26, 9], [21, 22, 23, 24, 24, 25, 26, 9]],
  white: [[9, 9, 9, 9, 9, 9, 9, 9], [9, 9, 9, 9, 9, 9, 9, 9]],
  marker: [[24, 24, 25, 25, 26, 26, 9, 9], [24, 24, 25, 25, 26, 26, 9, 9]],
} as const satisfies Record<string, readonly [readonly number[], readonly number[]]>;

export type RampName = keyof typeof RAMPS;
const RAMP_NAMES = Object.keys(RAMPS) as RampName[];
export const RAMP = Object.fromEntries(RAMP_NAMES.map((name, i) => [name, i])) as Record<RampName, number>;
export const FIRST_UNLIT_RAMP = RAMP.glow;

/** `#define R_SAND 1` and so on, for the shaders. */
export const RAMP_DEFINES = RAMP_NAMES.map((name, i) => `#define R_${name.toUpperCase()} ${i}`).join('\n');

/** How many colours each console generation may show, from the first frame on. */
const GENERATIONS: readonly (readonly number[])[] = [
  [0, 2, 4, 6, 9],
  [0, 1, 2, 4, 6, 8, 9, 12, 21, 23, 28],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 17, 19, 21, 23, 25, 27, 28, 29, 31],
  COLOURS.map((_, i) => i),
];
export const FADE_STEPS = 8;

type Rgb = readonly [number, number, number];
const toRgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

function nearest([r, g, b]: Rgb, allowed: readonly number[], colours: readonly Rgb[]) {
  let best = allowed[0];
  let distance = Infinity;
  for (const i of allowed) {
    const c = colours[i];
    const mean = (r + c[0]) / 2;
    // "Redmean": cheap, and close enough to perceived distance for 32 colours.
    const d = (2 + mean / 256) * (r - c[0]) ** 2 + 4 * (g - c[1]) ** 2 + (2 + (255 - mean) / 256) * (b - c[2]) ** 2;
    if (d < distance) { distance = d; best = i; }
  }
  return best;
}

function texture(data: Uint8Array<ArrayBuffer>, width: number, height: number, format: typeof RedFormat | typeof RGBAFormat) {
  const map = new DataTexture(data, width, height, format, UnsignedByteType);
  map.minFilter = map.magFilter = NearestFilter;
  map.needsUpdate = true;
  return map;
}

/** x: 8 moonlit steps then 8 torchlit steps, y: ramp. Holds palette indices. */
export function createRampTexture() {
  const data = new Uint8Array(RAMP_NAMES.length * 16);
  RAMP_NAMES.forEach((name, row) => data.set([...RAMPS[name][0], ...RAMPS[name][1]], row * 16));
  return texture(data, 16, RAMP_NAMES.length, RedFormat);
}

/**
 * x: palette index, y: generation * FADE_STEPS + fade. Fading walks each
 * colour down to violet-black through colours that are themselves in the
 * palette, the way old consoles faded a scene.
 */
export function createPaletteTexture() {
  const colours = COLOURS.map(toRgb);
  const data = new Uint8Array(PALETTE_SIZE * GENERATIONS.length * FADE_STEPS * 4);
  GENERATIONS.forEach((allowed, generation) => {
    // The sky fades through violets only, or the moon would pass through brown.
    const violets = allowed.filter((i) => i < 10);
    for (let fade = 0; fade < FADE_STEPS; fade++) {
      const keep = 1 - fade / (FADE_STEPS - 1);
      colours.forEach((c, i) => {
        const faded: Rgb = [c[0] * keep + 10 * (1 - keep), c[1] * keep + 6 * (1 - keep), c[2] * keep + 18 * (1 - keep)];
        const pick = colours[nearest(faded, i < 10 && fade > 0 ? violets : allowed, colours)];
        data.set([pick[0], pick[1], pick[2], 255], ((generation * FADE_STEPS + fade) * PALETTE_SIZE + i) * 4);
      });
    }
  });
  return texture(data, PALETTE_SIZE, GENERATIONS.length * FADE_STEPS, RGBAFormat);
}

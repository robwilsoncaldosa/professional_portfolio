/**
 * The plan of the city. It is a real split keyboard, laid out again and again:
 * the split is the avenue that runs to the monitor, the space between two
 * boards is a cross street. One unit is the width of one key.
 */

export interface Key {
  x: number;
  z: number;
  width: number;
  legend: string;
  /** How far the bottom of the cap stands above the street when nothing happens. */
  rest: number;
  tone: 'graphite' | 'paper' | 'red';
}

type Row = readonly (string | readonly [legend: string, width: number])[];

// Nearest row first. The rows of a real keyboard are shifted, so the avenue between the halves is never quite straight.
const LEFT: readonly Row[] = [
  [['Ctrl', 1.25], ['Fn', 1.25], ['Alt', 1.25], ['', 3.25]],
  [['Shift', 2.25], 'Z', 'X', 'C', 'V', 'B'],
  [['Caps', 1.75], 'A', 'S', 'D', 'F', 'G'],
  [['Tab', 1.5], 'Q', 'W', 'E', 'R', 'T'],
  ['Esc', '1', '2', '3', '4', '5', '6'],
];
const RIGHT: readonly Row[] = [
  [['', 2.75], 'Left', 'Down', 'Up', 'Right', ['Ctrl', 1.25]],
  ['N', 'M', ',', '.', '/', ['Shift', 2.75]],
  ['H', 'J', 'K', 'L', ';', "'", ['Enter', 2.25]],
  ['Y', 'U', 'I', 'O', 'P', '[', ']', ['\\', 1.5]],
  ['7', '8', '9', '0', '-', '=', ['Del', 2]],
];

const AVENUE = 2;
const BOARD = 15;
const DEPTH = 6.2;
const FRONT = 7;
const BOARDS = 6;

export const AVENUES = [-19, -9, 0, 10, 19] as const;
export const CROSSINGS = Array.from({ length: BOARDS }, (_, board) => FRONT - 5.1 - board * DEPTH);
/** Where the light of the streets ends. */
export const LAND = { left: -27.5, right: 20, near: 8, far: -29 } as const;

/** The part of the world that the height map and the light map cover. */
export const MAP = { x: -30, z: -36, width: 52, depth: 48 } as const;

/** The size of a cap, and how much of a unit stays open between two of them. */
export const CAP = { height: 0.66, gap: 0.12, taper: 0.115, fillet: 0.06, dish: 0.07 } as const;

/** The monitor stands behind the city like a moon that has just come up. */
export const SCREEN = { x: 0, y: 8.9, z: -34, height: 14 } as const;
/** It has the shape of the frame, except that a phone gets one that is nearly square. */
export const screenWidth = (aspect: number) => SCREEN.height * (aspect < 1 ? 1.2 : Math.min(2.2, Math.max(1.5, aspect)));

export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

const widthOf = (row: Row) => row.reduce((sum, key) => sum + (typeof key === 'string' ? 1 : key[1]), 0);

/** Low along the near edge, a skyline toward the monitor, a few towers in between. */
function restOf(x: number, z: number, seed: number) {
  const district = hash(Math.round(x / 4) * 3.1 + Math.round(z / 5) * 7.7);
  const tower = hash(seed * 1.7) ** 4;
  const skyline = ramp(-6, -27, z) * (0.35 + 0.75 * hash(seed * 2.3));
  const facade = ramp(3.2, 1.2, Math.abs(x)) * 0.18;
  return 0.12 + district * 0.22 + hash(seed) * 0.16 + tower * 0.75 * ramp(8, 1, z) + skyline + facade;
}

/** The key Rob sits on. Its print is the two dots. */
export const HERO = { x: 5.25, z: 5, rest: 1.5 } as const;

export interface City {
  keys: Key[];
  hero: number;
  enter: number;
}

/** `wide` adds the boards to the left and right that a phone never sees. */
export function layCity(wide: boolean): City {
  const keys: Key[] = [];
  let hero = 0, enter = 0;
  const lay = (row: Row, from: number, z: number) => {
    let x = from;
    for (const entry of row) {
      const [legend, width] = typeof entry === 'string' ? ([entry, 1] as const) : entry;
      const seed = keys.length + 1;
      const at = x + width / 2;
      const pale = width < 2 && hash(seed * 5.9) > 0.965;
      keys.push({ x: at, z, width, legend, rest: restOf(at, z, seed), tone: pale ? 'paper' : 'graphite' });
      x += width;
    }
  };

  for (let board = 0; board < BOARDS; board++) {
    // The middle board, then its neighbours. The right one only needs its near half.
    const starts = wide && board > 0 ? [-8, -10 - BOARD - AVENUE, 11] : [-8];
    for (const start of starts) {
      LEFT.forEach((row, index) => lay(row, start, FRONT - board * DEPTH - index));
      if (start > 0) continue;
      RIGHT.forEach((row, index) => lay(row, start + widthOf(LEFT[index]) + AVENUE, FRONT - board * DEPTH - index));
    }
  }

  keys.forEach((key, index) => {
    if (key.legend === ';' && key.x === HERO.x && key.z === HERO.z) hero = index;
    if (key.legend === 'Enter' && key.x > 0 && Math.abs(key.z - (FRONT - DEPTH - 2)) < 0.01) enter = index;
  });
  Object.assign(keys[hero], { rest: HERO.rest, tone: 'paper', legend: ':' });
  Object.assign(keys[enter], { rest: 0.62, tone: 'red' });
  return { keys, hero, enter };
}

const SHIFTED: Record<string, string> = {
  '(': '9', ')': '0', '*': '8', '%': '5', '!': '1', '_': '-', '+': '=', '{': '[', '}': ']', '<': ',', '>': '.', '?': '/', ':': ';', '"': "'", '|': '\\', ' ': '',
};
/** Which key types a character. */
export const legendFor = (character: string) => SHIFTED[character] ?? character.toUpperCase();

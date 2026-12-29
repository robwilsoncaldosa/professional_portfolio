import { mix, smooth, span } from './math';
import { BAR, LOW_BAR, crouch, hang, pushUp, reach, row, sit, spent, stand, stride } from './moves';
import { between, type Stance } from './stance';

/**
 * Half a year on one comic page. Every shot is a pure function of the scroll
 * position and of how far the visitor is holding him up, so scrubbing back
 * and forth is always stable.
 */

/** Days until the first pull-up. */
export const DAYS = 180;
const FIRST_TRY = 0.35;
/** The big picture is a panel of the page before and after the work. */
const SHRUNK = 0.385;
const GROWN = [0.612, 0.655] as const;
/** The chin clears the bar. */
export const CLEARED = 0.832;
const LET_GO = 0.888;

type Key = readonly [at: number, stance: Stance];

function timeline(keys: readonly Key[], p: number): Stance {
  const next = keys.findIndex(([at]) => at > p);
  if (next === 0) return keys[0][1];
  if (next < 0) return keys[keys.length - 1][1];
  const [from, a] = keys[next - 1];
  const [to, b] = keys[next];
  return between(a, b, smooth(p, from, to));
}

const FIRST_DAY: readonly Key[] = [
  [0.03, stand(-8, 1)],
  [0.075, stand(36, 0.8)],
  [0.112, stand(40, 0.7)],
  [0.124, crouch],
  [0.136, reach],
  [0.146, hang(0, { sway: 0.05 })],
  [0.158, hang(0, { sway: -0.03 })],
  [0.174, hang(0.05, { strain: 0.6 })],
  [0.187, hang(0.11, { strain: 1, kick: 0.7 })],
  [0.198, hang(0.12, { strain: 1, kick: -0.8 })],
  [0.209, hang(0.09, { strain: 1, kick: 0.6 })],
  [0.221, hang(0, { strain: 0.3, sway: 0.02 })],
  [0.236, crouch],
  [0.25, spent],
  [0.27, spent],
  [0.283, stand(38, 0.9)],
  [0.291, crouch],
  [0.301, reach],
  [0.309, hang(0, { sway: 0.05 })],
  [0.32, hang(0.06, { strain: 0.8 })],
  [0.33, hang(0.09, { strain: 1, kick: -0.7 })],
  [0.34, hang(0.05, { strain: 1, kick: 0.6 })],
  [FIRST_TRY, hang(0)],
];
/** After the first one: down, breathe, look up, again. */
const AGAIN: readonly Key[] = [
  [LET_GO, hang(1, { strain: 0.4 })],
  [0.905, hang(0.4, { strain: 0.4 })],
  [0.915, hang(0, { sway: 0.02 })],
  [0.927, crouch],
  [0.942, stand(4, 0.1)],
  [0.957, stand(8, 0)],
  [0.972, stand(40, 0)],
  [0.981, crouch],
  [0.99, reach],
  [1, hang(0, { sway: 0.03 })],
];

/** How high he gets by himself on the day it works. He sticks half way. */
const climb = (p: number) => 0.42 * smooth(p, 0.69, 0.75) + 0.16 * span(p, 0.745, 0.79) + 0.42 * smooth(p, 0.785, CLEARED);

/** Whether the story has him hanging. If not, a hold starts with a jump. */
export const onBarAt = (p: number) => (p > 0.146 && p < 0.221) || (p > 0.309 && p < 0.915) || p > 0.995;

/** What the visitor's hold adds: how far he has got hold of the bar, and how high he is, 0..1. */
export interface Hold {
  grab: number;
  pull: number;
  strain: number;
}

/** From where the scroll has him to where the hold has him, by way of a jump if he was on the ground. */
function held(base: Stance, onBar: boolean, { grab, pull, strain }: Hold, kick: number): Stance {
  if (grab <= 0) return base;
  const up = hang(pull, { strain, kick });
  if (onBar) return between(base, up, smooth(grab, 0, 0.4));
  return grab < 0.5 ? between(base, reach, smooth(grab, 0, 0.5)) : between(reach, up, smooth(grab, 0.5, 1));
}

export interface View {
  /** Camera around him, degrees: 0 looks him in the face, 90 at his left side. */
  azimuth: number;
  height: number;
  distance: number;
  /** World point in the middle of the panel, and how many metres have to fit around it. */
  target: readonly [number, number, number];
  tall: number;
  wide: number;
}

export type Slot = 'tall' | 'top' | 'middle' | 'low';

export interface Shot {
  slot: Slot;
  /** Wipes in over the first range and is wiped out over the second. */
  enter: readonly [number, number];
  leave: readonly [number, number];
  /** 0 a panel in its slot, 1 the whole page. */
  grown: (p: number) => number;
  night: boolean;
  view: (p: number) => View;
  stance: (p: number, hold: Hold, kick: number) => Stance;
  /** Height of the bar, or 0. */
  bar: number;
  step: number;
  /** World point behind him and radius in metres, or null. */
  sun: ((p: number, hold: Hold) => readonly [x: number, y: number, radius: number]) | null;
  rain: boolean;
  /** Where the neighbourhood stands behind this view. `far`: only its roofs show. */
  town: { shift: number; far?: boolean } | null;
}

const never = [2, 3] as const;
const small = () => 0;
/** Scroll that becomes repetitions: 0 down, 1 up. */
const reps = (p: number, from: number, length: number) => 0.5 - 0.5 * Math.cos(((p - from) / length) * Math.PI * 2);
const floorView = (azimuth: number): View => ({ azimuth, height: 0.62, distance: 4.4, target: [0, 0.36, -0.02], tall: 1.04, wide: 1.95 });

export const SHOTS: readonly Shot[] = [
  {
    // Day one, and then: just hang, a little longer every day.
    slot: 'tall',
    enter: [-1, 0],
    leave: [0.468, 0.486],
    grown: (p) => 1 - smooth(p, FIRST_TRY, SHRUNK),
    night: false,
    view: (p) => ({ azimuth: mix(34, 27, smooth(p, 0, FIRST_TRY)), height: 0.5, distance: 5.4, target: [0, 1.3, 0], tall: 2.88, wide: mix(1.9, 1.15, smooth(p, FIRST_TRY, SHRUNK)) }),
    stance: (p, hold, kick) => {
      const day = p > FIRST_TRY ? hang(0.1 * reps(p, FIRST_TRY, 0.06), { sway: 0.025 * Math.sin((p - FIRST_TRY) * 90) }) : timeline(FIRST_DAY, p);
      return held(day, onBarAt(p), hold, kick);
    },
    bar: BAR,
    step: 0,
    sun: () => [0.72, 0.42, 0.62],
    rain: false,
    town: { shift: 0.02 },
  },
  {
    slot: 'top',
    enter: [0.382, 0.4],
    leave: [0.498, 0.516],
    grown: small,
    night: false,
    view: () => floorView(68),
    stance: (p, hold) => pushUp(Math.max(reps(p, 0.372, 0.036), hold.pull * hold.grab), false, 0.5),
    bar: 0,
    step: 0,
    sun: null,
    rain: false,
    town: { shift: 0.7, far: true },
  },
  {
    slot: 'middle',
    enter: [0.41, 0.428],
    leave: [0.528, 0.546],
    grown: small,
    night: false,
    view: () => ({ azimuth: -66, height: 0.85, distance: 5, target: [0, 0.86, 0], tall: 1.82, wide: 3 }),
    stance: (p) => stride((p - 0.41) * 190, 0),
    bar: 0,
    step: 0,
    sun: () => [0, 0.95, 0.5],
    rain: false,
    town: { shift: -0.08 },
  },
  {
    slot: 'low',
    enter: [0.439, 0.457],
    leave: [0.558, 0.576],
    grown: small,
    night: false,
    view: () => ({ azimuth: -62, height: 0.75, distance: 4.4, target: [0, 0.56, 0.42], tall: 1.3, wide: 2.1 }),
    stance: (p, hold) => row(Math.max(reps(p, 0.43, 0.036), hold.pull * hold.grab), 0.5),
    bar: LOW_BAR,
    step: 0,
    sun: null,
    rain: false,
    town: null,
  },
  {
    // Rain is not a reason.
    slot: 'tall',
    enter: [0.468, 0.486],
    leave: [0.588, 0.606],
    grown: small,
    night: true,
    view: () => ({ azimuth: 206, height: 0.9, distance: 5.4, target: [0, 1.42, 0], tall: 2.75, wide: 1.15 }),
    stance: (p, hold, kick) => held(hang(0.36 * reps(p, 0.48, 0.055), { strain: 0.7 * reps(p, 0.48, 0.055) }), true, hold, kick),
    bar: BAR,
    step: 0,
    sun: null,
    rain: true,
    town: { shift: 0.2 },
  },
  {
    // The same picture as before, off the knees.
    slot: 'top',
    enter: [0.498, 0.516],
    leave: GROWN,
    grown: small,
    night: false,
    view: () => floorView(68),
    stance: (p, hold) => pushUp(Math.max(reps(p, 0.49, 0.036), hold.pull * hold.grab), true, 0.5),
    bar: 0,
    step: 0,
    sun: null,
    rain: false,
    town: { shift: 0.7, far: true },
  },
  {
    // Rest is part of it.
    slot: 'middle',
    enter: [0.528, 0.546],
    leave: GROWN,
    grown: small,
    night: false,
    view: () => ({ azimuth: 38, height: 0.8, distance: 4.6, target: [0.35, 0.62, 0], tall: 1.42, wide: 2.4 }),
    stance: () => sit,
    bar: 0,
    step: 0.42,
    sun: null,
    rain: false,
    town: { shift: 0.5, far: true },
  },
  {
    slot: 'low',
    enter: [0.558, 0.576],
    leave: GROWN,
    grown: small,
    night: true,
    view: () => ({ azimuth: -66, height: 0.7, distance: 5, target: [0, 0.86, 0], tall: 1.82, wide: 3 }),
    stance: (p) => stride((p - 0.558) * 260, 1),
    bar: 0,
    step: 0,
    sun: () => [0, 0.75, 0.72],
    rain: false,
    town: { shift: -0.1 },
  },
  {
    // Slow on the way down. Then the day it works.
    slot: 'tall',
    enter: [0.588, 0.606],
    leave: never,
    grown: (p) => smooth(p, ...GROWN),
    night: true,
    view: (p) => ({ azimuth: mix(24, 18, smooth(p, 0.66, CLEARED)), height: 0.78, distance: 5.4, target: [0, 1.32, 0], tall: 2.88, wide: mix(1.15, 1.9, smooth(p, ...GROWN)) }),
    stance: (p, hold, kick) => {
      const down = smooth(p, 0.595, 0.665);
      const u = climb(p);
      const story = p < 0.67 ? hang(0.72 * (1 - down), { strain: 0.8 * (1 - down) }) : p < LET_GO ? hang(u, { strain: Math.min(1, u * 1.7) * mix(1, 0.4, smooth(p, CLEARED - 0.01, CLEARED + 0.02)) }) : timeline(AGAIN, p);
      const pull = p < LET_GO ? Math.max(hold.pull, u) : hold.pull;
      return held(story, onBarAt(p), { ...hold, pull }, kick * 0.4);
    },
    bar: BAR,
    step: 0,
    sun: (p, hold) => [0, mix(0.05, 1.93, Math.max(smooth(p, 0.67, CLEARED), hold.grab > 0.5 ? hold.pull : 0)), 0.82],
    rain: false,
    town: { shift: 0.02 },
  },
];

/** How high the story has him while he is trying the real thing. */
export const pullAt = (p: number) => (p > 0.67 && p < LET_GO ? climb(p) : 0);

/** Height he can reach by his own strength at this point, 0..1. */
export const limitAt = (p: number) => (p < 0.36 ? 0.13 : p < 0.66 ? mix(0.16, 0.55, span(p, 0.36, 0.64)) : p < 0.75 ? mix(0.55, 0.8, span(p, 0.66, 0.75)) : mix(0.8, 1, smooth(p, 0.75, 0.77)));

export const fitnessAt = (p: number) => smooth(p, 0.36, 0.68);

export const dayAt = (p: number) => (p < 0.36 ? 1 : p < 0.65 ? mix(1, 152, span(p, 0.36, 0.65)) : mix(152, DAYS, span(p, 0.65, CLEARED)));

/** His feet hitting the ground, 0..1 from the moment they do. */
export const landedAt = (p: number) => (p > 0.232 && p < 0.29 ? span(p, 0.232, 0.262) : p > 0.923 && p < 0.96 ? span(p, 0.923, 0.953) : 0);

/** The sets in the panels, as one rhythm: 0 between them, up to 1 at the top of a repetition. */
export const workAt = (p: number) => (p > 0.39 && p < 0.61 ? reps(p, 0.372, 0.036) : 0);

/** Paper turns black. */
export const turnAt = (p: number) => smooth(p, 0.56, 0.615);

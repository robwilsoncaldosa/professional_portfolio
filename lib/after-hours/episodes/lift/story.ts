import { clamp01, mix, smooth, span } from './math';
import { bake, blend, either, flow, hangAt, holdOn, type Key } from './motion';
import { BAR, LEVER_BAR, LOW_BAR, above, crouch, falling, hang, lever, pushUp, reach, row, spent, stand, stride, swing } from './moves';
import { between, raised, setBack, type Stance } from './stance';

/**
 * Half a year on one comic page, or so he thinks. It starts honest and then
 * goes a little better every day than anything does. At the end the page
 * tears; what is behind it is in truth.ts. Every shot is a pure function of
 * the scroll position and of how far the visitor is holding him up, so
 * scrubbing back and forth is always stable.
 */

/** Days in the dream. */
export const DAYS = 200;
const FIRST_TRY = 0.215;
/** The big picture is a panel of the page before and after the work. */
const SHRUNK = 0.25;
const GROWN = [0.435, 0.472] as const;
/** The best rep of all stops in the air. */
export const FREEZE = 0.612;
const TEAR = [0.622, 0.668] as const;

const FIRST_DAY: readonly Key[] = [
  [0, hang(0)],
  [0.018, hang(0, { sway: 0.03 })],
  [0.036, hang(0.05, { strain: 0.6 })],
  [0.052, hang(0.11, { strain: 1, kick: 0.7 })],
  [0.064, hang(0.12, { strain: 1, kick: -0.8 })],
  [0.076, hang(0.09, { strain: 1, kick: 0.6 })],
  [0.088, hang(0, { strain: 0.3, sway: 0.02 })],
  [0.0955, falling],
  [0.104, crouch],
  [0.12, spent],
  [0.136, spent],
  [0.148, stand(38, 0.9)],
  [0.156, crouch],
  [0.1625, swing],
  [0.17, reach],
  [0.18, hang(0, { sway: 0.04 })],
  [0.19, hang(0.14, { strain: 0.8 })],
  [0.202, hang(0.34, { strain: 0.9 })],
  [FIRST_TRY, hang(0)],
];

/** The hand over the bar: bar first, then the grip, then the weight. */
const GRIP_AT = 0.32;
function arriving(enter: number): Stance {
  if (enter < GRIP_AT) {
    const t = smooth(enter, 0.17, GRIP_AT - 0.02);
    return raised(between(reach, hang(0), t), -0.9 * (1 - t));
  }
  const after = enter - GRIP_AT;
  return hang(0, { strain: 0.5 * Math.exp(-after * 7), sway: 0.07 * Math.exp(-after * 8) * Math.sin(after * 24) });
}
/** The two seconds before the story starts. */
export const arrives = bake(0, 1, arriving, 0.007);
/** The jolt that goes through the picture when his weight lands on the bar. */
export const jolt = (enter: number) => (enter < GRIP_AT ? 0 : Math.exp(-(enter - GRIP_AT) * 26) * Math.cos((enter - GRIP_AT) * 90));
export const grippedAt = (enter: number) => enter >= GRIP_AT;

/** The sets on the good day. Every one is quicker and cleaner. */
const SETS = [0.472, 0.508, 0.541, 0.572] as const;
/** What he tells himself he can do by then. */
const BEST = [0, 1, 6, 18, 40] as const;
const setAt = (p: number) => SETS.findLastIndex((at) => p >= at);
/** 0 hangs, 1 has the chin over the bar. */
const climb = (p: number) => {
  const i = setAt(p);
  if (i < 0) return 0;
  if (i === SETS.length - 1) return smooth(p, 0.578, 0.598);
  return 0.5 - 0.5 * Math.cos(span(p, SETS[i], SETS[i + 1]) * Math.PI * 2);
};
const effortless = (p: number) => smooth(p, 0.49, 0.56);
/** How far he flies past the bar at the end. */
const flight = (p: number) => smooth(p, 0.594, FREEZE);

/** Best set so far. */
export const repsAt = (p: number) => {
  if (p >= FREEZE) return BEST[BEST.length - 1];
  const i = setAt(p);
  if (i < 0) return 0;
  const topped = i < SETS.length - 1 && p >= (SETS[i] + SETS[i + 1]) / 2;
  return BEST[i + (topped ? 1 : 0)];
};

/** Whether the story has him hanging. If not, a hold starts with a jump. */
export const onBarAt = (p: number) => p < 0.09 || p > 0.172;
const hanging = (p: number) => 1 - smooth(p, 0.084, 0.096) + smooth(p, 0.166, 0.178);

/** What the visitor's hold adds, 0..1. */
export interface Hold {
  /** How far he has got hold of the bar. */
  grab: number;
  /** How high he is. */
  pull: number;
  strain: number;
  /** In truth: how far he has got up from the bed. */
  rise: number;
}

export interface View {
  /** Camera around him, degrees: 0 looks him in the face, 90 at his left side. */
  azimuth: number;
  height: number;
  distance: number;
  /** The middle of the panel in the world: metres up, and towards the reader. */
  middle: number;
  depth: number;
  /** How many metres have to fit around it. */
  tall: number;
  wide: number;
}

/** World point behind him, and radius, in metres. */
export interface Disc {
  x: number;
  y: number;
  radius: number;
}

export type Slot = 'tall' | 'top' | 'middle' | 'low';

export interface Shot {
  slot: Slot;
  /** Wipes in over the first range and is wiped out over the second. */
  enter: readonly [number, number];
  leave: readonly [number, number];
  /** Comes in from the right edge, where the big picture has already made room. */
  fromRight?: true;
  /** 0 a panel in its slot, 1 the whole page. */
  grown: (p: number) => number;
  night: boolean;
  view: (p: number) => View;
  /** Writes how he stands, with or without the visitor's help. */
  pose: (out: number[], p: number, hold: Hold, kick: number) => void;
  /** Height of the bar, or 0. */
  bar: number;
  sun: ((p: number) => Disc) | null;
  rain: boolean;
  /** Where the neighbourhood stands behind this view. `far`: only its roofs show. */
  town: { shift: number; far?: boolean } | null;
  /** The clock never moves: on the pole in the street, or hanging into the panel at this point of it. */
  clock: 'pole' | readonly [across: number, up: number];
  /** The end of his bed, always just inside the right edge: metres that show, metres behind him, degrees. */
  bed: readonly [shows: number, behind: number, turn: number];
}

const never = [2, 3] as const;
const small = () => 0;
/** Scroll that becomes repetitions: 0 down, 1 up. */
const reps = (p: number, from: number, length: number) => 0.5 - 0.5 * Math.cos(((p - from) / length) * Math.PI * 2);
const PACE = 0.031;
const fixed = <T>(value: T) => () => value;
/** The same object every time, brought up to date. */
const moving = <T>(value: T, move: (value: T, p: number) => void) => (p: number) => {
  move(value, p);
  return value;
};
const floorView = (up: number) => fixed<View>({ azimuth: 68, height: 0.62, distance: 4.4, middle: 0.36 + up, depth: -0.02, tall: 1.04, wide: 1.95 });

const firstDay = flow(FIRST_DAY);
/** Day one, and after it a little longer on the bar every day. */
const starts = bake(0, 0.345, (p) => (p > FIRST_TRY ? hang(0.14 * reps(p, FIRST_TRY, 0.05), { sway: 0.025 * Math.sin((p - FIRST_TRY) * 90) }) : firstDay(p)), 0.0028);
const kneels = bake(0, 1, (up) => pushUp(clamp01(up), false, 0.5), 0.015);
const flies = bake(0, 1, (up) => pushUp(clamp01(up * 1.25), true, 0.3, 0.18 * smooth(up, 0.6, 1)), 0.06);
const rows = bake(0, 1, (up) => row(clamp01(up), 0.4), 0.015);
const levers = bake(0, 1, (dip) => lever(clamp01(dip)), 0.015);
const walks = bake(0.22, 0.396, (p) => stride((p - 0.272) * 150, 0), 0.0009);
const runs = bake(0.4, 0.475, (p) => stride((p - 0.402) * 230, 1), 0.0007);

export const SHOTS: readonly Shot[] = [
  {
    // Day one, and then: just hang, a little longer every day.
    slot: 'tall',
    enter: [-2, -1],
    leave: [0.322, 0.34],
    grown: (p) => 1 - smooth(p, FIRST_TRY, SHRUNK),
    night: false,
    view: moving<View>({ azimuth: 34, height: 0.5, distance: 5.4, middle: 1.3, depth: 0, tall: 2.88, wide: 1.9 }, (view, p) => {
      view.azimuth = mix(34, 27, smooth(p, 0, FIRST_TRY));
      view.wide = mix(1.9, 1.15, smooth(p, FIRST_TRY, SHRUNK));
    }),
    pose: (out, p, { grab, pull, strain }, kick) => {
      starts(p, out);
      holdOn(out, grab, pull, strain, kick, hanging(p));
    },
    bar: BAR,
    sun: fixed({ x: 0.72, y: 0.42, radius: 0.62 }),
    rain: false,
    town: { shift: 0.02 },
    clock: 'pole',
    bed: [0.42, 0.9, 12],
  },
  {
    slot: 'top',
    // The first three come in over the big picture while it makes room, so the page is never empty.
    enter: [0.217, 0.235],
    fromRight: true,
    leave: [0.35, 0.368],
    grown: small,
    night: false,
    view: floorView(0),
    pose: (out, p, { pull, grab }) => kneels(either(reps(p, 0.24, PACE), pull * grab), out),
    bar: 0,
    sun: null,
    rain: false,
    town: { shift: 0.7, far: true },
    clock: [0.9, 0.7],
    bed: [0.16, 0.7, 12],
  },
  {
    slot: 'middle',
    enter: [0.225, 0.243],
    fromRight: true,
    leave: [0.376, 0.394],
    grown: small,
    night: false,
    view: fixed({ azimuth: -66, height: 0.85, distance: 5, middle: 0.86, depth: 0, tall: 1.82, wide: 3 }),
    pose: (out, p) => walks(p, out),
    bar: 0,
    sun: fixed({ x: 0, y: 0.95, radius: 0.5 }),
    rain: false,
    town: { shift: -0.08 },
    clock: [0.86, 0.72],
    bed: [0.34, 0.7, 12],
  },
  {
    slot: 'low',
    enter: [0.233, 0.251],
    fromRight: true,
    leave: [0.402, 0.42],
    grown: small,
    night: false,
    view: fixed({ azimuth: -62, height: 0.75, distance: 4.4, middle: 0.56, depth: 0.42, tall: 1.3, wide: 2.1 }),
    pose: (out, p, { pull, grab }) => rows(either(reps(p, 0.29, PACE), pull * grab), out),
    bar: LOW_BAR,
    sun: null,
    rain: false,
    town: null,
    clock: [0.86, 0.76],
    bed: [0.22, 0.8, 12],
  },
  {
    // Rain is not a reason.
    slot: 'tall',
    enter: [0.322, 0.34],
    leave: [0.415, 0.433],
    grown: small,
    night: true,
    view: fixed({ azimuth: 206, height: 0.9, distance: 5.4, middle: 1.42, depth: 0, tall: 2.75, wide: 1.15 }),
    pose: (out, p, { grab, pull, strain }, kick) => {
      const u = reps(p, 0.33, 0.045);
      hangAt(out, 0.62 * u, 0.6 * u, 0);
      holdOn(out, grab, pull, strain, kick, 1);
    },
    bar: BAR,
    sun: null,
    rain: true,
    town: { shift: 0.2 },
    clock: [0.2, 0.9],
    bed: [0.2, 0.7, 12],
  },
  {
    // The same picture as before. Now he leaves the ground.
    slot: 'top',
    enter: [0.35, 0.368],
    leave: GROWN,
    grown: small,
    night: false,
    view: floorView(0.06),
    pose: (out, p, { pull, grab }) => flies(either(reps(p, 0.35, 0.042), pull * grab), out),
    bar: 0,
    sun: fixed({ x: 0, y: 0.3, radius: 0.36 }),
    rain: false,
    town: { shift: 0.7, far: true },
    clock: [0.9, 0.7],
    bed: [0.16, 0.7, 12],
  },
  {
    slot: 'middle',
    enter: [0.376, 0.394],
    leave: GROWN,
    grown: small,
    night: false,
    view: fixed({ azimuth: -72, height: 0.7, distance: 5, middle: 0.8, depth: 0.26, tall: 1.72, wide: 2.7 }),
    pose: (out, p) => levers(reps(p, 0.376, 0.045), out),
    bar: LEVER_BAR,
    sun: fixed({ x: 0, y: 0.86, radius: 0.62 }),
    rain: false,
    town: { shift: -0.08 },
    clock: [0.9, 0.72],
    bed: [0.2, 0.7, 12],
  },
  {
    slot: 'low',
    enter: [0.402, 0.42],
    leave: GROWN,
    grown: small,
    night: true,
    view: fixed({ azimuth: -66, height: 0.7, distance: 5, middle: 0.86, depth: 0, tall: 1.82, wide: 3 }),
    pose: (out, p) => runs(p, out),
    bar: 0,
    sun: fixed({ x: 0, y: 0.75, radius: 0.86 }),
    rain: false,
    town: { shift: -0.1 },
    clock: [0.88, 0.74],
    bed: [0.34, 0.7, 12],
  },
  {
    // The day it works, and works, and works.
    slot: 'tall',
    enter: [0.415, 0.433],
    leave: never,
    grown: (p) => smooth(p, ...GROWN),
    night: false,
    view: moving<View>({ azimuth: 26, height: 0.7, distance: 5.4, middle: 1.32, depth: 0, tall: 2.88, wide: 1.15 }, (view, p) => {
      const up = smooth(p, 0.584, FREEZE);
      view.azimuth = mix(26, 9, smooth(p, 0.47, FREEZE));
      view.height = mix(0.7, 0.45, up);
      view.middle = mix(1.32, 1.78, up);
      view.tall = mix(2.88, 3.3, up);
      view.wide = mix(1.15, 1.9, smooth(p, ...GROWN));
    }),
    pose: (out, p, { grab, pull, strain }, kick) => {
      const u = either(climb(p), pull * grab);
      const over = flight(p);
      hangAt(out, u, either(Math.sin(Math.PI * clamp01(u)), strain * 0.5) * (1 - effortless(p)), kick * 0.3);
      blend(out, out, above, over);
      // His chest has to come around the bar, not through it.
      setBack(out, 0.1 * Math.sin(Math.PI * over));
    },
    bar: BAR,
    sun: moving<Disc>({ x: 0, y: 0.2, radius: 0.8 }, (sun, p) => {
      sun.y = mix(0.2, 2.0, smooth(p, 0.45, 0.6));
      sun.radius = mix(0.8, 1.3, smooth(p, 0.47, FREEZE));
    }),
    rain: false,
    town: { shift: 0.02 },
    clock: 'pole',
    bed: [0.42, 0.9, 12],
  },
];

/** How high the story has him on the good day. */
export const pullAt = (p: number) => climb(p);

/** Height he can reach at this point, 0..1. */
export const limitAt = (p: number) => (p < 0.16 ? 0.13 : p < 0.45 ? mix(0.34, 0.9, span(p, 0.2, 0.45)) : 1);

/** 1 is what half a year can do. The rest is imagination. */
export const fitnessAt = (p: number) => smooth(p, 0.2, 0.45) + 0.7 * smooth(p, 0.46, 0.6);

/** Days go by faster and faster. */
export const dayAt = (p: number) => 1 + (DAYS - 1) * span(p, FIRST_TRY, FREEZE) ** 1.4;

/** His feet hitting the ground, 0..1 from the moment they do. */
export const landedAt = (p: number) => (p > 0.099 && p < 0.15 ? span(p, 0.099, 0.128) : 0);

/** The sets in the panels, as one rhythm: 0 between them, up to 1 at the top of a repetition. */
export const workAt = (p: number) => (p > 0.24 && p < 0.43 ? reps(p, 0.24, PACE) : 0);

/** Everything bolder: heavier lines, then a red sky. */
export const boldAt = (p: number) => smooth(p, 0.25, 0.6);
export const gloryAt = (p: number) => smooth(p, 0.488, 0.6);

/** 0 the page is whole, 1 both halves are gone. */
export const tearAt = (p: number) => span(p, ...TEAR);

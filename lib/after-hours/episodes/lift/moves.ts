import { mix, smooth } from './math';
import { stance, type Stance } from './stance';

/** The pull-up bar, two low ones, the one in his doorway, and half the distance between his hands. */
export const BAR = 2.3;
export const LOW_BAR = 0.98;
export const LEVER_BAR = 1.36;
export const ROD = 1.9;
const GRIP = 0.27;

export const stand = (nod: number, slump = 0): Stance =>
  stance({
    hip: [0, 0.862 - slump * 0.012, -0.02],
    lean: slump * 9,
    curl: 0.35 + slump * 0.45,
    nod,
    shrug: Math.max(0, slump) * 0.25,
    hands: [0.25, 0.755 - slump * 0.015, 0.05 + slump * 0.06],
    ankles: [0.115, 0.08, -0.03],
  });

/** Hands on the knees, getting his breath back. */
export const spent = stance({
  hip: [0, 0.78, -0.16],
  lean: 46,
  curl: 0.8,
  nod: -22,
  hands: [0.16, 0.54, 0.1],
  elbows: [0.9, -0.2, -0.3],
  ankles: [0.14, 0.08, -0.05],
  shrug: 0.4,
});

/** Off the bar and on the way down, arms in front of him. */
export const falling = stance({
  hip: [0, 0.98, -0.07],
  lean: 7,
  curl: 0.3,
  nod: 4,
  hands: [0.34, 1.52, 0.36],
  elbows: [0.6, -1, -0.2],
  ankles: [0.1, 0.22, -0.08],
  toes: 38,
  strain: 0.3,
});

export const crouch = stance({
  hip: [0, 0.66, -0.17],
  lean: 38,
  curl: 0.5,
  nod: 12,
  hands: [0.31, 0.74, 0.3],
  ankles: [0.13, 0.08, -0.04],
  strain: 0.3,
});

/** Swinging the arms up for a jump. */
export const swing = stance({
  hip: [0, 0.8, -0.1],
  lean: 18,
  curl: 0.3,
  nod: 28,
  shrug: 0.4,
  hands: [0.3, 1.24, 0.72],
  elbows: [0.6, -1, -0.2],
  ankles: [0.11, 0.09, -0.05],
  toes: 8,
});

export const reach = stance({
  hip: [0, 0.945, -0.02],
  lean: -3,
  nod: 40,
  shrug: 1,
  hands: [0.25, 2.06, 0.02],
  elbows: [0.5, -1, 0.3],
  ankles: [0.1, 0.165, -0.06],
  toes: 42,
});

export interface HangExtras {
  strain?: number;
  /** -1..1, legs looking for help that is not there. */
  kick?: number;
  /** Metres forward and back. */
  sway?: number;
}

/** On the bar. `u` 0 hangs from straight arms, 1 has the chin over it. */
export function hang(u: number, { strain = 0, kick = 0, sway = 0 }: HangExtras = {}): Stance {
  const arc = Math.sin(Math.PI * Math.min(1, u * 1.05));
  const y = mix(1.213, 1.815, u);
  const z = -0.03 - 0.1 * arc - 0.055 * smooth(u, 0.6, 1) + sway;
  const tuck = 0.03 + strain * 0.05;
  const foot = (side: number): [number, number, number] => {
    const k = kick * side;
    return [0.075 * side, y - 0.765 + tuck + 0.13 * Math.max(0, k), z - 0.13 - strain * 0.05 + 0.26 * Math.max(0, k) - 0.12 * Math.max(0, -k) + sway * 1.6];
  };
  return stance({
    hip: [kick * 0.02, y, z],
    lean: -3 - 13 * arc + sway * 60,
    roll: kick * 3,
    curl: 0.15 + 0.35 * u,
    nod: mix(24, 13, smooth(u, 0.4, 1)) + strain * 8 * (1 - u),
    shrug: 1 - 0.85 * smooth(u, 0.02, 0.3),
    hands: [GRIP, BAR, 0],
    elbows: [0.62, -1, 0.35],
    fist: 1,
    ankles: [foot(1), foot(-1)],
    knees: [0.12, 0.1, 1],
    toes: 52,
    strain,
  });
}

/** Arms straight on top of the bar. Nobody gets here in half a year. */
export const above = stance({
  hip: [0, BAR + 0.09, -0.135],
  lean: 5,
  curl: 0.1,
  nod: 16,
  hands: [GRIP, BAR, 0],
  elbows: [0.5, 0, -1],
  fist: 1,
  ankles: [0.06, BAR - 0.66, -0.2],
  knees: [0.1, 0.1, 1],
  toes: 62,
});

/** Flat in the air under the bar, arms straight. */
export function lever(dip: number): Stance {
  const y = LEVER_BAR - 0.52 - dip * 0.04;
  const drop = dip * 0.05;
  return stance({
    hip: [0, y, 0.255],
    lean: -90,
    curl: 0.05,
    nod: 76,
    hands: [GRIP, LEVER_BAR, 0],
    elbows: [0.5, -0.4, -1],
    fist: 1,
    ankles: [0.05, y - drop, 1.0],
    knees: [0, 1, 0],
    toes: 12,
    strain: 0.3,
  });
}

/** `up` 0 chest near the ground, 1 arms straight. On the knees, or on the toes. `air`: metres off the ground. */
export function pushUp(up: number, full: boolean, strain: number, air = 0): Stance {
  const shoulderY = mix(0.19, 0.56, up);
  const footY = full ? 0.135 : 0.075;
  const line = full ? 0.745 + 0.04 + 0.455 : 0.385 + 0.04 + 0.455;
  const angle = Math.asin((shoulderY - footY) / line);
  const along = (d: number, lift = 0): [number, number, number] => [0, footY + Math.sin(angle) * d + lift + air, -0.62 + Math.cos(angle) * d];
  const toHip = full ? 0.785 : 0.425;
  const hip = along(toHip);
  return stance({
    hip,
    lean: 90 - (angle * 180) / Math.PI,
    curl: 0.12,
    nod: mix(-38, -52, up),
    hands: [0.26, 0.045 + air, full ? 0.6 : 0.2],
    elbows: [0.75, 0.55, -0.7],
    plant: 1,
    ankles: full ? [0.075, footY + air * 0.7, -0.62] : [0.06, 0.3, -0.62 - 0.27],
    knees: full ? [0, -1, 0.3] : [0, -1, 0.2],
    toes: full ? 82 : 128,
    strain,
  });
}

/** Under a low bar, heels on the ground, chest to the bar. */
export function row(up: number, strain: number): Stance {
  const shoulderY = mix(LOW_BAR - 0.565, LOW_BAR - 0.2, up);
  const heel = 0.1;
  const angle = Math.asin((shoulderY - heel) / 1.24);
  const shoulderZ = -0.03 - 0.05 * up;
  const heelZ = shoulderZ + Math.cos(angle) * 1.24;
  return stance({
    hip: [0, shoulderY - Math.sin(angle) * 0.455, shoulderZ + Math.cos(angle) * 0.455],
    lean: (angle * 180) / Math.PI - 90,
    curl: 0.1,
    nod: mix(62, 48, up),
    shrug: 0.25,
    hands: [GRIP, LOW_BAR, 0],
    elbows: [0.7, -1, 0.2],
    fist: 1,
    ankles: [0.09, heel, heelZ],
    knees: [0, 1, 0.2],
    toes: -58,
    strain,
  });
}

/** One full stride per 2 pi. `run` 0 walks, 1 runs. */
export function stride(phase: number, run: number): Stance {
  const leg = (at: number, side: number) => {
    const forward = Math.cos(at);
    const swing = Math.max(0, -Math.sin(at));
    const back = Math.max(0, -forward);
    const reachZ = mix(0.31, 0.36, run);
    return {
      ankle: [0.075 * side, 0.08 + swing * mix(0.075, 0.3, run) + back * back * mix(0.07, 0.12, run), forward * reachZ - swing * 0.1 * run] as [number, number, number],
      toes: back * mix(34, 44, run) + swing * 30 * run - Math.max(0, forward) * 14,
    };
  };
  const arm = (at: number, side: number): [number, number, number] => {
    const forward = -Math.cos(at);
    return [mix(0.25, 0.2, run) * side, mix(0.775, 1.03, run) + forward * mix(0.02, 0.12, run) + Math.abs(forward) * 0.02, mix(0.05, 0.17, run) + forward * mix(0.19, 0.2, run)];
  };
  const left = leg(phase, 1);
  const right = leg(phase + Math.PI, -1);
  return stance({
    hip: [0, mix(0.856, 0.85, run) + mix(0.012, 0.035, run) * Math.cos(phase * 2 + mix(Math.PI, 0.9, run)), 0],
    lean: mix(3, 11, run),
    turn: -Math.cos(phase) * mix(4, 8, run),
    look: Math.cos(phase) * mix(4, 8, run),
    curl: mix(0.4, 0.2, run),
    nod: mix(2, 4, run),
    hands: [arm(phase, 1), arm(phase + Math.PI, -1)],
    elbows: [0.25, -0.35, -1],
    ankles: [left.ankle, right.ankle],
    toes: [left.toes, right.toes],
    strain: run * 0.25,
  });
}

interface Sitting {
  lean: number;
  curl: number;
  nod: number;
  look?: number;
}

/** On the edge of the bed, elbows on his knees. His feet are at the origin, as when he stands. */
const sitting = ({ lean, curl, nod, look = 0 }: Sitting): Stance =>
  stance({
    hip: [0, 0.525, -0.45],
    lean,
    curl,
    nod,
    look,
    hands: [[0.09, 0.5, 0.03], [-0.1, 0.52, 0.01]],
    elbows: [0.8, -0.35, -0.4],
    ankles: [[0.15, 0.08, -0.05], [-0.17, 0.08, 0.05]],
    knees: [0.3, 1, 0.8],
  });

export const tired = sitting({ lean: 31, curl: 1, nod: -28 });
/** A little lower, and a little further back. */
export const sinking = sitting({ lean: 23, curl: 1.25, nod: -40 });
export const toBed = sitting({ lean: 20, curl: 1.05, nod: -12, look: -82 });
export const toBar = sitting({ lean: 21, curl: 0.75, nod: 23, look: 22 });

/** Hands on his knees, weight over his feet. */
export const ready = stance({
  hip: [0, 0.53, -0.41],
  lean: 45,
  curl: 0.75,
  nod: 8,
  look: 14,
  hands: [0.17, 0.57, -0.07],
  elbows: [0.9, -0.2, -0.3],
  ankles: [[0.15, 0.08, -0.05], [-0.16, 0.08, 0.04]],
  knees: [0.3, 1, 0.8],
  strain: 0.7,
});
export const halfway = stance({
  hip: [0, 0.69, -0.23],
  lean: 40,
  curl: 0.6,
  nod: 10,
  look: 8,
  hands: [0.18, 0.6, -0.02],
  elbows: [0.9, -0.2, -0.3],
  ankles: [[0.14, 0.08, -0.04], [-0.14, 0.08, 0.02]],
  strain: 0.8,
});

/** Hands on their way up to the bar in the doorway. */
export const lifting = stance({
  hip: [0, 0.862, -0.02],
  lean: 1,
  curl: 0.3,
  nod: 26,
  shrug: 0.25,
  hands: [0.27, 1.42, 0.44],
  elbows: [0.7, -1, 0.1],
  ankles: [0.115, 0.08, -0.03],
});

/** He has it. Feet on the floor. `breath` 0 out, 1 held; `heels` lifts them. */
export const holding = (breath: number, heels: number): Stance =>
  stance({
    hip: [0, 0.862 + 0.012 * breath + 0.05 * heels, -0.01],
    lean: -1 - 3 * breath,
    curl: 0.35 - 0.25 * breath,
    nod: 24 + 6 * breath,
    shrug: 0.7 + 0.15 * breath,
    hands: [0.25, ROD, 0.14],
    elbows: [0.62, -1, 0.35],
    fist: 1,
    ankles: [0.1, 0.08 + 0.05 * heels, -0.03 - 0.02 * heels],
    toes: 24 * heels,
    strain: 0.12 + 0.5 * heels,
  });

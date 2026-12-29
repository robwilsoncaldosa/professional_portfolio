import { mix, smooth } from './math';
import { stance, type Stance } from './stance';

/** The pull-up bar, the low bar for rows, and half the distance between his hands. */
export const BAR = 2.3;
export const LOW_BAR = 0.98;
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

export const crouch = stance({
  hip: [0, 0.66, -0.17],
  lean: 38,
  curl: 0.5,
  nod: 12,
  hands: [0.33, 0.72, -0.18],
  ankles: [0.13, 0.08, -0.04],
  strain: 0.3,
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

interface HangExtras {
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

/** `up` 0 chest near the ground, 1 arms straight. On the knees, or on the toes. */
export function pushUp(up: number, full: boolean, strain: number): Stance {
  const shoulderY = mix(0.19, 0.56, up);
  const footY = full ? 0.135 : 0.075;
  const line = full ? 0.745 + 0.04 + 0.455 : 0.385 + 0.04 + 0.455;
  const angle = Math.asin((shoulderY - footY) / line);
  const along = (d: number, lift = 0): [number, number, number] => [0, footY + Math.sin(angle) * d + lift, -0.62 + Math.cos(angle) * d];
  const toHip = full ? 0.785 : 0.425;
  const hip = along(toHip);
  return stance({
    hip,
    lean: 90 - (angle * 180) / Math.PI,
    curl: 0.12,
    nod: mix(-38, -52, up),
    hands: [0.26, 0.045, full ? 0.6 : 0.2],
    elbows: [0.75, 0.55, -0.7],
    plant: 1,
    ankles: full ? [0.075, footY, -0.62] : [0.06, 0.3, -0.62 - 0.27],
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

/** Rest day: on the step, forearms on his knees. */
export const sit = stance({
  hip: [0, 0.525, -0.1],
  lean: 24,
  curl: 0.85,
  nod: 6,
  look: 16,
  hands: [[0.09, 0.5, 0.38], [-0.1, 0.52, 0.36]],
  elbows: [0.8, -0.35, -0.4],
  ankles: [[0.15, 0.08, 0.3], [-0.17, 0.08, 0.4]],
  knees: [0.3, 1, 0.8],
});

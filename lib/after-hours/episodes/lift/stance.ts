import { Vector3 } from 'three';
import { smooth } from './math';

type V3 = readonly [x: number, y: number, z: number];
type Pair<T> = T | readonly [left: T, right: T];

/**
 * How he stands, hangs or lies: where the hips are, where hands and feet go.
 * Metres and degrees, y up, facing +z, his left side at +x. A single value
 * for a pair of limbs is mirrored.
 */
export interface StanceShape {
  hip: V3;
  lean?: number;
  roll?: number;
  turn?: number;
  /** Rounded upper back, 0..1. */
  curl?: number;
  /** Head pitch against the horizon, up is positive. */
  nod?: number;
  look?: number;
  /** Shoulders lifted towards the ears, 0..1. */
  shrug?: number;
  /** Middle of the grip, or the root of the fingers of an open hand. */
  hands: Pair<V3>;
  elbows?: Pair<V3>;
  /** 1 closes the hands around something. */
  fist?: number;
  /** 1 puts the palms flat on the ground. */
  plant?: number;
  ankles: Pair<V3>;
  /** Toes pointing down, degrees. */
  toes?: Pair<number>;
  knees?: Pair<V3>;
  /** 0 calm, 1 everything he has. */
  strain?: number;
}

/** The same as a flat list, so any two stances can be mixed. */
export type Stance = readonly number[];

const HIP = 0, LEAN = 3, ROLL = 4, TURN = 5, CURL = 6, NOD = 7, LOOK = 8, SHRUG = 9, FIST = 10, PLANT = 11, STRAIN = 12, HANDS = 13, ELBOWS = 19, ANKLES = 25, KNEES = 31, TOES = 37;
/** Numbers in a stance. */
export const SIZE = 39;

const isPair = <T>(value: Pair<T>): value is readonly [T, T] => Array.isArray(value) && (value.length === 2);
const points = (value: Pair<V3>): number[] => (isPair<V3>(value) ? [...value[0], ...value[1]] : [...value, -value[0], value[1], value[2]]);

export function stance(shape: StanceShape): Stance {
  const { hip, lean = 0, roll = 0, turn = 0, curl = 0.3, nod = 0, look = 0, shrug = 0, fist = 0, plant = 0, strain = 0, hands, elbows = [0.4, -0.5, -1], ankles, knees = [0.18, 0, 1], toes = 0 } = shape;
  return [...hip, lean, roll, turn, curl, nod, look, shrug, fist, plant, strain, ...points(hands), ...points(elbows), ...points(ankles), ...points(knees), ...(isPair<number>(toes) ? toes : [toes, toes])];
}

export const between = (a: Stance, b: Stance, t: number): Stance => (t <= 0 ? a : t >= 1 ? b : a.map((value, i) => value + (b[i] - value) * t));

/** The same stance with its hands closed that far. */
export const gripping = (s: Stance, fist: number): Stance => s.map((value, i) => (i === FIST ? fist : value));

/** The same stance, that many metres higher. */
export const raised = (s: Stance, y: number): Stance => s.map((value, i) => ([HIP + 1, HANDS + 1, HANDS + 4, ANKLES + 1, ANKLES + 4].includes(i) ? value + y : value));

/** Moves the body that many metres back; the hands stay where they are. */
export function setBack(s: number[], z: number) {
  s[HIP + 2] -= z;
  s[ANKLES + 2] -= z;
  s[ANKLES + 5] -= z;
}

/** Everything the shader needs to know about the body. */
export interface Pose {
  hip: Vector3;
  torsoUp: Vector3;
  torsoFront: Vector3;
  torsoSide: Vector3;
  shoulder: [Vector3, Vector3];
  upper: [Vector3, Vector3];
  upperFront: [Vector3, Vector3];
  elbow: [Vector3, Vector3];
  fore: [Vector3, Vector3];
  foreFront: [Vector3, Vector3];
  hand: [Vector3, Vector3];
  handDir: [Vector3, Vector3];
  handBack: [Vector3, Vector3];
  hipJoint: [Vector3, Vector3];
  thigh: [Vector3, Vector3];
  thighFront: [Vector3, Vector3];
  knee: [Vector3, Vector3];
  shank: [Vector3, Vector3];
  shankFront: [Vector3, Vector3];
  ankle: [Vector3, Vector3];
  toe: [Vector3, Vector3];
  sole: [Vector3, Vector3];
  head: Vector3;
  headUp: Vector3;
  headFront: Vector3;
  fist: number;
  strain: number;
  curl: number;
  /** A box around all of him: its middle, and half its size. */
  boundAt: Vector3;
  boundHalf: Vector3;
}

const pair = (): [Vector3, Vector3] => [new Vector3(), new Vector3()];

export const createPose = (): Pose => ({
  hip: new Vector3(), torsoUp: new Vector3(), torsoFront: new Vector3(), torsoSide: new Vector3(),
  shoulder: pair(), upper: pair(), upperFront: pair(), elbow: pair(), fore: pair(), foreFront: pair(),
  hand: pair(), handDir: pair(), handBack: pair(),
  hipJoint: pair(), thigh: pair(), thighFront: pair(), knee: pair(), shank: pair(), shankFront: pair(),
  ankle: pair(), toe: pair(), sole: pair(),
  head: new Vector3(), headUp: new Vector3(), headFront: new Vector3(),
  fist: 0, strain: 0, curl: 0,
  boundAt: new Vector3(), boundHalf: new Vector3(),
});

// A man of 1.63 m.
export const SHOULDER = 0.455;
export const UPPER_ARM = 0.275;
/** To the wrist, and from there to the middle of the palm. */
export const FOREARM = 0.235;
export const PALM = 0.07;
export const THIGH = 0.385;
export const SHANK = 0.37;
/** Forward drift of the rounded spine; the shader bends the torso by the same curve. */
export const SPINE = 0.6;
const curve = (y: number, curl: number) => SPINE * curl * Math.max(0, y - 0.15) ** 2;

const UP = new Vector3(0, 1, 0);
const BAR = new Vector3(1, 0, 0);
const chain = new Vector3();
const pole = new Vector3();
const goal = new Vector3();
const heading = new Vector3();
const across = new Vector3();
const shut = new Vector3();
const shutBack = new Vector3();
const from = (s: Stance, at: number, out: Vector3) => out.set(s[at], s[at + 1], s[at + 2]);
const rad = (degrees: number) => (degrees * Math.PI) / 180;

const SLACK = 0.03;
/** Two bones from `root` towards `goal`, bending towards `pole`. */
function bend(root: Vector3, a: number, b: number, first: Vector3, firstFront: Vector3, joint: Vector3, second: Vector3, secondFront: Vector3) {
  chain.subVectors(goal, root);
  // A joint would snap in the moment its limb goes straight. So the last bit is never quite reached: a few millimetres.
  const slack = (a + b) * SLACK;
  const wanted = Math.max(chain.length(), Math.abs(a - b) + 0.01);
  const beyond = wanted - (a + b - slack);
  const reach = beyond > 0 ? a + b - slack * Math.exp(-beyond / slack) : wanted;
  chain.normalize();
  pole.addScaledVector(chain, -pole.dot(chain)).normalize();
  const along = (reach * reach + a * a - b * b) / (2 * reach);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  joint.copy(root).addScaledVector(chain, along).addScaledVector(pole, out);
  first.subVectors(joint, root).normalize();
  goal.copy(root).addScaledVector(chain, reach);
  second.subVectors(goal, joint).normalize();
  firstFront.copy(pole).addScaledVector(first, -pole.dot(first)).normalize();
  secondFront.copy(pole).addScaledVector(second, -pole.dot(second)).normalize();
}

/** No part of him is thicker than this around his joints, shoes and belly included. */
const GIRTH = 0.24;
const least = new Vector3();
const most = new Vector3();
const enclose = (joint: Vector3) => {
  least.min(joint);
  most.max(joint);
};

/** @param fitness 0 today, 1 fit, above that only in dreams: broader, with the shoulders further back */
export function solve(pose: Pose, s: Stance, fitness: number) {
  const { hip, torsoUp: up, torsoFront: front, torsoSide: side, head, headUp, headFront } = pose;
  const turn = rad(s[TURN]);
  const lean = rad(s[LEAN]);
  const roll = rad(s[ROLL]);
  heading.set(Math.sin(turn), 0, Math.cos(turn));
  across.set(Math.cos(turn), 0, -Math.sin(turn));
  up.set(0, Math.cos(lean), 0).addScaledVector(heading, Math.sin(lean));
  front.set(0, -Math.sin(lean), 0).addScaledVector(heading, Math.cos(lean));
  side.copy(across).multiplyScalar(Math.cos(roll)).addScaledVector(up, -Math.sin(roll));
  up.multiplyScalar(Math.cos(roll)).addScaledVector(across, Math.sin(roll));
  from(s, HIP, hip);

  const curl = s[CURL];
  pose.curl = curl;
  const shrug = s[SHRUG];
  pose.fist = s[FIST];
  pose.strain = s[STRAIN];
  const plant = s[PLANT];
  // The wrist only turns with the bar while he really has hold of it.
  const grip = smooth(pose.fist, 0.7, 1);
  const forward = curve(SHOULDER, curl) + 0.024 * (1 - fitness) * (1 - shrug) - 0.012;

  for (let i = 0; i < 2; i++) {
    const outward = i === 0 ? 1 : -1;
    const shoulder = pose.shoulder[i];
    shoulder.copy(hip).addScaledVector(up, SHOULDER + shrug * 0.065).addScaledVector(side, outward * (0.166 - 0.02 * shrug + 0.022 * Math.max(0, fitness - 1))).addScaledVector(front, forward);
    from(s, HANDS + 3 * i, goal);
    from(s, ELBOWS + 3 * i, pole);
    bend(shoulder, UPPER_ARM, FOREARM + PALM * (1 - plant), pose.upper[i], pose.upperFront[i], pose.elbow[i], pose.fore[i], pose.foreFront[i]);
    pose.hand[i].copy(goal).addScaledVector(heading, plant * PALM);

    const fore = pose.fore[i];
    const dir = pose.handDir[i];
    const back = pose.handBack[i];
    dir.copy(fore).multiplyScalar(1 - plant).addScaledVector(heading, plant).normalize();
    // Lifting an arm turns its back from the side to behind him, just as fast as the arm itself goes up.
    const high = fore.y > 0 ? 1 / (1 + Math.sqrt(Math.max(0, 1 - fore.y * fore.y))) : 0.5 + 0.5 * fore.y;
    back.copy(side).multiplyScalar(outward * (1 - plant) * (1 - high)).addScaledVector(front, -high * (1 - plant)).addScaledVector(UP, plant);
    if (grip > 0) {
      // Around a bar the wrist turns with it.
      shut.copy(fore).addScaledVector(BAR, -fore.x).normalize();
      dir.lerp(shut, grip).normalize();
      back.lerp(shutBack.crossVectors(shut, BAR), grip);
    }
    back.addScaledVector(dir, -back.dot(dir)).normalize();

    const joint = pose.hipJoint[i];
    joint.copy(hip).addScaledVector(up, -0.04).addScaledVector(side, outward * 0.088);
    from(s, ANKLES + 3 * i, goal);
    from(s, KNEES + 3 * i, pole);
    bend(joint, THIGH, SHANK, pose.thigh[i], pose.thighFront[i], pose.knee[i], pose.shank[i], pose.shankFront[i]);
    pose.ankle[i].copy(goal);
    const toes = rad(s[TOES + i]);
    const open = turn + outward * 0.17 * Math.cos(toes);
    pose.toe[i].set(Math.sin(open) * Math.cos(toes), -Math.sin(toes), Math.cos(open) * Math.cos(toes));
    pose.sole[i].set(Math.sin(open) * Math.sin(toes), Math.cos(toes), Math.cos(open) * Math.sin(toes));
  }

  const nod = rad(s[NOD]);
  const look = turn + rad(s[LOOK]);
  headFront.set(Math.sin(look) * Math.cos(nod), Math.sin(nod), Math.cos(look) * Math.cos(nod));
  headUp.set(-Math.sin(look) * Math.sin(nod), Math.cos(nod), -Math.cos(look) * Math.sin(nod));
  head
    .copy(hip)
    .addScaledVector(up, 0.555)
    .addScaledVector(front, curve(0.52, curl) + 0.012)
    .addScaledVector(headUp, 0.1)
    .addScaledVector(headFront, 0.018 + 0.012 * (1 - fitness));

  least.copy(head).min(hip);
  most.copy(head).max(hip);
  for (let i = 0; i < 2; i++) {
    enclose(pose.shoulder[i]);
    enclose(pose.elbow[i]);
    enclose(pose.hand[i]);
    enclose(pose.knee[i]);
    enclose(pose.ankle[i]);
  }
  pose.boundAt.addVectors(least, most).multiplyScalar(0.5);
  pose.boundHalf.subVectors(most, least).multiplyScalar(0.5).addScalar(GIRTH);
}

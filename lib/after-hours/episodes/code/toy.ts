import { Color, Euler, Object3D, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Ground } from './keys';

/**
 * What the three ideas are made of: loose caps, the same block as the keys of
 * the city, and a few parts that have to be smooth. y = 0 is the street.
 */

/** Where a block's face lies in the picture of a page, in pages: middle, and how far down its own page one goes. */
export interface Art {
  u: number;
  v: number;
  down: number;
}

export interface Piece {
  joint: Object3D;
  /** Middle of the block, before the joint moves it. */
  at: Vector3;
  size: Vector3;
  turn: Quaternion;
  colour: Color;
  gloss: number;
  radius: number;
  /** How much light shines through, for cloth. */
  thin: number;
  /** 0 it leaves first, 1 last. By default the lowest one goes first. */
  order?: number;
  art?: Art;
  /** A key of a screen: the middle of its face there, and whether it shows the next scene. */
  tile?: { u: number; v: number; on: boolean };
}

/** A part with curves. It rises out of the keys like the blocks do. */
export interface Solid {
  joint: Object3D;
  geometry: BufferGeometry;
  /** Paper has print on it. */
  paper: boolean;
  order: number;
}

export interface Toy {
  name: string;
  root: Object3D;
  pieces: Piece[];
  solids?: Solid[];
  /** How large it is on a phone. */
  tall?: number;
  /** The height of the table of keys it stands on, if it needs one. */
  level?: number;
  /** Where the lamp is and what it points at, if it has one. */
  lamp?: Object3D;
  /** How far a page is finished, from its top, or a drawing from its first line. */
  done?: number;
  /** How far the next scene has come on, on the screen it has. */
  over?: number;
  /** Where that screen is and how large, once the next scene is on. */
  door?(tall: boolean): { y: number; z: number; wide: number; high: number };
  /** What the keys around it do. `x` and `z` count from the middle of the toy, `t` in seconds. */
  ground(x: number, z: number, t: number, out: Ground): void;
  /** `wave` sends a ripple through the city from where the toy stands; `tall` is a phone, where things stand closer together. */
  pose(time: number, wave: (force: number) => void, tall: boolean): void;
}

export const linear = (hex: string) => new Color(hex); // three keeps colours linear
/** A gloss below zero: it shines by itself. */
export const LAMPS = -1;
/** The two sides of a toy. */
export const both = [1, -1];

interface Extra {
  turn?: readonly [number, number, number];
  gloss?: number;
  radius?: number;
  thin?: number;
  order?: number;
  art?: Art;
}

/** Collects the blocks of one toy. */
export function workshop() {
  const pieces: Piece[] = [];
  const add = (joint: Object3D, colour: Color, at: readonly [number, number, number], size: readonly [number, number, number], { turn = [0, 0, 0], gloss = 0.5, radius = 0.045, thin = 0, order, art }: Extra = {}) => {
    pieces.push({ joint, at: new Vector3(...at), size: new Vector3(...size), turn: new Quaternion().setFromEuler(new Euler(...turn, 'ZYX')), colour, gloss, radius, thin, order, art });
  };
  return { pieces, add };
}

export const joint = (parent: Object3D, x = 0, y = 0, z = 0) => {
  const made = new Object3D();
  made.position.set(x, y, z);
  parent.add(made);
  return made;
};

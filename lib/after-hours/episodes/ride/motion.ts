import { Matrix4, PerspectiveCamera, Quaternion, Vector3, type Object3D } from 'three';
import { MEET } from '../../meet';
import type { Frame } from '../../types';
import { COVE, HALF, HOUSES_END, LAST, PARKED, POINT, PORT_END, ROAD, UNDER } from './route';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Damped spring; `rate` is its natural frequency in rad/s. */
export class Spring {
  value: number;
  speed = 0;
  constructor(value = 0) {
    this.value = value;
  }
  step(goal: number, rate: number, damping: number, dt: number) {
    const accel = rate * rate * (goal - this.value) - 2 * damping * rate * this.speed;
    this.speed += accel * dt;
    this.value += this.speed * dt;
    return accel;
  }
  settle(goal: number) {
    this.value = goal;
    this.speed = 0;
  }
}

/** A table of points read smoothly: through every point, never past one, and without a corner anywhere. */
class Track {
  private readonly p: Float64Array;
  private readonly v: Float64Array;
  private readonly m: Float64Array;

  constructor(points: readonly (readonly [p: number, value: number])[]) {
    const n = points.length;
    this.p = Float64Array.from(points, (q) => q[0]);
    this.v = Float64Array.from(points, (q) => q[1]);
    this.m = new Float64Array(n);
    for (let i = 1; i < n - 1; i++) {
      const a = (this.v[i] - this.v[i - 1]) / (this.p[i] - this.p[i - 1]);
      const b = (this.v[i + 1] - this.v[i]) / (this.p[i + 1] - this.p[i]);
      this.m[i] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    }
  }

  at(p: number) {
    const last = this.p.length - 1;
    let i = 0;
    while (i < last - 1 && this.p[i + 1] <= p) i += 1;
    const w = this.p[i + 1] - this.p[i];
    const k = clamp((p - this.p[i]) / w);
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * this.v[i] + (k3 - 2 * k2 + k) * this.m[i] * w + (3 * k2 - 2 * k3) * this.v[i + 1] + (k3 - k2) * this.m[i + 1] * w;
  }
}

/** Scroll position where the brake comes off. */
export const SET_OFF = 0.125;

/** How far along the road the scroll has brought him, in metres. */
const WAY = new Track([
  [SET_OFF, PARKED], [0.20, PARKED + 26], [0.28, PORT_END + 14], [0.39, POINT - 46], [0.46, POINT - 26], [0.58, POINT + 7],
  [0.62, POINT + 33], [0.66, POINT + 70], [0.70, COVE + 15], [0.74, COVE + 70], [0.78, COVE + 131], [0.82, UNDER - 51], [0.85, UNDER - 11],
  [0.88, UNDER + 21], [0.92, UNDER + 50], [0.96, UNDER + 73], [1, LAST + 26], [1.14, LAST + 92],
]);
export const wayAt = (p: number) => WAY.at(p);

export interface Shot {
  p: number;
  /** Orbit around the bike in degrees: 0 behind, 90 the rider's right, -90 his left, -180 in front. */
  az: number;
  dist: number;
  h: number;
  aimY: number;
  fov: number;
  /** Where the subject lands in the frame, -1..1. */
  sx: number;
  sy: number;
}

const WIDE: Shot[] = [
  { p: 0.00, az: -188, dist: 2.75, h: 1.16, aimY: 1.02, fov: 37, sx: 0.24, sy: -0.10 },
  { p: 0.10, az: -184, dist: 2.75, h: 1.12, aimY: 1.00, fov: 37, sx: 0.24, sy: -0.10 },
  { p: 0.16, az: -136, dist: 3.5, h: 0.95, aimY: 0.85, fov: 38, sx: 0.30, sy: -0.20 },
  { p: 0.22, az: -90, dist: 4.1, h: 1.05, aimY: 0.80, fov: 40, sx: 0.28, sy: -0.30 },
  { p: 0.29, az: -40, dist: 4.3, h: 1.45, aimY: 0.80, fov: 42, sx: 0.22, sy: -0.34 },
  { p: 0.36, az: -12, dist: 5.4, h: 2.10, aimY: 0.80, fov: 43, sx: 0.02, sy: -0.44 },
  { p: 0.48, az: -10, dist: 5.4, h: 2.20, aimY: 0.80, fov: 43, sx: -0.10, sy: -0.44 },
  { p: 0.60, az: -16, dist: 5.2, h: 1.90, aimY: 0.80, fov: 43, sx: -0.20, sy: -0.44 },
  { p: 0.70, az: -14, dist: 4.8, h: 1.40, aimY: 0.80, fov: 44, sx: -0.24, sy: -0.44 },
  { p: 0.79, az: -8, dist: 4.3, h: 0.85, aimY: 0.80, fov: 46, sx: -0.10, sy: -0.44 },
  { p: 0.845, az: 10, dist: 4.4, h: 0.62, aimY: 0.80, fov: 50, sx: 0.06, sy: -0.52 },
  { p: 0.89, az: 9, dist: 3.4, h: 1.55, aimY: 0.95, fov: 48, sx: 0.04, sy: -0.34 },
  { p: 1.00, az: 8, dist: 2.6, h: 1.90, aimY: 1.05, fov: 50, sx: 0, sy: -0.2 },
];

const TALL: Shot[] = WIDE.map((shot) => ({
  ...shot,
  dist: shot.dist * (shot.p < 0.2 ? 1.36 : 1.30),
  fov: shot.fov + 9,
  sx: shot.sx * 0.16,
  sy: shot.p < 0.2 ? shot.sy - 0.24 : Math.min(shot.sy, -0.42),
}));

type ShotKey = Exclude<keyof Shot, 'p'>;
const tracks = (shots: readonly Shot[]): Record<ShotKey, Track> => {
  const track = (key: ShotKey) => new Track(shots.map((shot) => [shot.p, shot[key]] as const));
  return { az: track('az'), dist: track('dist'), h: track('h'), aimY: track('aimY'), fov: track('fov'), sx: track('sx'), sy: track('sy') };
};
const CHASE = { wide: tracks(WIDE), tall: tracks(TALL) };

/**
 * The picture of the whole ride: a fixed place high over the water at the
 * point, from where the two ramps draw their S out to the pylons while he
 * passes below. `turn` counts from north, `horizon` is where it lies in the frame.
 */
const OVER = {
  wide: { back: 45, right: 15, h: 21.5, turn: 101.5, tilt: -8, fov: 43, horizon: 0.03 },
  tall: { back: 58, right: 15, h: 25, turn: 104, tilt: -9, fov: 62, horizon: 0.02 },
};
export const overBay = (p: number) => ease(0.385, 0.475, p) * (1 - ease(0.535, 0.72, p));

/** Rider's-eye points on the machine: right, up, forward. */
const SHOULDER = { eye: new Vector3(0.41, 1.74, 0.66), aim: new Vector3(0.10, 1.16, -1.5), fov: 56 };
/** Just in front of his face, so neither helmet nor collar is in the way. */
const COCKPIT = { eye: new Vector3(0, 1.53, 0.02), aim: new Vector3(0, 1.12, -0.52), fov: 62 };
/** In front of the lamp, on its axis. */
const LAMP = new Vector3(0, 0.70, -0.76);
/** How far the camera goes round the lamp while the engine catches, in radians. */
const SWING = 0.55;
const FRONT = { eye: new Vector3(0, 0.70, -1.98), aim: LAMP, fov: 34 };

/** The crossbar's centre in the handlebar's own space, and its radius. */
export const BAR = new Vector3(0, 1.135, -0.235);
export const BAR_RADIUS = 0.011;

export interface CameraInput {
  p: number;
  s: number;
  lateral: number;
  rush: number;
  sway: number;
  still: boolean;
  bike: { root: Object3D; front: Object3D };
}

interface Pose {
  eye: Vector3;
  turn: Quaternion;
  fov: number;
  sx: number;
  sy: number;
}
const pose = (): Pose => ({ eye: new Vector3(), turn: new Quaternion(), fov: 40, sx: 0, sy: 0 });
const now = pose();
const next = pose();
const aim = new Vector3();
const up = new Vector3();
const look = new Matrix4();
const shift = new Matrix4();
const flat = new Matrix4();
const one = new Vector3(1, 1, 1);
const level = new Quaternion();
const UP = new Vector3(0, 1, 0);
const lens = new Vector3();

function face(target: Pose, upward: Vector3) {
  target.turn.setFromRotationMatrix(look.lookAt(target.eye, aim, upward));
}

/** Goes from the pose so far toward another one; both ends keep a straight horizon. */
function toward(target: Pose, k: number) {
  now.eye.lerp(target.eye, k);
  now.turn.slerp(target.turn, k);
  now.fov = mix(now.fov, target.fov, k);
  now.sx = mix(now.sx, target.sx, k);
  now.sy = mix(now.sy, target.sy, k);
}

/** From behind his right shoulder, past the helmet, down to the bars. `u` is how far along that way. */
function overShoulder(u: number, k: number, lean: number, frame: Frame, rush: number) {
  // Beside the helmet first; only in front of it does the way turn in to the middle.
  next.eye.set(mix(SHOULDER.eye.x, COCKPIT.eye.x, ease(0.74, 1, u)), mix(SHOULDER.eye.y, COCKPIT.eye.y, u), mix(SHOULDER.eye.z, COCKPIT.eye.z, u)).applyMatrix4(flat);
  aim.lerpVectors(SHOULDER.aim, COCKPIT.aim, ease(0.45, 1, u));
  // Beside him the camera looks straight ahead, so the helmet slides out of the frame before it is passed.
  // A narrow frame loses the helmet early enough to keep looking at the bars.
  const beside = frame.aspect < 1 ? 0.02 : SHOULDER.eye.x + 0.03;
  aim.x = mix(mix(SHOULDER.aim.x, beside, ease(0, 0.6, u)), COCKPIT.aim.x, ease(0.74, 1, u));
  aim.applyMatrix4(flat);
  aim.x += frame.pointer.x * 0.02;
  up.set(-Math.sin(lean), Math.cos(lean), 0).transformDirection(flat);
  face(next, up);
  next.fov = mix(SHOULDER.fov, COCKPIT.fov, u) + (frame.aspect < 1 ? 14 : 0) + rush * 6;
  next.sx = next.sy = 0;
  toward(next, k);
}

/** 0..1, how far over his shoulder the camera has come. */
export const climb = (p: number) => clamp((p - 0.85) / 0.142);
const past = (c: number) => ease(0.30, 1, c);
/** The helmet has left the frame, and the camera is about to be where it is. */
export const pastHelmet = (p: number) => past(climb(p)) > 0.74;

export function placeCamera(camera: PerspectiveCamera, frame: Frame, input: CameraInput) {
  const { root, front } = input.bike;
  const { p } = input;
  const portrait = frame.aspect < 1;
  const shot = portrait ? CHASE.tall : CHASE.wide;
  const c = climb(p);
  const free = (1 - c) * frame.enter;

  // The orbit is laid out along the street, so the camera bends round the corners with it.
  const az = (shot.az.at(p) * Math.PI) / 180 + frame.pointer.x * 0.09 * free;
  const wanted = shot.dist.at(p) * (1 + input.rush * 0.07);
  const follow = input.lateral * 0.75;
  const side = Math.sin(az) * wanted;
  const s = input.s - Math.cos(az) * wanted;
  // Room narrows from the open port to the street, and opens again behind the last houses.
  const room = mix(30, 2.3, ease(PORT_END - 24, PORT_END - 2, s) * (1 - ease(HOUSES_END + 50, HOUSES_END + 90, s)));
  const lat = Math.max(-room, follow + side);
  // Where a wall leaves less room the lens widens to keep the same framing.
  const dist = Math.hypot(Math.cos(az) * wanted, lat - follow);
  let height = Math.max(0.3, shot.h.at(p) + frame.pointer.y * 0.22 * free);
  // Never through the sea wall: over it.
  height = Math.max(height, 1.0 * ease(HALF - 0.9, HALF - 0.3, lat) * (1 - ease(HALF + 0.7, HALF + 1.3, lat)) * ease(PORT_END - 6, PORT_END, s));

  // Up over the bay, and down again on the far side of the point. The way there bends with the shore.
  const high = overBay(p);
  const over = portrait ? OVER.tall : OVER.wide;
  const drift = ease(0.36, 0.72, p) - 0.5;
  ROAD.at(s, lat, height, now.eye);
  if (!input.still) {
    const t = frame.time;
    const buzz = input.sway * (1 + input.rush * 1.6);
    now.eye.y += (Math.sin(t * 1.7) * 0.012 + Math.sin(t * 9.1) * 0.0022) * buzz;
    now.eye.x += (Math.sin(t * 1.1 + 2) * 0.020 + Math.sin(t * 7.3) * 0.0018) * buzz;
  }
  aim.copy(root.position);
  aim.y = shot.aimY.at(p);
  face(now, UP);
  now.fov = (Math.atan((Math.tan(((shot.fov.at(p) + input.rush * 12) * Math.PI) / 360) * wanted) / dist) * 360) / Math.PI;
  now.sx = shot.sx.at(p);
  now.sy = shot.sy.at(p);

  if (high > 0) {
    const turn = (over.turn * Math.PI) / 180 + frame.pointer.x * 0.05 + drift * 0.05;
    // The flight has its own way through the air; where he was being followed from only decides how it starts and ends.
    ROAD.at(
      mix(s, POINT + 6 - over.back + drift * 22 + 34 * ease(0.47, 0.74, p), high),
      mix(lat, over.right, high) + Math.sin(high * Math.PI) * 1.5,
      mix(height, over.h + drift * 2.2 + frame.pointer.y * 1.2, high),
      now.eye
    );
    next.eye.copy(now.eye);
    aim.set(Math.sin(turn), Math.tan((over.tilt * Math.PI) / 180), -Math.cos(turn)).add(next.eye);
    face(next, UP);
    next.fov = over.fov;
    next.sx = 0;
    next.sy = over.horizon;
    toward(next, high);
  }

  // Over the shoulder and down to the bars. The view leans with him, but only a little.
  if (c > 0) {
    level.setFromAxisAngle(UP, root.rotation.y);
    flat.compose(root.position, level, one);
    const lean = root.rotation.z * 0.45;
    overShoulder(past(c), ease(0, 0.58, c), lean, frame, input.rush);
  }

  // The last look: straight at the crossbar, until it is the only thing left.
  if (frame.leave > 0) {
    const l = frame.leave;
    const k = ease(0.06, 0.92, l);
    next.eye.set(0, 1.51, 0.01);
    const distance = next.eye.distanceTo(BAR);
    next.eye.applyMatrix4(front.matrixWorld);
    aim.copy(BAR).applyMatrix4(front.matrixWorld);
    up.set(0, 1, 0).transformDirection(front.matrixWorld);
    face(next, up);
    next.fov = (Math.atan(BAR_RADIUS / (MEET.bar.half * mix(1.12, 1, l) * distance)) * 360) / Math.PI;
    next.sx = next.sy = 0;
    toward(next, k);
  }

  // The first one: into the lamp.
  if (frame.enter < 1) {
    const e = frame.enter;
    next.eye.copy(FRONT.eye);
    next.eye.z += 0.10 * ease(0, 0.4, e);
    next.eye.applyMatrix4(root.matrixWorld);
    aim.copy(FRONT.aim).applyMatrix4(root.matrixWorld);
    face(next, UP);
    next.fov = FRONT.fov;
    next.sx = next.sy = 0;
    const k = 1 - ease(0.34, 1, e);
    const height = now.eye.y;
    toward(next, k);
    // Out to the side first, then back: the beam has to go past the lens.
    now.eye.y = mix(height, next.eye.y, k ** 1.5);
    const swing = SWING * ease(0.26, 0.54, e) * (1 - ease(0.54, 1, e));
    now.eye.sub(aim).applyAxisAngle(UP, swing).add(aim);
    now.turn.premultiply(level.setFromAxisAngle(UP, swing));
  }

  camera.position.copy(now.eye);
  camera.quaternion.copy(now.turn);
  camera.rotateZ(-frame.pointer.x * 0.012 * free);
  camera.fov = now.fov;
  camera.near = 0.05;
  camera.far = 12000;
  camera.aspect = frame.aspect;
  camera.updateProjectionMatrix();
  // Shift the lens rather than the aim, so the subject sits off centre without keystoning.
  shift.makeTranslation(now.sx, now.sy, 0);
  camera.projectionMatrix.premultiply(shift);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld(true);
}

/** Where the lamp stands in the frame (half screen heights), and how squarely it looks at us. */
const seen = { x: 0, y: 0, straight: 0 };
export function lampInView(camera: PerspectiveCamera, root: Object3D) {
  lens.copy(LAMP).applyMatrix4(root.matrixWorld);
  up.set(0, 0, -1).transformDirection(root.matrixWorld);
  aim.copy(camera.position).sub(lens);
  const far = aim.length();
  seen.straight = Math.max(0, aim.dot(up) / far);
  lens.project(camera);
  seen.x = lens.x * camera.aspect;
  seen.y = lens.y;
  return seen;
}

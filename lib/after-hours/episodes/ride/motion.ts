import { Matrix4, PerspectiveCamera, Quaternion, Vector3, type Object3D } from 'three';
import { MEET } from '../../meet';
import type { Frame } from '../../types';
import { BAY, COAST, CROSSING, EXIT, FINISH, MARKET, PARKED, TERRACES, LANDFILL } from './route';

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
export const SET_OFF = 0.105;

/** How far along the road the scroll has brought him, in metres. */
const WAY = new Track([
  [SET_OFF, PARKED], [0.15, PARKED + 22], [0.235, EXIT - 9], [0.262, EXIT + 12],
  [0.33, BAY - 6], [0.40, BAY + 34], [0.47, CROSSING - 50], [0.515, CROSSING + 26],
  [0.565, MARKET - 55], [0.615, MARKET], [0.66, MARKET + 62],
  [0.74, LANDFILL], [0.80, TERRACES - 190], [0.86, TERRACES - 82],
  [0.91, TERRACES + 15], [1, FINISH], [1.06, FINISH + 60],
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
  { p: 0.14, az: -142, dist: 3.4, h: 0.92, aimY: 0.95, fov: 42, sx: 0.26, sy: -0.20 },
  { p: 0.165, az: -84, dist: 4.6, h: 1.05, aimY: 1.05, fov: 46, sx: 0.22, sy: -0.30 },
  { p: 0.195, az: -14, dist: 4.5, h: 1.15, aimY: 1.15, fov: 48, sx: 0.10, sy: -0.34 },
  { p: 0.25, az: -9, dist: 4.4, h: 1.35, aimY: 1.10, fov: 52, sx: 0.06, sy: -0.38 },
  { p: 0.29, az: -46, dist: 5.8, h: 2.7, aimY: 1.1, fov: 55, sx: -0.06, sy: -0.44 },
  { p: 0.40, az: -78, dist: 6.2, h: 3.2, aimY: 1.1, fov: 55, sx: -0.10, sy: -0.44 },
  { p: 0.47, az: -14, dist: 4.8, h: 1.3, aimY: 0.8, fov: 50, sx: -0.12, sy: -0.37 },
  { p: 0.525, az: -34, dist: 5.6, h: 2.2, aimY: 0.9, fov: 48, sx: -0.18, sy: -0.37 },
  { p: 0.58, az: -72, dist: 6.3, h: 3.55, aimY: 0.85, fov: 52, sx: -0.14, sy: -0.46 },
  { p: 0.63, az: -96, dist: 6.5, h: 3.6, aimY: 0.85, fov: 52, sx: 0.06, sy: -0.46 },
  { p: 0.72, az: -12, dist: 5.4, h: 1.65, aimY: 0.8, fov: 47, sx: -0.14, sy: -0.37 },
  { p: 0.78, az: 6, dist: 4.6, h: 1.4, aimY: 0.9, fov: 49, sx: 0, sy: -0.4 },
  { p: 0.85, az: -40, dist: 5.8, h: 1.8, aimY: 0.92, fov: 60, sx: -0.26, sy: -0.43 },
  { p: 0.90, az: -75, dist: 6.6, h: 1.75, aimY: 0.92, fov: 63, sx: -0.12, sy: -0.44 },
  { p: 0.95, az: -8, dist: 3.9, h: 1.63, aimY: 1, fov: 50, sx: 0, sy: -0.38 },
  { p: 1.00, az: 8, dist: 2.6, h: 1.90, aimY: 1.05, fov: 50, sx: 0, sy: -0.2 },
];

const TALL: Shot[] = WIDE.map((shot) => ({
  ...shot,
  // A narrow frame looks straight down the tunnel, or its mouth would stand outside the picture.
  az: shot.p > 0.18 && shot.p < 0.26 ? 3 : shot.az,
  dist: shot.dist * (shot.p < 0.2 ? 1.36 : 1.30),
  fov: shot.fov + 9,
  sx: shot.sx * 0.16,
  sy: shot.p < 0.2 ? shot.sy - 0.24 : Math.min(shot.sy, -0.34),
}));

type ShotKey = Exclude<keyof Shot, 'p'>;
const tracks = (shots: readonly Shot[]): Record<ShotKey, Track> => {
  const track = (key: ShotKey) => new Track(shots.map((shot) => [shot.p, shot[key]] as const));
  return { az: track('az'), dist: track('dist'), h: track('h'), aimY: track('aimY'), fov: track('fov'), sx: track('sx'), sy: track('sy') };
};
const CHASE = { wide: tracks(WIDE), tall: tracks(TALL) };

/** 0..1, the camera standing back so that the bay fills the frame, with him riding along the bottom of it. */
const overBay = (p: number) => ease(0.268, 0.318, p) * (1 - ease(0.395, 0.455, p));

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
export const climb = (p: number) => clamp((p - 0.912) / 0.082);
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
  const market = 1 - ease(42, 98, Math.abs(input.s - MARKET));
  const shoreAngle = Math.atan2(-118, MARKET - input.s);
  const lights = ease(0.79, 0.86, p) * (1 - ease(0.9, 0.948, p));
  const lightsAngle = Math.atan2(-64, TERRACES - 10 - input.s);
  const coastAngle = mix(shot.az.at(p) * Math.PI / 180, shoreAngle, market);
  const az = mix(coastAngle, lightsAngle, lights) + frame.pointer.x * 0.09 * free;
  const wanted = shot.dist.at(p) * (1 + input.rush * 0.07);
  const follow = input.lateral;
  const side = Math.sin(az) * wanted;
  const s = input.s - Math.cos(az) * wanted;
  // Keep the lens on the right side of the median and inside the rail.
  const lat = clamp(follow + side, 0.85, 9.25);
  const dist = Math.hypot(Math.cos(az) * wanted, lat - input.lateral);
  const height = shot.h.at(p) + frame.pointer.y * 0.38 * free;
  COAST.at(s, lat, height, now.eye);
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
  now.sx = shot.sx.at(p) * (1 - lights);
  if (portrait) now.fov += lights * 17;
  now.sy = shot.sy.at(p);

  const open = overBay(p);
  if (open > 0) {
    // From the inner lane, straight across him and the sea wall. He starts ahead of the lens and
    // slides back through the frame, so the piers, the boats and the houses drift past one another.
    const drift = ease(0.27, 0.45, p);
    const ahead = portrait ? mix(-0.6, 1.1, drift) : mix(-1.6, 3.4, drift);
    COAST.at(input.s + ahead, 1.55, 3.35 + frame.pointer.y * 0.5 * free, next.eye);
    if (!input.still) next.eye.y += Math.sin(frame.time * 0.9) * 0.015 * input.sway;
    COAST.at(input.s + ahead + (portrait ? 2 : 7) - frame.pointer.x * 9 * free, 80, portrait ? -9 : -4.6, aim);
    face(next, UP);
    next.fov = portrait ? 80 : 58;
    next.sx = 0;
    next.sy = portrait ? -0.10 : -0.06;
    toward(next, open);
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

/** The tunnel's mouth: its middle in half screen heights, and half its height there. */
const mouthSeen = { x: 0, y: 0, radius: 0, facing: 0 };
export function mouthInView(camera: PerspectiveCamera) {
  COAST.at(EXIT, 5, 2.9, lens);
  aim.copy(lens).sub(camera.position);
  const far = Math.max(aim.length(), 0.5);
  camera.getWorldDirection(up);
  mouthSeen.facing = aim.dot(up) / far;
  mouthSeen.radius = Math.min(4, 2.9 / (far * Math.tan((camera.fov * Math.PI) / 360)));
  lens.project(camera);
  mouthSeen.x = lens.x * camera.aspect;
  mouthSeen.y = lens.y;
  return mouthSeen;
}

import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import type { Frame } from '../../types';
import { PATH_COUNT, PATH_START, PATH_STEP } from './shared';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Heading of the road at an absolute distance. Bounded, so the sunset stays in front. */
function heading(s: number, bends: number) {
  return bends * (0.50 * Math.sin(s / 96 + 0.4) + 0.23 * Math.sin(s / 43 + 2.1));
}

/** The road ahead and behind as a table of points, with the bike at the origin. */
export class RoadPath {
  readonly data: Float32Array<ArrayBuffer>;
  private readonly zero = Math.round(-PATH_START / PATH_STEP);

  constructor(data: Float32Array<ArrayBuffer>) {
    this.data = data;
  }

  update(distance: number, bends: number) {
    const d = this.data;
    const write = (i: number, x: number, z: number, s: number) => {
      d[i * 4] = x;
      d[i * 4 + 1] = z;
      d[i * 4 + 2] = heading(distance + s, bends);
      d[i * 4 + 3] = 0;
    };
    for (const step of [1, -1]) {
      let x = 0;
      let z = 0;
      for (let i = this.zero; i >= 0 && i < PATH_COUNT; i += step) {
        const s = (i - this.zero) * PATH_STEP;
        write(i, x, z, s);
        const h = heading(distance + s + (step * PATH_STEP) / 2, bends);
        x += Math.sin(h) * PATH_STEP * step;
        z -= Math.cos(h) * PATH_STEP * step;
      }
    }
  }

  /** World point at `s` metres ahead of the bike, `lat` metres right of the centre line. */
  at(s: number, lat: number, y: number, target: Vector3) {
    const f = clamp((s - PATH_START) / PATH_STEP, 0, PATH_COUNT - 2);
    const i = Math.floor(f);
    const k = f - i;
    const d = this.data;
    const j = i * 4;
    const h = mix(d[j + 2], d[j + 6], k);
    target.set(mix(d[j], d[j + 4], k) + Math.cos(h) * lat, y, mix(d[j + 1], d[j + 5], k) + Math.sin(h) * lat);
    return h;
  }

  curvature(distance: number, bends: number) {
    return (heading(distance + 1, bends) - heading(distance - 1, bends)) / 2;
  }
}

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

export interface Shot {
  p: number;
  /** Orbit around the bike in degrees: 0 behind, -90 the rider's left, -180 in front. */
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
  { p: 0.00, az: -150, dist: 3.25, h: 0.62, aimY: 0.80, fov: 33, sx: 0.34, sy: -0.10 },
  { p: 0.10, az: -141, dist: 3.35, h: 0.56, aimY: 0.80, fov: 34, sx: 0.34, sy: -0.10 },
  { p: 0.17, az: -124, dist: 3.9, h: 0.62, aimY: 0.80, fov: 36, sx: 0.36, sy: -0.14 },
  { p: 0.26, az: -84, dist: 4.0, h: 0.72, aimY: 0.78, fov: 37, sx: 0.36, sy: -0.26 },
  { p: 0.35, az: -44, dist: 3.9, h: 0.85, aimY: 0.80, fov: 39, sx: 0.36, sy: -0.30 },
  { p: 0.46, az: -25, dist: 4.1, h: 1.05, aimY: 0.80, fov: 41, sx: 0.34, sy: -0.32 },
  { p: 0.56, az: -9, dist: 4.8, h: 1.45, aimY: 0.80, fov: 42, sx: 0.36, sy: -0.36 },
  { p: 0.66, az: -46, dist: 3.9, h: 0.55, aimY: 0.80, fov: 44, sx: 0.36, sy: -0.34 },
  { p: 0.75, az: -17, dist: 4.4, h: 0.85, aimY: 0.80, fov: 46, sx: 0.34, sy: -0.36 },
  { p: 0.84, az: -7, dist: 5.6, h: 1.8, aimY: 0.80, fov: 46, sx: 0.28, sy: -0.36 },
  { p: 1.00, az: -3, dist: 7.0, h: 17.0, aimY: 0.80, fov: 36, sx: 0.26, sy: -0.30 },
];

const TALL: Shot[] = WIDE.map((shot) => ({
  ...shot,
  dist: shot.dist * (shot.p < 0.4 ? 1.40 : 1.22),
  fov: shot.fov + 8,
  sx: shot.sx * 0.12,
  sy: shot.p > 0.9 ? -0.30 : -0.40,
}));

type ShotKey = Exclude<keyof Shot, 'p'>;

function sample(shots: readonly Shot[], p: number, key: ShotKey) {
  let i = shots.findIndex((s) => s.p > p) - 1;
  if (i < 0) i = p <= 0 ? 0 : shots.length - 2;
  const at = (n: number) => shots[clamp(n, 0, shots.length - 1)];
  const a = at(i);
  const b = at(i + 1);
  const slope = (n: number) => {
    const l = at(n - 1);
    const r = at(n + 1);
    return l === r ? 0 : (r[key] - l[key]) / (r.p - l.p);
  };
  const w = b.p - a.p;
  const k = clamp((p - a.p) / w);
  const k2 = k * k;
  const k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * a[key] + (k3 - 2 * k2 + k) * slope(i) * w + (3 * k2 - 2 * k3) * b[key] + (k3 - k2) * slope(i + 1) * w;
}

export interface CameraInput {
  p: number;
  lateral: number;
  rush: number;
  sway: number;
  still: boolean;
}

/** How far the camera has been left behind on the bridge. */
export const fallBehind = (p: number) => 118 * Math.pow(clamp((p - 0.83) / 0.17), 1.7);

const eye = new Vector3();
const aim = new Vector3();
const shift = new Matrix4();

export function placeCamera(camera: PerspectiveCamera, path: RoadPath, frame: Frame, input: CameraInput) {
  const shots = frame.aspect < 1 ? TALL : WIDE;
  const get = (key: ShotKey) => sample(shots, input.p, key);
  const back = fallBehind(input.p);
  const follow = input.lateral * mix(0.72, 0.2, ease(0.84, 0.95, input.p));
  const head = path.at(-back, follow, 0, eye);
  const parallax = 1 - ease(0.86, 1, input.p) * 0.7;
  const orbit = (get('az') * Math.PI) / 180 + frame.pointer.x * 0.09 * parallax;
  const az = orbit - head;
  const wanted = get('dist') * (1 + input.rush * 0.07);
  // Stay on the rider's side of the garage wall and the guard rail; the lens widens to keep the same framing.
  const room = mix(2.95, 4.2, ease(0.13, 0.18, input.p)) + follow;
  const reach = Math.max(1e-3, -Math.sin(orbit)) * wanted;
  const dist = wanted * Math.min(1, room / reach);
  // Orbit: 0 is straight behind the bike.
  eye.x += Math.sin(az) * dist;
  eye.z += Math.cos(az) * dist;
  eye.y = Math.max(0.24, get('h') + frame.pointer.y * 0.22 * parallax);
  if (!input.still) {
    const t = frame.time;
    const buzz = input.sway * (1 + input.rush * 1.6);
    eye.y += (Math.sin(t * 1.7) * 0.012 + Math.sin(t * 9.1) * 0.0022) * buzz;
    eye.x += (Math.sin(t * 1.1 + 2) * 0.020 + Math.sin(t * 7.3) * 0.0018) * buzz;
  }
  path.at(0, input.lateral, get('aimY'), aim);
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(aim);
  camera.rotateZ(-frame.pointer.x * 0.012 * parallax);
  const lens = ((get('fov') + input.rush * 12) * Math.PI) / 360;
  camera.fov = (Math.atan((Math.tan(lens) * wanted) / dist) * 360) / Math.PI;
  camera.near = 0.08;
  camera.far = 12000;
  camera.aspect = frame.aspect;
  camera.updateProjectionMatrix();
  // Shift the lens rather than the aim, so the subject sits off centre without keystoning.
  shift.makeTranslation(get('sx'), get('sy'), 0);
  camera.projectionMatrix.premultiply(shift);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld(true);
  return -back - Math.max(0, Math.cos((get('az') * Math.PI) / 180)) * dist;
}

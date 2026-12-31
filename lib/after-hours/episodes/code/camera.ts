import type { PerspectiveCamera } from 'three';
import { CAP, HERO, clamp, mix, ramp } from './plan';

/** Where the camera stands, what it looks at, vertical angle, where that point sits in the frame, sharp distance, blur. */
type Shot = readonly [
  at: number, x: number, y: number, z: number, lookX: number, lookY: number, lookZ: number,
  angle: number, shiftX: number, shiftY: number, focus: number, blur: number,
];

const WIDE: readonly Shot[] = [
  [0, 6.9, 2.52, 9.7, 5.75, 2.5, 5, 30, 0.1, -0.3, 5, 0.55],
  [0.1, 7.2, 2.4, 9.2, 5.6, 2.45, 4, 31, 0.14, -0.31, 4.8, 0.6],
  [0.2, 7.3, 1.9, 6.8, 3.9, 2.4, -5.5, 33, 0.25, -0.32, 11, 0.65],
  [0.31, 6.9, 1.7, 5.4, 3.75, 2.4, -5.5, 33, 0.22, -0.32, 11, 0.65],
  [0.5, 7.3, 2, 5, 3.75, 2.4, -5.5, 33, 0.22, -0.32, 11, 0.65],
  [0.59, -2.4, 3, 1.4, 0.2, 3.1, -10, 38, 0, -0.13, 11, 0.65],
  [0.71, 1.8, 2.8, 1.2, 0.2, 3.1, -10, 38, 0, -0.13, 10.6, 0.65],
  [0.79, 2.2, 1.6, -6, 0.3, 3.4, -14.8, 34, 0.04, -0.1, 8.9, 0.7],
  [0.87, -0.9, 1.9, -6.2, 0.4, 3.3, -14.8, 34, 0.02, -0.08, 8.9, 0.7],
  [1, 0.45, 3.12, -5.7, 0.45, 3.12, -15, 34, 0, 0, 9.25, 0.6],
];

const TALL: readonly Shot[] = [
  [0, 6.6, 2.75, 12.6, 5, 2.6, 5, 46, -0.03, -0.46, 7.9, 0.7],
  [0.1, 6.4, 2.7, 11.8, 4.8, 2.5, 3, 46, 0, -0.46, 7.2, 0.7],
  [0.2, 4, 2.3, 10, 3.1, 2.4, -5.5, 46, 0, -0.46, 12, 0.7],
  [0.32, 3.75, 2.3, 9, 3.1, 2.4, -5.5, 46, 0, -0.46, 14, 0.7],
  [0.5, 4, 2.5, 9.1, 3.1, 2.4, -5.5, 46, 0, -0.49, 14, 0.7],
  [0.59, 0.1, 3.4, 4.3, 0.2, 2.8, -10, 46, -0.05, -0.2, 13.9, 0.7],
  [0.71, 0.7, 3.1, 4, 0.2, 2.8, -10, 46, -0.07, -0.2, 13.4, 0.7],
  [0.79, 0.6, 1.7, -2.6, 0.3, 3.5, -14.8, 48, -0.02, -0.1, 12.2, 0.75],
  [0.87, 0.25, 2, -2.8, 0.3, 3.5, -14.8, 48, 0.02, -0.08, 12.1, 0.75],
  [1, 0.3, 3.64, -5.6, 0.3, 3.64, -15, 48, 0, 0, 9.25, 0.65],
];

export interface View {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  angle: number;
  shiftX: number;
  shiftY: number;
  focus: number;
  blur: number;
  /** Half a screen height in units on the white key, which is how large its two dots have to be. */
  dots: number;
}

const CHANNELS = 11;

/** How much of the way before and after a moment is mixed into it, which rounds off every change of speed. */
const ROUND_OFF = 0.045;

/** A curve through all shots that never swings past one, and rests at both ends. */
function curve(shots: readonly Shot[]) {
  const last = shots.length - 1;
  const at = shots.map(([p]) => p);
  // Speeds at the shots, per channel (Fritsch and Carlson): none where the direction turns.
  const speeds = Array.from({ length: CHANNELS }, (_, c) =>
    shots.map((shot, i) => {
      if (i === 0 || i === last) return 0;
      const h = at[i] - at[i - 1], k = at[i + 1] - at[i];
      const before = (shot[c + 1] - shots[i - 1][c + 1]) / h, after = (shots[i + 1][c + 1] - shot[c + 1]) / k;
      return before * after <= 0 ? 0 : (3 * (h + k)) / ((2 * k + h) / before + (k + 2 * h) / after);
    })
  );
  const value = (p: number, c: number) => {
    let i = 0;
    while (i < last - 1 && p > at[i + 1]) i++;
    const h = at[i + 1] - at[i], t = clamp((p - at[i]) / h), back = 1 - t;
    return shots[i][c + 1] * back * back * (1 + 2 * t) + shots[i + 1][c + 1] * t * t * (3 - 2 * t) + (speeds[c][i] * back - speeds[c][i + 1] * t) * t * back * h;
  };
  return (p: number, out: number[]) => {
    const reach = Math.min(ROUND_OFF, p, 1 - p);
    for (let c = 0; c < CHANNELS; c++) {
      let sum = 0;
      for (let k = -4; k <= 4; k++) sum += value(p + (k / 5) * reach, c) * (5 - Math.abs(k));
      out[c] = sum / 25;
    }
  };
}
const flyWide = curve(WIDE), flyTall = curve(TALL);
const s: number[] = [];

/** How large the two dots are printed once the camera is far away. */
const PRINT = 0.62;

/** A screen in the city that the next scene plays on: its middle and its size. */
export interface Door {
  x: number;
  y: number;
  z: number;
  wide: number;
  high: number;
}

/** Half the height of the frame once the screen is all there is to see. */
export const lastHalf = ({ wide, high }: Door, aspect: number) => Math.min(high, wide / aspect) / 2;

export function viewAt(p: number, enter: number, leave: number, aspect: number, view: View, door: Door) {
  (aspect < 1 ? flyTall : flyWide)(p, s);
  view.x = s[0];
  view.y = s[1];
  view.z = s[2];
  const dx = s[3] - s[0], dy = s[4] - s[1], dz = s[5] - s[2];
  view.yaw = Math.atan2(-dx, -dz);
  view.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  view.angle = s[6];
  view.shiftX = s[7];
  view.shiftY = s[8];
  view.focus = s[9];
  view.blur = s[10];
  view.dots = PRINT;
  const half = Math.tan((view.angle * Math.PI) / 360);
  if (enter < 1) arrive(view, enter, half, aspect);
  // It never stands still before it flies: the last stretch already leans in.
  view.z = door.z + (view.z - door.z) * Math.exp(-LEAN * clamp((p - LEAN_FROM) / (1 - LEAN_FROM)) ** 2);
  if (leave > 0) depart(view, leave, half, aspect, door);
}

/** From so close above the white key that it fills the frame, up and back until the city is there. */
function arrive(view: View, enter: number, half: number, aspect: number) {
  const top = HERO.rest + CAP.height - CAP.dish;
  const seen = Math.min(0.15, 0.17 / aspect);
  const from = seen / half;
  const x = view.x - HERO.x, y = view.y - top, z = view.z - HERO.z;
  const to = Math.hypot(x, y, z);
  // Already moving when it takes over, landing softly.
  const go = 1 - (1 - enter) ** 2.3;
  const away = from * (to / from) ** go;
  const lift = ramp(0.06, 1, enter);
  const turn = ramp(0.52, 1, enter);
  const fall = Math.acos(y / to) * lift, around = Math.atan2(x, z);
  view.x = HERO.x + away * Math.sin(fall) * Math.sin(around);
  view.y = top + away * Math.cos(fall);
  view.z = HERO.z + away * Math.sin(fall) * Math.cos(around);
  view.yaw = mix(around * lift, view.yaw, turn);
  view.pitch = mix(fall - Math.PI / 2, view.pitch, turn);
  view.shiftX *= turn;
  view.shiftY *= turn;
  view.focus = mix(away, view.focus, turn);
  // The print keeps its size on the screen at first, like the dots of the frame before.
  view.dots = away * half * mix(1, PRINT / (to * half), ramp(0.02, 0.85, enter));
}

/** How much of the way the camera leans in before it flies, and from where in the scroll. */
const LEAN = 0.07, LEAN_FROM = 0.92;
/** How fast the way shrinks when it sets off, which is how fast it leaned in, and when the frame is full. The next scene goes on from there and comes to rest. */
const SETTING_OFF = 0.27, ROLLING = 0.21;

/** Straight into the console until its screen is all there is. */
function depart(view: View, leave: number, half: number, aspect: number, door: Door) {
  const far = view.z - door.z, end = lastHalf(door, aspect) / half;
  const long = Math.log(far / end), first = SETTING_OFF / long, last = ROLLING / long;
  const go = leave * (first + leave * (3 - 2 * first - last + leave * (first + last - 2)));
  const line = ramp(0, 0.6, leave);
  view.x = mix(view.x, door.x, line);
  view.y = mix(view.y, door.y, line);
  view.z = door.z + end * Math.exp(long * (1 - go));
  view.yaw *= 1 - line;
  view.pitch *= 1 - line;
  view.shiftX *= 1 - line;
  view.shiftY *= 1 - line;
  view.focus = mix(view.focus, view.z - door.z, ramp(0, 0.3, leave));
}

export function aim(camera: PerspectiveCamera, view: View, aspect: number, swayX = 0, swayY = 0) {
  camera.position.set(view.x, view.y, view.z);
  camera.rotation.set(view.pitch, view.yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  if (swayX || swayY) {
    // Step sideways and keep looking at what is in focus.
    camera.translateX(swayX);
    camera.translateY(swayY);
    camera.rotation.set(view.pitch - swayY / view.focus, view.yaw + swayX / view.focus, 0, 'YXZ');
    camera.updateMatrixWorld();
  }
  camera.aspect = aspect;
  camera.fov = view.angle;
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8] = -view.shiftX;
  camera.projectionMatrix.elements[9] = -view.shiftY;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

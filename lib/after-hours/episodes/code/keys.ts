import { CAP, clamp, type City } from './plan';

/** What the ground does around an idea: the height it wants and how firmly (0..1). */
export interface Ground {
  height: number;
  hold: number;
  /** Slope along x and z, for ground that moves like water. */
  slopeX: number;
  slopeZ: number;
}
export type Shape = (x: number, z: number, out: Ground) => void;

interface Wave {
  x: number;
  z: number;
  age: number;
  force: number;
}

export interface Hand {
  x: number;
  z: number;
  /** How firmly it rests on the keys, 0..1. */
  weight: number;
}

/** Stiffness and damping of the springs. */
const K = 420, D = 25;
/** Units a second. */
const SPEED = 9;
const TRAVEL = 0.34;
const FLOOR = 0.03;

/**
 * Every key hangs on a spring. Presses, waves, the visitor's hand and the ideas
 * only say where it should be; the spring makes it feel like something heavy.
 */
export function createKeys({ keys }: City) {
  const count = keys.length;
  const y = Float32Array.from(keys, ({ rest }) => rest);
  const speed = new Float32Array(count);
  const glow = new Float32Array(count);
  const held = new Float32Array(count);
  const tiltX = new Float32Array(count);
  const tiltZ = new Float32Array(count);
  const waves: Wave[] = [];
  const ground: Ground = { height: 0, hold: 0, slopeX: 0, slopeZ: 0 };

  const wave = (x: number, z: number, force: number) => {
    waves.push({ x, z, age: 0, force });
    if (waves.length > 12) waves.shift();
  };

  // The monitor types these very lines.
  const press = (key: number, force: number) => {
    const { x, z } = keys[key];
    speed[key] -= force;
    held[key] = 0.09;
    glow[key] = 1;
    wave(x, z, force * 0.04);
  };

  const update = (dt: number, hand: Hand, shapes: readonly Shape[]) => {
    for (let w = 0; w < waves.length; w++) waves[w].age += dt;
    while (waves.length && waves[0].age > 2.4) waves.shift();
    const steps = dt > 0 ? 2 : 0;
    const h = dt / 2;
    const fade = Math.exp(-dt * 2.6);

    for (let i = 0; i < count; i++) {
      const { x, z, rest } = keys[i];
      let goal = rest, leanX = 0, leanZ = 0;
      for (let s = 0; s < shapes.length; s++) {
        ground.hold = ground.slopeX = ground.slopeZ = 0;
        shapes[s](x, z, ground);
        goal += (ground.height - goal) * ground.hold;
        leanX += ground.slopeZ * ground.hold;
        leanZ -= ground.slopeX * ground.hold;
      }

      for (let w = 0; w < waves.length; w++) {
        const ring = waves[w];
        const dx = x - ring.x, dz = z - ring.z;
        const far = Math.sqrt(dx * dx + dz * dz);
        const late = far - ring.age * SPEED;
        if (late > 2 || late < -2 || far < 0.3) continue;
        const dip = Math.exp(-late * late * 1.4);
        const size = (ring.force * dip) / (1 + ring.age * 2.2);
        goal -= size;
        // A key on a slope leans with it, and its polished dish catches the light.
        leanX += (dz / far) * late * size * 0.7;
        leanZ -= (dx / far) * late * size * 0.7;
      }

      if (hand.weight > 0) {
        const dx = x - hand.x, dz = z - hand.z;
        const near = Math.exp(-(dx * dx + dz * dz) * 0.55) * hand.weight;
        goal -= near * 0.2;
        leanX -= dz * near * 0.05;
        leanZ += dx * near * 0.05;
      }
      if (held[i] > 0) {
        held[i] -= dt;
        goal -= TRAVEL;
      }

      goal = Math.max(FLOOR, goal);
      if (steps === 0) {
        y[i] = goal;
        speed[i] = 0;
      }
      for (let s = 0; s < steps; s++) {
        const pull = (goal - y[i]) * K;
        const drag = speed[i] * D;
        speed[i] += (pull - drag) * h;
        y[i] += speed[i] * h;
      }
      if (y[i] < FLOOR) {
        y[i] = FLOOR;
        speed[i] = Math.max(0, speed[i]);
      }
      tiltX[i] = clamp(leanX, -0.42, 0.42);
      tiltZ[i] = clamp(leanZ, -0.42, 0.42);
      glow[i] *= fade;
    }
  };

  return { y, glow, tiltX, tiltZ, press, wave, update, top: (key: number) => y[key] + CAP.height };
}

export type Keys = ReturnType<typeof createKeys>;

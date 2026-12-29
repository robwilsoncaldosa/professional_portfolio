import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';
import { put4 } from './blocks';
import { AVENUES, CROSSINGS, LAND, hash, type Key } from './plan';

/** Lights on their way through the streets: some always, and one for every key that goes down. */

interface Lane {
  /** Runs along z (an avenue) or along x (a cross street). */
  avenue: boolean;
  at: number;
  from: number;
  length: number;
  /** 1 toward larger x or z. */
  way: number;
}

interface Errand {
  x: number;
  z: number;
  /** The avenue it turns into. */
  turn: number;
  gone: number;
}

/** Units a second. */
const RUSH = 12;
const END = LAND.far - 2;
const ROWS = 26;
const ERRANDS = 48;
const AMBER = [1, 0.4, 0.075] as const, WARM = [1, 0.66, 0.3] as const;

export class Traffic {
  /** One square per light, drawn once as its glow on the street and once as the light itself. */
  readonly geometry = new InstancedBufferGeometry();
  private readonly spot: InstancedBufferAttribute;
  private readonly tint: InstancedBufferAttribute;
  private readonly errands: Errand[] = [];
  private readonly lanes: Lane[];
  /** The first lights are the streets themselves: they never move. */
  readonly fixed: number;

  constructor(private readonly cars: number, wide: boolean) {
    const avenues = wide ? AVENUES : AVENUES.filter((x) => Math.abs(x) < 12);
    const [left, right] = wide ? [LAND.left, LAND.right] : [-9, 10];
    // The avenue to the monitor comes first: most of them use it.
    const order = [...avenues].sort((a, b) => Math.abs(a) - Math.abs(b));
    this.lanes = [
      ...order.flatMap((x) => [1, -1].map((side) => ({ avenue: true, at: x + side * 0.34, from: LAND.far, length: LAND.near - LAND.far, way: -side }))),
      ...CROSSINGS.flatMap((z) => [1, -1].map((side) => ({ avenue: false, at: z + side * 0.2, from: left, length: right - left, way: side }))),
    ];
    this.fixed = avenues.length + CROSSINGS.length + ROWS;
    const capacity = this.fixed + cars + ERRANDS;
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.spot = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
    this.tint = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('iSpot', this.spot);
    this.geometry.setAttribute('iTint', this.tint);

    const middle = (LAND.near + LAND.far) / 2, half = (LAND.near - LAND.far) / 2;
    const centre = (left + right) / 2, side = (right - left) / 2;
    let i = 0;
    for (const x of avenues) this.put(i++, x, middle, 1.4, half, AMBER, x === 0 ? 1.5 : 0.95, 2);
    for (const z of CROSSINGS) this.put(i++, centre, z, side, 1.05, AMBER, 0.8, 1);
    // The narrow gaps between the rows only smoulder.
    for (let row = 0; row < ROWS; row++) this.put(i++, centre, 6.5 - row - Math.floor(row / 4) * 2.2, side, 0.34, AMBER, 0.34, 1);
  }

  /** `flat` 0 is a round spot, 1 and 2 are bands along x and z. */
  private put(i: number, x: number, z: number, rx: number, rz: number, colour: readonly number[], power: number, flat = 0) {
    put4(this.spot.array as Float32Array, i, x, z, rx, rz);
    put4(this.tint.array as Float32Array, i, colour[0] * power, colour[1] * power, colour[2] * power, flat);
  }

  /** A key went down: its light leaves for the monitor. */
  send({ x, z }: Key) {
    const turn = AVENUES.reduce<number>((best, avenue) => (Math.abs(avenue - x) < Math.abs(best - x) ? avenue : best), 0);
    if (this.errands.length === ERRANDS) this.errands.shift();
    this.errands.push({ x, z: z + 0.5, turn: turn + 0.34, gone: 0 });
  }

  update(time: number, dt: number) {
    let i = this.fixed;
    for (let car = 0; car < this.cars; car++) {
      const lane = this.lanes[Math.floor(hash(car * 1.3) ** 1.6 * this.lanes.length)];
      const { avenue, at, from, length, way } = lane;
      const pace = 1.3 + hash(car * 3.7) * 2.1;
      const share = (((hash(car * 9.3) + (way * time * pace) / length) % 1) + 1) % 1;
      const along = from + share * length;
      const tone = way < 0 ? AMBER : WARM;
      if (avenue) this.put(i++, at, along, 0.5, 0.75, tone, 1.5);
      else this.put(i++, along, at, 0.75, 0.5, tone, 1.3);
    }
    for (let e = this.errands.length - 1; e >= 0; e--) {
      const errand = this.errands[e];
      errand.gone += dt * RUSH;
      const rest = errand.gone - Math.abs(errand.turn - errand.x);
      const z = errand.z - Math.max(0, rest);
      if (z < END) {
        this.errands.splice(e, 1);
        continue;
      }
      // It leaves with a flash that lights the walls around the key.
      const flash = Math.exp(-errand.gone * 0.45), power = 4 + 16 * flash, size = 0.7 + flash * 0.8;
      if (rest > 0) this.put(i++, errand.turn, z, size, size + 0.4, WARM, power);
      else this.put(i++, errand.x + Math.sign(errand.turn - errand.x) * errand.gone, z, size + 0.4, size, WARM, power);
    }
    this.geometry.instanceCount = i;
    this.spot.needsUpdate = true;
    this.tint.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
  }
}

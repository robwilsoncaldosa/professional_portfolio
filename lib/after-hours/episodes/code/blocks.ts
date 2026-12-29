import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';

/**
 * Everything that is built here, from the caps of the city to the spokes of a
 * wheel, is the same rounded block with a dished top. The shader stretches it,
 * so the corners stay equally round at every size.
 */

/** Section of the block: cos and sin of the fillet, 0 at the bottom and 1 at the top, share of the flat face. */
const FINE = [
  [0, -1, 0, 0], [0, -1, 0, 1], [0.707, -0.707, 0, 1], [1, 0, 0, 1],
  [1, 0, 1, 1], [0.924, 0.383, 1, 1], [0.707, 0.707, 1, 1], [0.383, 0.924, 1, 1], [0, 1, 1, 1],
  [0, 1, 1, 0.9], [0, 1, 1, 0.66], [0, 1, 1, 0.33], [0, 1, 1, 0],
];
const PLAIN = [[1, 0, 0, 1], [1, 0, 1, 1], [0.707, 0.707, 1, 1], [0, 1, 1, 1], [0, 1, 1, 0.8], [0, 1, 1, 0]];

/** How finely a block is modelled: steps around a corner, and whether its edges are really round. */
export type Detail = readonly [corner: number, fine: boolean];

/** Writes four numbers without making an array for them. */
export function put4(into: Float32Array, index: number, a: number, b: number, c: number, d: number) {
  const at = index * 4;
  into[at] = a;
  into[at + 1] = b;
  into[at + 2] = c;
  into[at + 3] = d;
}

function shell([corner, fine]: Detail) {
  const rings = fine ? FINE : PLAIN;
  const around = 4 * (corner + 1);
  const corners: number[] = [], directions: number[] = [], sections: number[] = [], index: number[] = [];
  rings.forEach((ring, r) => {
    for (let c = 0; c < 4; c++) {
      for (let s = 0; s <= corner; s++) {
        const angle = ((c + s / corner) * Math.PI) / 2;
        corners.push(c === 0 || c === 3 ? 1 : -1, c < 2 ? 1 : -1);
        directions.push(Math.cos(angle), Math.sin(angle));
        sections.push(...ring);
      }
    }
    if (r === rings.length - 1) return;
    for (let i = 0; i < around; i++) {
      const a = r * around + i, c = r * around + ((i + 1) % around);
      index.push(a, a + around, c, c, a + around, c + around);
    }
  });
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('aCorner', new BufferAttribute(new Float32Array(corners), 2));
  geometry.setAttribute('aDir', new BufferAttribute(new Float32Array(directions), 2));
  geometry.setAttribute('aRing', new BufferAttribute(new Float32Array(sections), 4));
  geometry.setIndex(index);
  geometry.instanceCount = 0;
  return geometry;
}

export class Blocks {
  /** The same blocks at every detail that was asked for. */
  readonly shells: readonly InstancedBufferGeometry[];
  /** Middle of the bottom face, and how much narrower the top is on every side. */
  readonly place: Float32Array;
  /** Width, height, depth, radius of the edges. */
  readonly size: Float32Array;
  /** Quaternion. */
  readonly turn: Float32Array;
  /** Linear colour and gloss; a negative gloss means the block is a lamp. */
  readonly ink: Float32Array;
  /** Cell in the legend atlas (-1: none, -2: the two dots), glow, depth of the dish, how much light comes through. */
  readonly print: Float32Array;
  private readonly moving: InstancedBufferAttribute[];
  private readonly colours: InstancedBufferAttribute;

  constructor(readonly capacity: number, ...details: Detail[]) {
    this.shells = details.map(shell);
    const attribute = (name: string) => {
      const made = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
      this.shells.forEach((geometry) => geometry.setAttribute(name, made));
      return made;
    };
    const [place, size, turn, print] = (this.moving = ['iPlace', 'iSize', 'iTurn', 'iPrint'].map(attribute));
    this.colours = attribute('iInk');
    this.place = place.array as Float32Array;
    this.size = size.array as Float32Array;
    this.turn = turn.array as Float32Array;
    this.print = print.array as Float32Array;
    this.ink = this.colours.array as Float32Array;
    for (let i = 0; i < capacity; i++) this.turn[i * 4 + 3] = 1;
  }

  /** Sends this frame's blocks to the graphics card, colours only when they changed. */
  commit(count: number, coloured: boolean) {
    for (const geometry of this.shells) geometry.instanceCount = count;
    for (const attribute of this.moving) attribute.needsUpdate = true;
    if (coloured) this.colours.needsUpdate = true;
  }

  dispose() {
    this.shells.forEach((geometry) => geometry.dispose());
  }
}

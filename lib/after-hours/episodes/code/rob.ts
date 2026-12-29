import { BufferAttribute, BufferGeometry, Color, Group, Mesh, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blend, blob, limb, polygonise, type Sdf, type V3 } from './sdf';

/** Rob, small enough to sit on a key: short black hair, a plain shirt, his legs over the edge. */

const SKIN = '#a9693f', HAIR = '#0b0a0a', SHIRT = '#e9e4d8', TROUSERS = '#1c1c20', SHOE = '#d8d3c8';

function part(sdf: Sdf, min: V3, max: V3, step: number, hex: string): BufferGeometry {
  const geometry = polygonise(sdf, min, max, step);
  const { r, g, b } = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colours.set([r, g, b], i * 3);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  return geometry;
}

const merge = (parts: BufferGeometry[]) => {
  const whole = mergeGeometries(parts);
  parts.forEach((each) => each.dispose());
  return whole;
};

/** In metres. The hips are at the origin, he looks along -z and his knees are just over the edge. */
export class Rob {
  readonly root = new Group();
  private readonly legs: Mesh[];
  private readonly head: Mesh;

  constructor(material: Material) {
    const torso = blend(
      0.05,
      blob([0, 0.16, -0.015], [0.16, 0.17, 0.125]),
      blob([0, 0.36, 0.045], [0.175, 0.16, 0.112]),
      limb([-0.16, 0.45, 0.06], [0.16, 0.45, 0.06], 0.058),
      limb([-0.18, 0.44, 0.06], [-0.235, 0.27, 0.13], 0.064, 0.062),
      limb([0.18, 0.44, 0.06], [0.235, 0.27, 0.13], 0.064, 0.062)
    );
    // He leans on his right hand; the left one rests on his knee.
    const arms = [
      blend(0.02, limb([-0.235, 0.29, 0.12], [-0.25, 0.2, 0.05], 0.043, 0.038), limb([-0.25, 0.2, 0.05], [-0.15, 0.115, -0.17], 0.037, 0.028), blob([-0.135, 0.1, -0.21], [0.034, 0.022, 0.055])),
      blend(0.02, limb([0.232, 0.29, 0.125], [0.255, 0.16, 0.18], 0.043, 0.038), limb([0.255, 0.16, 0.18], [0.25, -0.05, 0.215], 0.037, 0.028), blob([0.25, -0.075, 0.2], [0.036, 0.02, 0.055])),
    ];
    const hips = blend(0.04, blob([0, 0, 0], [0.17, 0.115, 0.13]), ...[-1, 1].map((s) => limb([s * 0.085, 0, -0.03], [s * 0.1, 0.005, -0.4], 0.088, 0.066)));
    const body = merge([
      part(torso, [-0.34, -0.05, -0.2], [0.34, 0.56, 0.24], 0.02, SHIRT),
      ...arms.map((arm, i) => part(arm, [i ? 0.17 : -0.32, i ? -0.12 : 0.05, i ? 0.05 : -0.29], [i ? 0.32 : -0.08, 0.36, i ? 0.29 : 0.19], 0.015, SKIN)),
      part(hips, [-0.24, -0.14, -0.5], [0.24, 0.14, 0.16], 0.02, TROUSERS),
    ]);

    const skull = blend(
      0.03,
      blob([0, 0.128, -0.002], [0.076, 0.094, 0.09]),
      blob([0, 0.078, -0.046], [0.056, 0.052, 0.054]),
      limb([0, 0.115, -0.09], [0, 0.096, -0.104], 0.012, 0.016),
      limb([0, -0.09, 0.03], [0, 0.05, 0.008], 0.062, 0.057),
      blob([-0.08, 0.112, 0.012], [0.011, 0.027, 0.019], 0.15),
      blob([0.08, 0.112, 0.012], [0.011, 0.027, 0.019], -0.15)
    );
    const cap = blend(0.02, blob([0, 0.155, 0.008], [0.083, 0.078, 0.095]), blob([0, 0.2, -0.05], [0.058, 0.03, 0.045]), blob([0, 0.1, 0.05], [0.064, 0.06, 0.047]));
    // The hairline runs from the brow, over the ears, down to the nape.
    const hair: Sdf = (x, y, z) => Math.max(cap(x, y, z), 0.152 - (z + 0.07) * 0.78 - y);
    const head = merge([
      part(skull, [-0.105, -0.12, -0.14], [0.105, 0.24, 0.11], 0.012, SKIN),
      part(hair, [-0.11, 0.03, -0.13], [0.11, 0.26, 0.13], 0.0105, HAIR),
    ]);
    const shin = merge([
      part(limb([0, 0, 0], [0, -0.36, 0], 0.064, 0.05), [-0.09, -0.44, -0.09], [0.09, 0.09, 0.09], 0.018, TROUSERS),
      part(blend(0.03, blob([0, -0.43, 0.005], [0.046, 0.045, 0.055]), blob([0, -0.445, -0.075], [0.047, 0.036, 0.095])), [-0.08, -0.51, -0.2], [0.08, -0.36, 0.09], 0.015, SHOE),
    ]);

    const mesh = (geometry: BufferGeometry, x: number, y: number, z: number) => {
      const made = new Mesh(geometry, material);
      made.position.set(x, y, z);
      made.frustumCulled = false;
      return made;
    };
    this.head = mesh(head, 0, 0.53, 0.06);
    this.legs = [mesh(shin, -0.1, 0.0, -0.41), mesh(shin, 0.1, 0.0, -0.41)];
    this.root.add(mesh(body, 0, 0, 0), this.head, ...this.legs);
  }

  /** Swings his feet and watches the monitor. */
  update(time: number) {
    this.legs[0].rotation.x = 0.1 + Math.sin(time * 1.5) * 0.16;
    this.legs[1].rotation.x = 0.06 + Math.sin(time * 1.5 + 2.2) * 0.19;
    this.head.rotation.set(0.1 + Math.sin(time * 0.6) * 0.03, -0.5 + Math.sin(time * 0.37) * 0.08, 0, 'YXZ');
  }

  dispose() {
    this.root.traverse((object) => object instanceof Mesh && object.geometry.dispose());
  }
}

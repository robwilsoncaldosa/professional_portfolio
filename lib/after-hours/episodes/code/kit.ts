import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { polygonise, type Sdf, type V3 } from './sdf';

export interface Look {
  /** Self-lit amount. */
  glow?: number;
  /** Contour light strength. */
  rim?: number;
  /** How far the surface moves with a breath. */
  breath?: number | ((x: number, y: number, z: number) => number);
  /** Ideas only: the line of code that has to be there before this part exists. */
  born?: number;
}

export interface Place {
  at?: V3;
  turn?: V3;
  scale?: number | V3;
}

/** Collects parts that share one material into a single draw call. */
export class Kit {
  private readonly parts: BufferGeometry[] = [];

  add(geometry: BufferGeometry, colour: V3, look: Look = {}, place: Place = {}) {
    const { at = [0, 0, 0], turn = [0, 0, 0], scale = 1 } = place;
    const size = typeof scale === 'number' ? [scale, scale, scale] : scale;
    geometry.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn, 'YXZ')),
        new Vector3(size[0], size[1], size[2])
      )
    );
    const position = geometry.getAttribute('position');
    const colours = new Float32Array(position.count * 3);
    const surface = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      colours.set(colour, i * 3);
      const breath =
        typeof look.breath === 'function' ? look.breath(position.getX(i), position.getY(i), position.getZ(i)) : look.breath;
      surface.set([look.glow ?? 0, look.rim ?? 0.25, look.born ?? breath ?? 0], i * 3);
    }
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', new BufferAttribute(colours, 3));
    geometry.setAttribute('surface', new BufferAttribute(surface, 3));
    // Extruded shapes come without an index and could not be merged with the rest.
    if (!geometry.index) geometry.setIndex(Array.from({ length: position.count }, (_, i) => i));
    this.parts.push(geometry);
    return this;
  }

  box(size: V3, at: V3, colour: V3, look?: Look, turn?: V3) {
    return this.add(new BoxGeometry(...size), colour, look, { at, turn });
  }

  rod(a: V3, b: V3, radius: number, colour: V3, look?: Look, segments = 8) {
    const from = new Vector3(...a), to = new Vector3(...b);
    const geometry = new CylinderGeometry(radius, radius, from.distanceTo(to), segments);
    geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    const middle = from.add(to).multiplyScalar(0.5);
    return this.add(geometry, colour, look, { at: [middle.x, middle.y, middle.z] });
  }

  /** Rods through a row of points, for bent tubes. */
  pipe(points: V3[], radius: number, colour: V3, look?: Look, segments = 6) {
    for (let i = 1; i < points.length; i++) this.rod(points[i - 1], points[i], radius, colour, look, segments);
    return this;
  }

  turned(profile: [number, number][], at: V3, colour: V3, look?: Look, segments = 24) {
    return this.add(new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), segments), colour, look, { at });
  }

  sculpt(sdf: Sdf, min: V3, max: V3, step: number, colour: V3, look?: Look) {
    return this.add(polygonise(sdf, min, max, step), colour, look);
  }

  /** A side profile given thickness across z. `taper` narrows it from place to place. */
  plate(profile: [number, number][], width: number, bevel: number, colour: V3, look?: Look, place?: Place, taper?: (x: number, y: number) => number) {
    const geometry = new ExtrudeGeometry(new Shape(profile.map(([x, y]) => new Vector2(x, y))), {
      depth: width - bevel * 2,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelOffset: -bevel,
      bevelSegments: 2,
      steps: 1,
    });
    geometry.translate(0, 0, bevel - width / 2);
    if (taper) {
      const position = geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) position.setZ(i, position.getZ(i) * taper(position.getX(i), position.getY(i)));
      geometry.computeVertexNormals();
    }
    return this.add(geometry, colour, look, place);
  }

  /** A skin stretched over rows of points; every row has the same length. */
  loft(rows: V3[][], colour: V3, look?: Look) {
    const width = rows[0].length;
    const indices: number[] = [];
    for (let j = 1; j < rows.length; j++) {
      for (let i = 1; i < width; i++) {
        const d = j * width + i, c = d - 1, b = d - width, a = b - 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(rows.flat(2)), 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return this.add(geometry, colour, look);
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    return merged;
  }
}

/** Repeatable pseudo-random numbers so the room is the same room every time. */
export function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

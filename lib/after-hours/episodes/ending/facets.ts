import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { SCALE, type Half } from './dog-shape';

/** What a facet is made of. The numbers are indices into TONES in shaders.ts. */
export const TONE = { tan: 0, dark: 1, cream: 2, brown: 3, white: 4, red: 5, ink: 6, grey: 7 } as const;

/** Folded paper: flat facets that share corners, so that a corner can be moved once for all of them. */
export class Facets {
  readonly geometry = new BufferGeometry();
  private readonly position: Float32Array;
  private readonly moved: Vector3[];

  constructor(readonly corners: Vector3[], private readonly facets: number[], tones: ArrayLike<number>) {
    this.moved = corners.map((corner) => corner.clone());
    this.position = new Float32Array(facets.length * 3);
    const tone = new Float32Array(facets.length);
    const fold = new Float32Array(facets.length * 3);
    const rest = new Float32Array(facets.length * 3);
    facets.forEach((corner, i) => {
      corners[corner].toArray(rest, i * 3);
      tone[i] = tones[Math.floor(i / 3)];
      fold[i * 3 + (i % 3)] = 1;
    });
    this.geometry.setAttribute('position', new BufferAttribute(this.position, 3));
    this.geometry.setAttribute('tone', new BufferAttribute(tone, 1));
    this.geometry.setAttribute('fold', new BufferAttribute(fold, 3));
    this.geometry.setAttribute('rest', new BufferAttribute(rest, 3));
    this.geometry.boundingSphere = new Sphere(undefined, 1e4);
    this.bend(() => {});
  }

  /** Puts every corner back and lets `move` change it. */
  bend(move: (corner: Vector3, index: number) => void) {
    const { corners, facets, moved, position } = this;
    for (let i = 0; i < corners.length; i++) move(moved[i].copy(corners[i]), i);
    for (let i = 0; i < facets.length; i++) moved[facets[i]].toArray(position, i * 3);
    this.geometry.getAttribute('position').needsUpdate = true;
  }
}

const bytes = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/** Unfolds the stored half and adds its mirror image. */
export function unfold({ points, facets, tones }: Half): Facets {
  const at = new Int16Array(bytes(points).buffer);
  const half = Array.from(new Uint16Array(bytes(facets).buffer));
  const corners = Array.from({ length: at.length / 3 }, (_, i) => new Vector3(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]).multiplyScalar(SCALE));
  const twin = corners.map((corner, i) => (corner.x < 1e-4 ? i : corners.push(new Vector3(-corner.x, corner.y, corner.z)) - 1));
  const other = half.map((_, i) => twin[half[i - (i % 3) + [0, 2, 1][i % 3]]]);
  const tone = Array.from(bytes(tones));
  return new Facets(corners, [...half, ...other], [...tone, ...tone]);
}

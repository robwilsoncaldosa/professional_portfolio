import { Vector3 } from 'three';
import { Facets, TONE } from './facets';

const [W, H] = [0.40, 0.265];

/** An envelope with its flap, its folds and a red seal. Lies in the x-y plane, front toward +z. */
export function letterFacets() {
  const corners: Vector3[] = [];
  const facets: number[] = [];
  const tones: number[] = [];
  const sheet = (points: [number, number][], z: number, tone: number, thick = 0.012) => {
    const first = corners.length;
    for (const depth of [z, z - thick]) corners.push(...points.map(([x, y]) => new Vector3(x, y, depth)));
    const n = points.length;
    for (let i = 1; i < n - 1; i++) {
      facets.push(first, first + i, first + i + 1, first + n, first + n + i + 1, first + n + i);
      tones.push(tone, tone);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      facets.push(first + i, first + n + i, first + n + j, first + i, first + n + j, first + j);
      tones.push(tone, tone);
    }
  };
  sheet([[-W, -H], [W, -H], [W, H], [-W, H]], 0, TONE.white);
  sheet([[-W, -H], [-0.02, 0.0], [-W, H]], 0.012, TONE.white);
  sheet([[W, H], [0.02, 0.0], [W, -H]], 0.012, TONE.white);
  sheet([[-W, -H], [W, -H], [0, 0.03]], 0.022, TONE.white);
  sheet([[-W, H], [0, -0.055], [W, H]], 0.040, TONE.white);
  sheet(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos((i / 6) * Math.PI) * 0.072, -0.04 + Math.sin((i / 6) * Math.PI) * 0.072]), 0.062, TONE.red, 0.02);
  return new Facets(corners, facets, tones);
}

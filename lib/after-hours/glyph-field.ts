import { DataTexture, FloatType, LinearFilter, RedFormat } from 'three';
import { glyphContours, revealMetrics, type Glyph } from '@/lib/symbol-morph';

const SIZE = 128;
/** Half-width of the area the field covers, in glyph units. */
export const FIELD_EXTENT = 1.6;

/**
 * Signed distance to a glyph's outline (negative inside), centred on the
 * point deepest inside it, so the stage can grow the shape from there until
 * it swallows the frame.
 */
export function glyphField(glyph: Glyph) {
  const { anchor, clearance } = revealMetrics(glyph);
  const edges = glyphContours(glyph).flatMap((contour) =>
    contour.map(([ax, ay], i) => {
      const [bx, by] = contour[(i + 1) % contour.length];
      return [ax - anchor[0], ay - anchor[1], bx - anchor[0], by - anchor[1]] as const;
    })
  );
  const data = new Float32Array(SIZE * SIZE);
  for (let row = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++) {
      const px = ((column + 0.5) / SIZE - 0.5) * 2 * FIELD_EXTENT;
      const py = (0.5 - (row + 0.5) / SIZE) * 2 * FIELD_EXTENT; // glyphs are y-down, textures y-up
      let nearest = Infinity;
      let winding = 0;
      for (const [ax, ay, bx, by] of edges) {
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
        const ex = px - ax - t * dx;
        const ey = py - ay - t * dy;
        nearest = Math.min(nearest, ex * ex + ey * ey);
        const side = dx * (py - ay) - (px - ax) * dy;
        if (ay <= py && by > py && side > 0) winding++;
        else if (ay > py && by <= py && side < 0) winding--;
      }
      data[row * SIZE + column] = Math.sqrt(nearest) * (winding === 0 ? 1 : -1);
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE, RedFormat, FloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return { texture, clearance };
}

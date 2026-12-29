import { glyphContours, revealMetrics, type Glyph } from '@/lib/symbol-morph';

const FRAMES = 30;
const POINT_STEP = 2; // every second outline point is plenty for a clip-path

const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

/**
 * Clip-path keyframes in which `shape` grows out of (cx, cy) until even its
 * thinnest part covers the viewport, unwinding a sixth of a turn as it goes.
 * Multi-piece glyphs keep their holes: path() accepts several subpaths.
 */
export function glyphRevealKeyframes(shape: Glyph, cx: number, cy: number, startSize = 14) {
  const { anchor, clearance } = revealMetrics(shape);
  const reach = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));
  const end = (reach / Math.max(clearance, 0.02)) * 1.04;
  const contours = glyphContours(shape).map((contour) =>
    contour.filter((_, i) => i % POINT_STEP === 0).map(([x, y]) => [x - anchor[0], y - anchor[1]])
  );
  return Array.from({ length: FRAMES }, (_, frame) => {
    const t = easeOutQuart(frame / (FRAMES - 1));
    const scale = startSize * Math.pow(end / startSize, t); // exponential growth reads as constant speed
    const angle = (1 - t) * (-Math.PI / 3);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const d = contours
      .map(
        (contour) =>
          `M${contour
            .map(([x, y]) => `${(cx + (x * cos - y * sin) * scale).toFixed(1)} ${(cy + (x * sin + y * cos) * scale).toFixed(1)}`)
            .join('L')}Z`
      )
      .join('');
    return { clipPath: `path('${d}')` };
  });
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

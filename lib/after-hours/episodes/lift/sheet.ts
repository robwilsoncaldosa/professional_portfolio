import { INKS } from './inks.glsl';

/** The sheet itself turns from paper to black, one wide brush after the other. */
const TURN = /* glsl */ `
uniform float uTurn;
float turned(vec2 sp) {
  if (uTurn <= 0.0 || uTurn >= 1.0) return step(1.0, uTurn);
  float lane = floor((0.5 - sp.y) * 5.0);
  float bristle = N(vec2(sp.x * 0.25 + lane * 0.31, sp.y * 1.1)).b;
  return aa(uTurn * 2.4 - (sp.x / uLens.y + 0.5) - lane * 0.24 - (bristle - 0.4) * 0.45);
}
`;

export const SHEET_FRAGMENT = /* glsl */ `${INKS}${TURN}
void main() {
  vec2 sp = (vUv - 0.5) * vec2(uLens.y, 1.0);
  outColor = vec4(toSRGB(mix(PAPER, INK, turned(sp))), 1.0);
}
`;

/** One brush mark for every day he showed up, in fives. Today's is red. */
export const TALLY_FRAGMENT = /* glsl */ `${INKS}${TURN}
/** Top left corner, then the size of a group of five. */
uniform vec4 uWall;
uniform float uColumns;
/** Marks so far; the fraction is how much of the newest one is drawn. */
uniform float uCount;
void main() {
  vec2 sp = (vUv - 0.5) * vec2(uLens.y, 1.0);
  // Needs its neighbours, so it comes before anything is skipped.
  vec3 chalk = mix(INK, PAPER, turned(sp));
  vec2 q = vec2(sp.x - uWall.x, uWall.y - sp.y) / uWall.zw;
  vec2 cell = floor(q);
  if (min(q.x, q.y) < 0.0 || q.x >= uColumns) discard;
  float first = (cell.y * uColumns + cell.x) * 5.0;
  if (first >= uCount) discard;
  vec2 local = (q - cell) * uWall.zw;
  local += (N(sp * 1.3).rg - 0.5) * 0.05 * uWall.w;
  float ink = 0.0, today = 0.0;
  for (int k = 0; k < 5; k++) {
    float n = first + float(k);
    float drawn = clamp(uCount - n, 0.0, 1.0);
    if (drawn <= 0.0) break;
    vec2 h = hash2(vec2(n + 1.0, 7.0)) - 0.5;
    vec2 a = vec2((0.16 + 0.17 * float(k)) * uWall.z, 0.14 * uWall.w) + h * 0.05 * uWall.w;
    vec2 b = a + vec2(-0.004 + h.y * 0.008, (0.62 + 0.1 * h.x) * uWall.w);
    if (k == 4) { a = vec2(0.05, 0.66 + 0.1 * h.x) * uWall.zw; b = vec2(0.86, 0.24 + 0.1 * h.y) * uWall.zw; }
    vec2 d = b - a;
    float len = length(d);
    vec2 e = d / len;
    vec2 s = vec2(dot(local - a, e), dot(local - a, vec2(-e.y, e.x)));
    float along = s.x / len;
    float hair = N(vec2(s.x * 0.057 / uWall.w + n * 0.17, s.y * 0.45 / uWall.w + n * 0.23)).b;
    float w = 0.046 * uWall.w * (0.75 + 0.5 * hash(n + 3.0)) * sqrt(clamp((along + 0.06) * 9.0, 0.0, 1.0)) * (1.0 - 0.35 * along);
    float m = aak(w - abs(s.y) - 0.016 * uWall.w * hair, uRes.y) * aak((drawn - along) * len + (hair - 0.5) * 0.012, uRes.y) * step(-0.05, along) * smoothstep(0.0, 0.05, hair - 0.12 - 0.3 * along * along);
    ink = max(ink, m);
    today = max(today, m * step(uCount, n + 1.0));
  }
  outColor = vec4(toSRGB(mix(chalk, RED, step(0.5, today))), ink);
}
`;

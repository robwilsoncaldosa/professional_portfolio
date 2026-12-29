import { INKS } from './inks.glsl';

/**
 * The page tears. A crack runs through the best moment of all, then both
 * halves fall away from each other. What was behind the paper is black.
 */
export const TEAR_FRAGMENT = /* glsl */ `${INKS}
uniform sampler2D tPage;
/** 0 whole, 1 gone */
uniform float uTear;

float seam(float x) {
  return 0.07 - 0.2 * x + (N(vec2(x * 0.33, 0.21)).r - 0.5) * 0.3 + (N(vec2(x * 1.4, 0.63)).g - 0.5) * 0.07;
}
/** One half: which side of the seam, how far it has moved, how far it has turned. */
vec4 part(vec2 sp, float side, vec2 moved, float turn, float reached) {
  vec2 q = sp - moved;
  q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
  float open = smoothstep(0.0, 0.05, reached - q.x);
  float edge = (q.y - seam(q.x)) * side;
  // Torn paper shows its white core, wider on one half than on the other.
  float core = (0.004 + (side > 0.0 ? 0.016 : 0.005) * N(q * 2.3 + side).g + 0.004 * N(q * 9.0).g) * open;
  vec2 border = vec2(uLens.y, 1.0) * 0.5 - abs(q);
  vec3 page = texture(tPage, q / vec2(uLens.y, 1.0) + 0.5).rgb;
  page = mix(vec3(0.985, 0.975, 0.95), page, aa(edge - core));
  // The crack opens by a hair before anything moves.
  float inside_ = mix(step(0.0, edge), aa(edge - 0.0016 * open), step(0.001, open));
  return vec4(page, inside_ * aa(min(border.x, border.y) + 0.002));
}
void main() {
  vec2 sp = (vUv - 0.5) * vec2(uLens.y, 1.0);
  float run = smoothstep(0.02, 0.34, uTear);
  float reached = mix(-0.5, 0.5, run) * (uLens.y + 0.2) + 0.05 * run;
  float fall = max(0.0, (uTear - 0.36) / 0.64);
  fall *= fall;
  vec4 lower = part(sp, -1.0, vec2(0.1, -1.35) * fall, 0.2 * fall, reached);
  vec4 upper = part(sp, 1.0, vec2(-0.14, 1.15) * fall, 0.13 * fall, reached);
  outColor = vec4(mix(lower.rgb * lower.a, upper.rgb, upper.a), 1.0);
}
`;

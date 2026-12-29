/**
 * Tiling noise baked once: r soft clouds, g fine clouds, b bristles (long in
 * x, tight in y), a white grain.
 */
export const NOISE_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float tile(vec2 p, vec2 period) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, period), b = mod(i + 1.0, period);
  return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
}
float fbm(vec2 uv, vec2 period, float seed) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * tile(uv * period + seed, period); period *= 2.0; a *= 0.5; seed += 17.0 * period.x; }
  return v / 0.97;
}
void main() {
  float bristle = 0.55 * fbm(vUv, vec2(3.0, 48.0), 0.0) + 0.45 * tile(vUv * vec2(5.0, 160.0), vec2(5.0, 160.0));
  outColor = vec4(fbm(vUv, vec2(4.0), 0.0), fbm(vUv, vec2(24.0), 0.0), bristle, hash(floor(vUv * 512.0) + 7.0));
}
`;

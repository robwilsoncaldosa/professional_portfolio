/** Three inks, one flat colour for skin and its shade, and the hand that cuts their edges. */
export const INKS = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tNoise;
uniform vec4 uLens;
uniform vec2 uRes;

const vec3 PAPER = vec3(0.913, 0.888, 0.835);
const vec3 INK = vec3(0.0022, 0.002, 0.0022);
const vec3 RED = vec3(1.0, 0.0137, 0.0467);
const vec3 SKIN = vec3(0.62, 0.3, 0.145);
const vec3 SHADE = vec3(0.27, 0.104, 0.047);

vec4 N(vec2 p) { return texture(tNoise, p); }
float hash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float aa(float e) { return clamp(e / max(fwidth(e), 1e-5) + 0.5, 0.0, 1.0); }
/** The same with a known gradient: one unit of e is k pixels. */
float aak(float e, float k) { return clamp(e * k + 0.5, 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
/** A stroke that is pressed at a and lifted at b. */
float stroke(vec2 p, vec2 a, vec2 b, float w, float k) {
  vec2 d = b - a;
  float h = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
  return aak(w * (1.0 - 0.75 * h) - length(p - a - d * h), k);
}
`;

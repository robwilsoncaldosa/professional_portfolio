import { FIGURE } from './figure.glsl';

const RAY = /* glsl */ `
uniform vec3 uCam, uCamX, uCamY, uCamZ;
/** x focal length, y aspect, zw lens shift */
uniform vec4 uLens;
vec3 ray(vec2 uv) {
  vec2 s = uv * 2.0 - 1.0;
  return normalize(uCamZ * uLens.x + uCamX * (s.x * uLens.y - uLens.z) + uCamY * (s.y - uLens.w));
}
`;

const HEAD = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
`;

/** Coarse cone march: how far each tile may skip before anything can be hit. */
export const CONE_FRAGMENT = /* glsl */ `${HEAD}
out vec4 outColor;
uniform vec2 uSize;
${RAY}${FIGURE}
void main() {
  vec3 rd = ray(vUv);
  float spread = 2.4 / (uLens.x * uSize.y);
  float t = 1.0;
  float hit = 0.0;
  for (int i = 0; i < 40; i++) {
    vec3 p = uCam + rd * t;
    float d = map(p) * 0.92;
    float r = spread * t;
    if (d < r) { hit = 1.0; break; }
    t += max(d - r * 0.6, 0.004);
    if (t > 7.0) break;
  }
  outColor = vec4(t - spread * t * 1.2, hit, 0.0, 1.0);
}
`;

/**
 * G-buffer. 0: world normal, ray length. 1: contour field, light, crease, id.
 * The contour field is the angular distance to the nearest form in front of
 * the hit. It is continuous up to the silhouette, so the ink pass can cut
 * smooth full resolution outlines from a low resolution march.
 */
export const MARCH_FRAGMENT = /* glsl */ `${HEAD}
layout(location = 0) out vec4 outSurface;
layout(location = 1) out vec4 outLight;
uniform sampler2D tCone;
uniform vec3 uLight;
uniform float uPixel;
${RAY}${FIGURE}
vec3 normalAt(vec3 p, float e) {
  vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}
float shade(vec3 p, float start, float reach, float k) {
  float res = 1.0, t = start, ph = 1e10;
  for (int i = 0; i < 13; i++) {
    float h = map(p + uLight * t);
    float y = h * h / (2.0 * ph);
    float d = sqrt(max(h * h - y * y, 0.0));
    res = min(res, k * d / max(0.01, t - y));
    ph = h;
    t += clamp(h, 0.014, 0.3);
    if (h < 0.0015 || t > reach) { if (h < 0.0015) res = 0.0; break; }
  }
  return clamp(res, 0.0, 1.0);
}
void main() {
  vec3 rd = ray(vUv);
  ivec2 cell = ivec2(vUv * vec2(textureSize(tCone, 0)));
  vec4 cone = texelFetch(tCone, cell, 0);
  float t = cone.x;
  float pass = 0.2;
  bool hit = false;
  float ph = 1e10;
  if (cone.y > 0.5) {
    for (int i = 0; i < 72; i++) {
      float d = map(uCam + rd * t);
      if (d < uPixel * t * 0.35) { hit = true; break; }
      if (d > ph) pass = min(pass, ph / t);
      ph = d;
      t += d * 0.86;
      if (t > 7.0) break;
    }
  }
  if (hit) {
    vec3 p = uCam + rd * t;
    vec3 n = normalAt(p, 0.0016);
    int id = identify(p);
    float crease = clamp((map(p + n * 0.022) / 0.022) * 0.5 + (map(p + n * 0.07) / 0.07) * 0.5, 0.0, 1.0);
    float nl = dot(n, uLight);
    float s = nl > -0.04 ? shade(p + n * 0.006, 0.02, 1.1, 14.0) : 0.0;
    outSurface = vec4(n, t);
    outLight = vec4(pass, s, crease, float(id));
    return;
  }
  outSurface = vec4(0.0, 0.0, 0.0, 40.0);
  outLight = vec4(pass, 1.0, 1.0, 0.0);
  if (rd.y < -0.002) {
    float g = -uCam.y / rd.y;
    vec3 p = uCam + rd * g;
    outSurface.w = min(g, 40.0);
    outLight.w = float(ID_FLOOR);
    // Only rays that come near the lifter can be blocked.
    vec3 c = vec3(0.0, uGrip.y * 0.5 + 0.45, 0.0) - p;
    if (length(c - uLight * dot(c, uLight)) < 1.35) outLight.y = shade(p, 0.004, 3.0, 22.0);
  }
}
`;

import { BODY } from './body.glsl';

const HEADER = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
uniform vec3 uCam, uCamX, uCamY, uCamZ;
/** x focal length, y aspect, zw lens shift */
uniform vec4 uLens;
vec3 ray(vec2 uv) {
  vec2 s = uv * 2.0 - 1.0;
  return normalize(uCamZ * uLens.x + uCamX * (s.x * uLens.y - uLens.z) + uCamY * (s.y - uLens.w));
}
`;

/** Beyond this nothing but ground and sky is left. */
const FAR = '9.0';

/**
 * Coarse cone march: how far each tile may skip before anything can be hit,
 * or FAR. Tiles that two panels share keep the smaller value (MIN blending).
 */
export const CONE_FRAGMENT = /* glsl */ `${HEADER}
out vec4 outColor;
uniform vec2 uSize;
${BODY}
void main() {
  vec3 rd = ray(vUv);
  float spread = 2.4 / (uLens.x * uSize.y);
  float t = 1.0;
  bool hit = false;
  for (int i = 0; i < 44 && t < ${FAR}; i++) {
    float d = map(uCam + rd * t) * 0.92;
    float r = spread * t;
    if (d < r) { hit = true; break; }
    t += max(d - r * 0.6, 0.004);
  }
  outColor = vec4(hit || t < ${FAR} ? t - spread * t * 1.2 : ${FAR} + 1.0);
}
`;

/**
 * G-buffer. 0: world normal, ray length. 1: contour field, light, crease, id.
 * The contour field is the angular distance to the nearest form in front of
 * the hit. It is continuous up to the silhouette, so the ink pass can cut
 * smooth full resolution outlines from a low resolution march.
 */
export const MARCH_FRAGMENT = /* glsl */ `${HEADER}
layout(location = 0) out vec4 outSurface;
layout(location = 1) out vec4 outLight;
uniform sampler2D tCone;
uniform vec3 uLight;
/** The lamp behind the doorway, if there is one */
uniform vec3 uDoor;
uniform float uPixel;
${BODY}
vec3 normalAt(vec3 p, float e) {
  vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}
float shade(vec3 p, vec3 to, float start, float reach, float k) {
  float res = 1.0, t = start, ph = 1e10;
  for (int i = 0; i < 16; i++) {
    float h = map(p + to * t);
    float y = h * h / (2.0 * ph);
    float d = sqrt(max(h * h - y * y, 0.0));
    res = min(res, k * d / max(0.01, t - y));
    // Far away the distance may come from the box around him and jump, which must not count as a near miss.
    ph = h > 0.3 ? 1e10 : h;
    t += clamp(h, 0.014, 0.3);
    if (h < 0.0015 || t > reach) { if (h < 0.0015) res = 0.0; break; }
  }
  return clamp(res, 0.0, 1.0);
}
void main() {
  vec3 rd = ray(vUv);
  float t = texelFetch(tCone, ivec2(vUv * vec2(textureSize(tCone, 0))), 0).x;
  float pass = 0.2;
  bool hit = false;
  float ph = 1e10;
  for (int i = 0; i < 72 && t < ${FAR}; i++) {
    float d = map(uCam + rd * t);
    if (d < uPixel * t * 0.35) { hit = true; break; }
    if (d > ph) pass = min(pass, ph / t);
    ph = d;
    t += d * 0.86;
  }
  if (hit) {
    vec3 p = uCam + rd * t;
    vec3 n = normalAt(p, 0.0016);
    float crease = clamp((map(p + n * 0.022) / 0.022) * 0.5 + (map(p + n * 0.07) / 0.07) * 0.5, 0.0, 1.0);
    float s = dot(n, uLight) > -0.04 ? shade(p + n * 0.006, uLight, 0.02, 1.1, 14.0) : 0.0;
    outSurface = vec4(n, t);
    outLight = vec4(pass, s, crease, identify(p));
    return;
  }
  outSurface = vec4(0.0, 0.0, 0.0, 40.0);
  outLight = vec4(pass, 1.0, 1.0, 0.0);
  if (rd.y < -0.002) {
    float g = -uCam.y / rd.y;
    vec3 p = uCam + rd * g;
    outSurface.w = min(g, 40.0);
    outLight.w = float(GROUND);
    // In the room the floor is lit through the doorway.
    vec3 to = uBar.z > 1.5 ? normalize(uDoor - p) : uLight;
    // Only light that passes near him can be blocked; in the room it also has to come through the door.
    vec3 c = vec3(0.0, uHip.y * 0.7 + 0.3, uHip.z) - p;
    bool near = length(c - to * dot(c, to)) < 1.7;
    if (near && uBar.z > 1.5) {
      vec3 r = roomSpace(p), hall = roomSpace(uDoor);
      near = r.z < 2.6 && abs(mix(r.x, hall.x, r.z / (r.z - hall.z))) < uBar.y + 0.06;
    }
    if (near) outLight.y = shade(p, to, 0.004, 4.0, 22.0);
  }
}
`;

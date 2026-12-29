import { MEET_GLSL } from '../../meet';
import { LIT } from '../opening/shaders';

export const FACET_VERTEX = /* glsl */ `
in float tone;
in vec3 fold, rest;
out vec3 vWorld, vFold, vRest;
flat out float vTone;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vFold = fold;
  vRest = rest;
  vTone = tone;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** The lamp throws one hard circle; outside of it there is next to nothing. */
const ROOM = /* glsl */ `
uniform float uOn;
uniform vec4 uCircle; // centre on the floor, radius
float inCircle(vec3 at) {
  vec3 floorPoint = at - uLamp * (at.y / uLamp.y);
  float d = length(floorPoint.xz - uCircle.xy);
  return 1.0 - smoothstep(uCircle.z - 0.018, uCircle.z + 0.018, d);
}
`;

export const FACET_FRAGMENT = /* glsl */ `
${LIT}
${ROOM}
in vec3 vWorld, vFold, vRest;
flat in float vTone;
const vec3 TONES[8] = vec3[8](
  vec3(0.640, 0.300, 0.085), vec3(0.036, 0.022, 0.016), vec3(0.830, 0.690, 0.480), vec3(0.230, 0.092, 0.030),
  vec3(0.930, 0.900, 0.840), vec3(1.0, 0.0137, 0.0467), vec3(0.006, 0.006, 0.007), vec3(0.36, 0.33, 0.29));
void main() {
  vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 base = TONES[int(vTone + 0.5)];
  // Along a fold the paper is worn a little lighter.
  vec3 w = fwidth(vFold);
  vec3 near = smoothstep(vec3(0.0), w * 1.4, vFold);
  float worn = 1.0 - min(near.x, min(near.y, near.z));
  base = mix(base, base * 1.22 + 0.012, worn * 0.55);
  base *= fibres(vWorld.xy * 120.0 + vWorld.z * 60.0);
  // Toes: two cuts in each white paw.
  if (vTone > 1.5 && vTone < 2.5 && vRest.y < 0.16 && vRest.z > 0.36) {
    float middle = abs(vRest.x) < 0.31 ? 0.175 : 0.45;
    float cut = abs(abs(abs(vRest.x) - middle) - 0.034);
    base *= mix(0.10, 1.0, smoothstep(0.005, 0.009, cut));
  }
  float facing = max(dot(normal, uLamp), 0.0);
  float shade = facing > 0.0 ? lit(vWorld, normal) : 0.0;
  float direct = facing * shade;
  float sky = 0.5 + 0.5 * normal.y;
  // The bright floor throws warm light back up; a cool rim keeps his back off the black.
  vec3 bounce = vec3(0.17, 0.145, 0.115) * (1.0 - sky) * (1.0 - smoothstep(0.0, 1.9, vWorld.y) * 0.6) + vec3(0.055, 0.058, 0.066) * sky;
  if (vTone > 3.5 && vTone < 5.5) bounce *= 2.6; // thin paper: the light comes through
  float rim = pow(1.0 - max(dot(normal, normalize(cameraPosition - vWorld)), 0.0), 3.0);
  vec3 color = base * (direct * 1.55 + bounce) + base * rim * 0.10 + rim * 0.012;
  // Nose and muzzle are a little wet.
  float wet = 1.0 - smoothstep(0.02, 0.10, base.r);
  color += wet * shade * 0.075 * pow(max(dot(normal, normalize(uLamp + normalize(cameraPosition - vWorld))), 0.0), 14.0);
  outColor = vec4(color * uOn, 1.0);
}
`;

export const EYE_VERTEX = /* glsl */ `
out vec3 vWorld, vLocal, vOut;
flat out float vSide;
void main() {
  vSide = sign(determinant(mat3(modelMatrix)));
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vLocal = position;
  vOut = normalize(mat3(modelMatrix) * position);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** A dark, wet eye: brown ring, wide pupil, two hard lights, and a lid that comes down over it. */
export const EYE_FRAGMENT = /* glsl */ `
${LIT}
${ROOM}
uniform vec2 uGaze;
uniform float uLid, uSmile;
in vec3 vWorld, vLocal, vOut;
flat in float vSide;
void main() {
  vec3 n = normalize(vLocal);
  // Local x points to the outer corner of either eye; lights and gaze do not care.
  float side = vSide;
  vec2 seen = vec2(n.x * side, n.y);
  vec2 q = seen - uGaze * 0.30;
  float r = length(q);
  vec3 iris = mix(vec3(0.050, 0.017, 0.005), vec3(0.27, 0.10, 0.020), smoothstep(0.15, -0.55, q.y));
  vec3 color = mix(vec3(0.004), iris, smoothstep(0.47, 0.52, r));
  color = mix(color, vec3(0.006), smoothstep(0.70, 0.76, r));
  vec3 out3 = normalize(vOut);
  float facing = 0.4 + 0.6 * max(dot(out3, uLamp), 0.0);
  color *= facing * 1.5;
  color = mix(color, vec3(0.98), 1.0 - smoothstep(0.185, 0.205, length(seen - vec2(-0.25, 0.30))));
  color = mix(color, vec3(0.62), 1.0 - smoothstep(0.075, 0.095, length(seen - vec2(0.26, -0.27))));
  // The lids fall off toward the outer corner: that is what makes him look kind.
  float upper = mix(0.70, -0.50, uLid) - n.x * 0.16 - n.x * n.x * 0.42;
  float lower = mix(-0.80, -0.46, uSmile) - n.x * 0.05 + n.x * n.x * 0.36;
  float edge = min(upper - n.y, n.y - lower);
  vec3 lid = vec3(0.50, 0.225, 0.062) * (0.14 + 1.1 * max(dot(normalize(out3 + vec3(0.0, 0.35, 0.0)), uLamp), 0.0));
  color = mix(lid, color, smoothstep(-0.012, 0.012, edge));
  color = mix(color, vec3(0.008), 1.0 - smoothstep(0.03, 0.06, abs(edge + 0.03)));
  outColor = vec4(color * uOn, 1.0);
}
`;

export const FLOOR_FRAGMENT = /* glsl */ `
${LIT}
${ROOM}
in vec3 vWorld, vNormal2;
void main() {
  vec3 up = vec3(0.0, 1.0, 0.0);
  float circle = inCircle(vWorld);
  float d = length(vWorld.xz - uCircle.xy) / uCircle.z;
  vec3 paper = vec3(0.80, 0.755, 0.69) * fibres(vWorld.xz * 95.0);
  float shade = circle > 0.0 ? lit(vWorld, up) : 0.0;
  vec3 color = paper * (circle * (0.055 + shade * 1.02) * mix(1.0, 0.74, d * d) + exp(-max(d - 1.0, 0.0) * 4.5) * 0.010 * (1.0 - circle));
  outColor = vec4(color * uOn, 1.0);
}
`;

export const FINISH = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform vec4 uEyes; // both eyes on the screen
uniform vec2 uSize; // radius, how far the lids are open
uniform vec4 uBeam; // apex, then the left and right end of the pool
uniform float uBeamFoot, uAspect, uDark, uOn, uTime;
${MEET_GLSL}

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float glow(vec2 p) {
  float r = uSize.x;
  float open = 1.0 - smoothstep(uSize.y * r - 0.003, uSize.y * r + 0.003, abs(p.y));
  return meetDisc(p, r) * open;
}

void main() {
  vec2 p = (vUv - 0.5) * 2.0 * vec2(uAspect, 1.0);
  vec3 color = encode(texture(tScene, vUv).rgb);
  // The light on its way down, as flat and hard as cut paper.
  float t = (uBeam.y - p.y) / (uBeam.y - uBeamFoot);
  float left = mix(uBeam.x, uBeam.z, t), right = mix(uBeam.x, uBeam.w, t);
  float beam = step(0.0, t) * step(t, 1.0) * smoothstep(-0.002, 0.002, p.x - left) * smoothstep(-0.002, 0.002, right - p.x);
  color += vec3(0.040, 0.037, 0.032) * beam * uOn * (1.0 - 0.55 * t);
  if (uDark > 0.0) color = mix(color, vec3(0.96), max(glow(p - uEyes.xy), glow(p - uEyes.zw)) * uDark);
  color += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.016;
  outColor = vec4(color, 1.0);
}
`;

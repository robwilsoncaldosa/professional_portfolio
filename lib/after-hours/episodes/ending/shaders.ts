import { MEET_GLSL } from '../../meet';
import { LIT } from '../opening/shaders';

/** Where the joints take a point. Three fills these in for any mesh with a skeleton. */
const JOINTS = /* glsl */ `
in vec4 skinIndex, skinWeight;
uniform mat4 bindMatrix, bindMatrixInverse;
uniform highp sampler2D boneTexture;
mat4 joint(float i) {
  int size = textureSize(boneTexture, 0).x, j = int(i + 0.5) * 4, x = j % size, y = j / size;
  return mat4(texelFetch(boneTexture, ivec2(x, y), 0), texelFetch(boneTexture, ivec2(x + 1, y), 0), texelFetch(boneTexture, ivec2(x + 2, y), 0), texelFetch(boneTexture, ivec2(x + 3, y), 0));
}
mat4 bent() {
  return bindMatrixInverse * (joint(skinIndex.x) * skinWeight.x + joint(skinIndex.y) * skinWeight.y + joint(skinIndex.z) * skinWeight.z + joint(skinIndex.w) * skinWeight.w) * bindMatrix;
}
`;

/** The model frowns. This flattens the brow and opens his eyes to the light. */
const KIND = /* glsl */ `
float brow(vec3 p) { vec3 d = (vec3(abs(p.x), p.yz) - vec3(0.038, 0.750, 0.232)) / vec3(0.036, 0.018, 0.034); return exp(-dot(d, d)); }
vec3 relaxed(vec3 p) { return p + brow(p) * vec3(0.0, 0.0045, -0.0055); }
vec3 friendly(vec3 n, vec3 p) { return normalize(mix(n, normalize(vec3(p.x * 5.0, 0.62, 1.0)), brow(p) * 0.75)); }
`;

export const COAT_VERTEX = /* glsl */ `
${JOINTS}
${KIND}
in vec2 uv;
out vec3 vWorld, vNormal2;
out vec2 vUv;
out float vOpen;
void main() {
  mat4 at = modelMatrix * bent();
  vec4 world = at * vec4(relaxed(position), 1.0);
  vWorld = world.xyz;
  vNormal2 = mat3(at) * friendly(normalize(normal), position);
  vOpen = brow(position - vec3(0.0, -0.016, 0.0)) * 0.75;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const SKIN_VERTEX = /* glsl */ `
${JOINTS}
in vec4 color;
out vec3 vWorld, vNormal2, vColor;
void main() {
  mat4 at = modelMatrix * bent();
  vec4 world = at * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal2 = mat3(at) * normal;
  vColor = color.rgb;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const SKIN_DEPTH_VERTEX = /* glsl */ `
${JOINTS}
void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * bent() * vec4(position, 1.0); }
`;

/** For what has no joints of its own: the eyes and the letter. */
export const STIFF_VERTEX = /* glsl */ `
in vec4 color;
out vec3 vWorld, vNormal2, vColor, vLocal, vRound;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vRound = mat3(modelMatrix) * position;
  vWorld = world.xyz;
  vNormal2 = mat3(modelMatrix) * normal;
  vColor = color.rgb;
  vLocal = position;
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
/** The bright floor throws warm light back up; from above comes a little cool light. */
vec3 around(vec3 normal, float height) {
  float sky = 0.5 + 0.5 * normal.y;
  return vec3(0.30, 0.24, 0.175) * (1.0 - sky) * (1.0 - smoothstep(0.0, 1.9, height) * 0.62) + vec3(0.085, 0.088, 0.098) * sky;
}
/** Bright parts lean over instead of burning out. */
vec3 soft(vec3 c) { return c / (1.0 + max(c - 0.55, 0.0) * 0.9); }
`;

/** The colour of his hair out of the picture: gold, without the orange. */
const GOLD = /* glsl */ `
uniform sampler2D tCoat;
vec3 gold(vec2 uv) {
  vec3 c = texture(tCoat, uv).rgb;
  float grey = dot(c, vec3(0.30, 0.56, 0.14));
  return mix(vec3(grey), c, 0.90) * vec3(0.94, 0.93, 1.06);
}
`;

/** How long his hair is at a point of the sitting model, in metres, and which way it lies. */
const HAIR = /* glsl */ `
float hair(vec3 p) {
  float head = smoothstep(0.585, 0.63, p.y), face = head * smoothstep(0.10, 0.22, p.z) * smoothstep(0.105, 0.075, abs(p.x));
  float size = mix(0.015, 0.010, head);
  size = mix(size, 0.023, (1.0 - head) * smoothstep(0.30, 0.48, p.y) * smoothstep(0.02, 0.14, p.z)); // the chest
  size = mix(size, 0.030, smoothstep(0.14, 0.26, p.x) * smoothstep(0.24, 0.16, p.y)); // the tail
  size = mix(size, 0.0058, face);
  size *= smoothstep(0.020, 0.044, length(vec3(abs(p.x), p.yz) - vec3(0.045, 0.723, 0.234))); // the eyes
  size *= smoothstep(0.045, 0.080, length(p - vec3(0.0, 0.672, 0.345))); // the nose
  return size * mix(0.32, 1.0, smoothstep(0.015, 0.10, p.y)); // the paws
}
vec3 combed(vec3 p, vec3 n) {
  float head = smoothstep(0.585, 0.63, p.y), face = head * smoothstep(0.06, 0.2, p.z);
  vec3 way = mix(vec3(0.0, -1.0, -0.18), vec3(p.x * 5.0, 0.25, -1.0), face);
  way = mix(way, vec3(1.0, -0.25, 0.1), smoothstep(0.14, 0.26, p.x) * smoothstep(0.24, 0.16, p.y));
  way -= n * dot(way, n);
  return way / max(length(way), 0.25);
}
`;

/**
 * His fur: the coat drawn again and again, each time a little further out and with less of it left.
 * The light is worked out for each corner, so a layer costs next to nothing.
 */
export const FUR_VERTEX = /* glsl */ `
precision highp sampler2D;
${JOINTS}
${KIND}
${HAIR}
uniform vec3 cameraPosition, uLamp;
uniform vec4 uCircle;
uniform sampler2D tShadow;
uniform mat4 uShadow;
uniform float uTexel;
in vec2 uv;
out vec2 vUv;
out float vUp;
out vec3 vDirect, vAround;
void main() {
  float up = (float(gl_InstanceID) + 1.0) / float(LAYERS), most = hair(position);
  vec3 p = relaxed(position), n = friendly(normalize(normal), position), way = combed(position, n);
  mat4 at = modelMatrix * bent();
  vec4 root = at * vec4(p, 1.0);
  vec4 world = at * vec4(p + (n * up * (0.62 - 0.22 * up) + way * up * (0.9 + 0.8 * up)) * most, 1.0);
  vec3 normal2 = normalize(mat3(at) * n), hang = normalize(mat3(at) * (n * (1.0 - up * 0.7) + way * (0.35 + up)));
  vec4 q = uShadow * vec4(root.xyz + normal2 * 0.03, 1.0);
  vec3 s = q.xyz * 0.5 + 0.5;
  float shade = 0.0;
  for (int i = 0; i < 5; i++) {
    float a = float(i) * 2.399963, r = sqrt(float(i) / 5.0) * 7.0 * uTexel;
    shade += step(s.z - 0.0012, textureLod(tShadow, s.xy + vec2(cos(a), sin(a)) * r, 0.0).r) * 0.2;
  }
  vec3 onFloor = world.xyz - uLamp * (world.y / uLamp.y);
  shade = mix(shade, 1.0, brow(position - vec3(0.0, -0.016, 0.0)) * 0.75);
  shade *= 1.0 - smoothstep(uCircle.z - 0.03, uCircle.z + 0.03, length(onFloor.xz - uCircle.xy));
  vec3 view = normalize(cameraPosition - world.xyz);
  float facing = dot(normal2, uLamp), sky = 0.5 + 0.5 * normal2.y;
  float edge = pow(1.0 - max(dot(normal2, view), 0.0), 3.0);
  // A hair shines along its whole length, across the light.
  float along = dot(hang, normalize(uLamp + view));
  float shine = pow(max(1.0 - along * along, 0.0), 14.0) * max(facing + 0.25, 0.0);
  float wrapped = max((facing + 0.38) / 1.38, 0.0);
  vDirect = wrapped * mix(vec3(0.15, 0.075, 0.032), vec3(1.0), shade) * 1.46 + shade * (shine * 0.42 + edge * max(0.4 + facing, 0.0) * 0.9);
  vAround = vec3(0.30, 0.24, 0.175) * (1.0 - sky) * (1.0 - smoothstep(0.0, 1.9, world.y) * 0.62) + vec3(0.085, 0.088, 0.098) * sky + edge * 0.10;
  vUp = most > 0.0008 ? up : 9.0;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const FUR_FRAGMENT = /* glsl */ `
${GOLD}
uniform float uOn;
in vec2 vUv;
in float vUp;
in vec3 vDirect, vAround;
layout(location = 0) out vec4 outColor;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  if (vUp > 1.01) discard;
  // Every pixel sits at a slightly different height, which hides where one layer ends.
  float up = vUp + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * 1.3 / float(LAYERS);
  // Locks, and the hairs in them.
  float lock = noise(vUv * 330.0), strand = noise(vUv * 860.0 + 7.0);
  float tall = lock * 0.45 + strand * 0.55;
  float there = smoothstep(up * 0.72 + 0.08, up * 0.72 + 0.26, tall) * (1.0 - 0.45 * up);
  if (there < 0.02) discard;
  vec3 base = gold(vUv);
  // Skin that shows through has no hair on it.
  there *= smoothstep(0.012, 0.05, base.r);
  // Dark at the root, pale at the tip.
  base = mix(base * 0.66, mix(base, vec3(0.80, 0.56, 0.29), 0.10) * 1.10, smoothstep(0.0, 0.85, up)) * (0.80 + 0.40 * strand);
  vec3 color = base * (vDirect + vAround);
  color = color / (1.0 + max(color - 0.55, 0.0) * 0.9);
  outColor = vec4(color * uOn, there);
}
`;

export const COAT_FRAGMENT = /* glsl */ `
${LIT}
${ROOM}
${GOLD}
in vec3 vWorld, vNormal2;
in vec2 vUv;
in float vOpen;
float tall(vec2 uv) { return dot(texture(tCoat, uv).rgb, vec3(0.4, 0.45, 0.15)); }
void main() {
  vec3 base = gold(vUv);
  vec3 normal = normalize(vNormal2);
  vec3 view = normalize(cameraPosition - vWorld);
  #ifdef FINE
  // The painted strands stand up a little: light catches them from the side.
  vec3 px = dFdx(vWorld), py = dFdy(vWorld);
  vec3 r1 = cross(py, normal), r2 = cross(normal, px);
  float det = dot(px, r1), here = tall(vUv);
  vec3 slope = sign(det) * ((tall(vUv + dFdx(vUv)) - here) * r1 + (tall(vUv + dFdy(vUv)) - here) * r2);
  normal = normalize(abs(det) * normal - slope * mix(0.022, 0.004, smoothstep(0.30, 0.62, here))); // less on his pale muzzle
  #endif
  // Light goes a little way into fur, and comes out warmer.
  float facing = dot(normal, uLamp);
  float wrapped = max((facing + 0.30) / 1.30, 0.0);
  float shade = wrapped > 0.0 ? mix(lit(vWorld + normal * 0.012, normal), 1.0, vOpen) : 0.0;
  float inside = inCircle(vWorld);
  vec3 direct = wrapped * mix(vec3(0.16, 0.075, 0.03), vec3(1.0), shade) * inside;
  float edge = pow(1.0 - max(dot(normal, view), 0.0), 3.0);
  vec3 color = base * (direct * 1.42 + around(normal, vWorld.y));
  // Along his outline the hair is thin and glows.
  color += base * edge * (0.16 + 0.75 * shade * inside * max(0.35 + facing, 0.0)) + edge * vec3(0.010, 0.011, 0.014);
  vec3 half2 = normalize(uLamp + view);
  color += base * pow(max(dot(normal, half2), 0.0), 16.0) * 0.16 * shade * inside;
  outColor = vec4(soft(color) * uOn, 1.0);
}
`;

/** Nose, lips, tongue, teeth: smooth and a little wet. */
export const SKIN_FRAGMENT = /* glsl */ `
${LIT}
${ROOM}
in vec3 vWorld, vNormal2, vColor;
void main() {
  vec3 normal = normalize(vNormal2), view = normalize(cameraPosition - vWorld);
  float facing = max(dot(normal, uLamp), 0.0);
  float shade = facing > 0.0 ? lit(vWorld, normal) : 0.0;
  vec3 half2 = normalize(uLamp + view);
  vec3 color = vColor * (max((dot(normal, uLamp) + 0.2) / 1.2, 0.0) * mix(0.12, 1.3, shade) + around(normal, vWorld.y));
  color += pow(max(dot(normal, half2), 0.0), 40.0) * 0.34 * (0.25 + 0.75 * shade);
  color += pow(max(dot(normal, normalize(vec3(0.35, 0.5, 0.8) + view)), 0.0), 26.0) * 0.035;
  outColor = vec4(soft(color) * uOn, 1.0);
}
`;

/** A dark, wet eye with the lamp in it, and a lid that comes down over it. */
export const EYE_FRAGMENT = /* glsl */ `
${LIT}
${ROOM}
uniform float uLid;
in vec3 vWorld, vRound, vLocal;
void main() {
  vec3 normal = normalize(vRound), view = normalize(cameraPosition - vWorld);
  vec3 q = vLocal / 0.0145;
  // Brown around a wide pupil; the light that falls in from above comes out below.
  float r = length(q.xy);
  vec3 color = mix(vec3(0.030, 0.010, 0.003), vec3(0.105, 0.036, 0.009), smoothstep(0.25, -0.6, q.y));
  color = mix(vec3(0.003, 0.002, 0.002), color, smoothstep(0.48, 0.66, r));
  color = mix(color, vec3(0.010, 0.005, 0.003), smoothstep(0.66, 0.80, r));
  color *= 0.5 + 0.8 * max(dot(normal, uLamp), 0.0);
  vec3 mirror = reflect(-view, normal);
  color += smoothstep(0.90, 0.935, dot(mirror, normalize(vec3(-0.36, 0.72, 0.60)))) * vec3(0.96, 0.93, 0.88);
  color += smoothstep(0.93, 1.0, dot(mirror, normalize(vec3(0.34, -0.62, 0.70)))) * vec3(0.045, 0.032, 0.022);
  float line = mix(1.15, -0.72, uLid) - q.x * q.x * 0.25;
  vec3 lid = vec3(0.17, 0.070, 0.026) * (0.35 + 1.0 * max(dot(normal, uLamp), 0.0));
  color = mix(color, lid, smoothstep(-0.05, 0.05, q.y - line));
  outColor = vec4(color * uOn, 1.0);
}
`;

export const LETTER_FRAGMENT = /* glsl */ `
${LIT}
${ROOM}
in vec3 vWorld, vNormal2, vColor, vLocal;
void main() {
  vec3 normal = normalize(vNormal2);
  if (!gl_FrontFacing) normal = -normal;
  float facing = max(dot(normal, uLamp), 0.0);
  float shade = facing > 0.0 ? lit(vWorld, normal) : 0.0;
  // Thin paper: the light comes through.
  vec3 color = vColor * fibres(vLocal.xy * 1400.0) * (facing * shade * 1.12 + around(normal, vWorld.y) * 1.7);
  outColor = vec4(soft(color) * uOn, 1.0);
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
  color += vec3(0.040, 0.037, 0.032) * beam * uOn * (1.0 - 0.55 * t) * smoothstep(1.0, 0.72, t);
  if (uDark > 0.0) color = mix(color, vec3(0.96), max(glow(p - uEyes.xy), glow(p - uEyes.zw)) * uDark);
  color += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.016;
  outColor = vec4(color, 1.0);
}
`;

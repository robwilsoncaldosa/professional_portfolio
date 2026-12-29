import { GLSL3, RawShaderMaterial, type IUniform } from 'three';
import { MEET, MEET_GLSL } from '../../meet';

const VARY = /* glsl */ `
uniform float uTurn, uMiddle, uShove, uPush, uPupils;
uniform vec2 uLook;
in vec4 sheet;
in float side;
const float INRADIUS = 44.73;

/** Puts a point of a strip on its side of the reel, in face units. */
vec3 onReel(vec3 p, out float angle) {
  p.xy += uLook * sheet.z;
  p.z -= sheet.z * (1.0 - uPupils) * 60.0; // from then on the last pass draws them
  angle = (side - uTurn) * 1.2566371;
  float y = p.y - uMiddle, z = p.z + INRADIUS;
  float c = cos(angle), s = sin(angle);
  return vec3(p.x + uShove, y * c + z * s + uMiddle, z * c - y * s - INRADIUS + uPush);
}
`;

const CLIP = /* glsl */ `if (abs(vReel.y - uMiddle) > 31.9) discard;`;

const VERTEX_HEAD = /* glsl */ `
precision highp float;
in vec3 position, normal;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
`;
const FRAGMENT_HEAD = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform vec3 cameraPosition;
`;
/** Raw, so that there is one shader for all shapes, which can be made ready ahead. */
export const paperMaterial = (vertex: string, fragment: string, uniforms: Record<string, IUniform>, shadowTaps: number) =>
  new RawShaderMaterial({ glslVersion: GLSL3, defines: { SHADOW_TAPS: shadowTaps }, vertexShader: VERTEX_HEAD + vertex, fragmentShader: FRAGMENT_HEAD + fragment, uniforms });

export const STRIP_VERTEX = /* glsl */ `
${VARY}
out vec3 vWorld, vNormal2, vReel, vFlat;
flat out vec4 vSheet;
void main() {
  float angle;
  vec3 g = onReel(position, angle);
  float c = cos(angle), s = sin(angle);
  vNormal2 = vec3(normal.x, normal.y * c + normal.z * s, normal.z * c - normal.y * s);
  vReel = g;
  vFlat = position;
  vSheet = sheet;
  vec4 world = modelMatrix * vec4(g, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const STRIP_DEPTH_VERTEX = /* glsl */ `
${VARY}
out vec3 vReel;
void main() {
  float angle;
  vReel = onReel(position, angle);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vReel, 1.0);
}
`;

export const STRIP_DEPTH_FRAGMENT = /* glsl */ `
uniform float uMiddle;
in vec3 vReel;
out vec4 outColor;
void main() { ${CLIP} outColor = vec4(1.0); }
`;

export const PLAIN_DEPTH_VERTEX = /* glsl */ `void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
export const PLAIN_DEPTH_FRAGMENT = /* glsl */ `out vec4 outColor; void main() { outColor = vec4(1.0); }`;

/** Paper under one lamp: fibres, the lamp's fall-off, and a shadow that softens with its length. */
export const LIT = /* glsl */ `
uniform sampler2D tShadow;
uniform mat4 uShadow;
uniform vec3 uLamp, uPool;
uniform float uTexel;
layout(location = 0) out vec4 outColor;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Around 1. Long fibres one way, short ones the other. */
float fibres(vec2 p) {
  float n = noise(p * vec2(0.55, 1.9)) * 0.5 + noise(p * vec2(2.6, 1.1) + 7.0) * 0.3 + noise(p * 4.7) * 0.2;
  return 0.91 + 0.18 * n;
}
float lit(vec3 at, vec3 normal) {
  vec4 q = uShadow * vec4(at + normal * 0.004, 1.0);
  vec3 s = q.xyz * 0.5 + 0.5;
  if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float near = 0.0, count = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = turn + float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 6.0) * 9.0 * uTexel;
    float d = texture(tShadow, s.xy + vec2(cos(a), sin(a)) * r).r;
    if (d < s.z - 0.0008) { near += d; count += 1.0; }
  }
  if (count < 0.5) return 1.0;
  float spread = clamp((s.z - near / count) * 95.0, 0.7, 8.0) * uTexel;
  float open = 0.0;
  for (int i = 0; i < SHADOW_TAPS; i++) {
    float a = turn + float(i) * 2.399963, r = sqrt((float(i) + 0.5) / float(SHADOW_TAPS)) * spread;
    open += step(s.z - 0.0008, texture(tShadow, s.xy + vec2(cos(a), sin(a)) * r).r);
  }
  return open / float(SHADOW_TAPS);
}
vec3 light(vec3 base, vec3 at, vec3 normal, float gloss) {
  float facing = max(dot(normal, uLamp), 0.0);
  float shade = facing > 0.0 ? lit(at, normal) : 0.0;
  float pool = 1.0 / (1.0 + dot(at.xy - uPool.xy, at.xy - uPool.xy) * 0.32);
  float sheen = pow(max(dot(normal, normalize(uLamp + vec3(0.0, 0.0, 1.0))), 0.0), 22.0) * gloss;
  return base * (0.10 + 1.12 * facing * shade * pool) + sheen * shade * pool;
}
`;

export const STRIP_FRAGMENT = /* glsl */ `
${LIT}
uniform float uMiddle, uRed, uHit;
in vec3 vWorld, vNormal2, vReel, vFlat;
flat in vec4 vSheet;
const vec3 TONE[5] = vec3[5](vec3(0.0072, 0.0070, 0.0074), vec3(0.030, 0.0285, 0.0275), vec3(0.235, 0.212, 0.188), vec3(0.760, 0.715, 0.650), vec3(0.985, 0.960, 0.915));
void main() {
  ${CLIP}
  vec3 base = TONE[int(vSheet.x + 0.5)];
  base = mix(base, vec3(1.0, 0.0137, 0.0467), vSheet.y * uRed);
  base *= fibres(vFlat.xy * 0.9 + vSheet.w * 17.0);
  float dark = 1.0 - smoothstep(0.0, 0.05, base.g + base.r);
  vec3 color = light(base, vWorld, normalize(vNormal2), 0.010 + 0.007 * dark);
  outColor = vec4(color * (1.0 + 0.22 * uHit), 1.0);
}
`;

/** Black sheets: in front with the window cut into it, and behind each reel. They never turn negative: alpha 0. */
export const COVER_VERTEX = /* glsl */ `
out vec3 vWorld, vNormal2;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal2 = normal;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const COVER_FRAGMENT = /* glsl */ `
${LIT}
in vec3 vWorld, vNormal2;
void main() {
  vec3 base = vec3(0.0060, 0.0058, 0.0062) * fibres(vWorld.xy * 150.0);
  outColor = vec4(light(base, vWorld, normalize(vNormal2), 0.008), 0.0);
}
`;

/** The wall behind everything: the lit paper on which this scene ends. */
export const WALL_FRAGMENT = /* glsl */ `
${LIT}
uniform vec2 uSize;
in vec3 vWorld, vNormal2;
${MEET_GLSL}
void main() {
  vec2 p = (gl_FragCoord.xy / uSize - 0.5) * 2.0 * vec2(uSize.x / uSize.y, 1.0);
  outColor = vec4(pow(litPaper(p), vec3(2.2)) * mix(0.10, 1.0, lit(vWorld, vec3(0.0, 0.0, 1.0))), 1.0);
}
`;

export const finish = (taps: number) => /* glsl */ `
#define BLUR_TAPS ${taps}
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform vec4 uBlur[6];
uniform vec4 uDots;
uniform vec2 uNegative; // where its two edges are, 0 above the picture, 1 below it
uniform float uAspect, uKick, uTime, uDotsOn;
${MEET_GLSL}

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 uv = (vUv - 0.5) * (1.0 - 0.007 * uKick) + 0.5;
  vec2 p = (vUv - 0.5) * 2.0 * vec2(uAspect, 1.0);
  vec4 scene = texture(tScene, uv);
  // A rolling reel smears along its way, but never over its neighbours.
  for (int i = 0; i < 6; i++) {
    vec4 b = uBlur[i]; // bottom, top, length, unused
    if (b.z > 0.001 && uv.y > b.x && uv.y < b.y && scene.a > 0.5) {
      vec4 sum = vec4(0.0);
      float shift = hash(gl_FragCoord.xy + 3.7);
      for (int k = 0; k < BLUR_TAPS; k++) {
        float y = clamp(uv.y + ((float(k) + shift) / float(BLUR_TAPS) - 0.5) * b.z, b.x + 0.001, b.y - 0.001);
        vec4 s = texture(tScene, vec2(uv.x, y));
        sum += vec4(s.rgb, 1.0) * step(0.5, s.a);
      }
      scene.rgb = sum.rgb / max(1.0, sum.a);
    }
  }
  vec3 color = encode(scene.rgb);

  float grey = dot(color, vec3(0.30, 0.59, 0.11));
  float vivid = smoothstep(0.25, 0.5, color.r - color.g);
  vec3 turned = mix(vec3(0.95, 0.927, 0.898) * (1.0 - grey * 0.985) + 0.012, color, vivid);
  // The edge runs down the picture at the slant of the cut beside the title.
  float down = 0.5 - p.y * 0.38 + p.x * 0.10;
  float negative = smoothstep(-0.0015, 0.0015, uNegative.x * 1.5 - 0.25 - down) * smoothstep(-0.0015, 0.0015, down - uNegative.y * 1.5 + 0.25);
  color = mix(color, turned, negative * step(0.5, scene.a));

  if (uDotsOn > 0.0) {
    float ink = max(meetDisc(p - uDots.xy, uDots.z), meetDisc(p + uDots.xy, uDots.z));
    color = mix(color, vec3(0.035), ink * uDotsOn);
  }
  color += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.018;
  outColor = vec4(color, 1.0);
}
`;

export const DOTS = MEET.dots;

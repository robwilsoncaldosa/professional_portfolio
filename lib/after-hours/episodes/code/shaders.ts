import { COLOR, NOISE } from '../../glsl';
import { CODE, PICTURE } from './source';

/** Room geometry the shaders need to know about (metres). */
export const ROOM = {
  screen: { x: 0.02, y: 1.1, z: -0.42, width: 0.8, height: 0.45 },
  drawing: { x: -0.25, y: 1.68, z: -0.88, width: 0.36, height: 0.25 },
  lamp: [-1.36, 1.24, -0.46],
  desk: { y: 0.74, left: -1.55, right: 1.12, back: -0.8, front: 0.1 },
  window: { left: 0.1, right: 1.3, bottom: 1.42, top: 2.36 },
  door: { left: -2.72, right: -1.94, top: 2.06 },
  fan: [0.9, 1.04, -0.5],
  rob: { x: -0.3 },
} as const;

const f = (value: number) => value.toFixed(4);
const v3 = (x: number, y: number, z: number) => `vec3(${f(x)}, ${f(y)}, ${f(z)})`;
const v2 = (x: number, y: number) => `vec2(${f(x)}, ${f(y)})`;

/** Second buffer: view normal and log depth, which the edge pass reads. */
const GBUFFER = /* glsl */ `
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outShape;
void writeShape(vec3 normal, float depth) { outShape = vec4(normal, log2(max(depth, 0.01)) + 8.0); }
`;

export const SURFACE_VERTEX = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in vec3 color; in vec3 surface;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform float uBreath;
out vec3 vWorld, vNormal, vView, vColor, vSurface; out float vDepth;
void main() {
  vec4 world = modelMatrix * vec4(position + normal * surface.z * uBreath, 1.0);
  vWorld = world.xyz;
  vNormal = mat3(modelMatrix) * normal;
  vView = mat3(viewMatrix) * vNormal;
  vColor = color;
  vSurface = surface;
  vec4 view = viewMatrix * world;
  vDepth = -view.z;
  gl_Position = projectionMatrix * view;
}`;

/** Lamp, monitor, window, the hall, the visitor's light and whatever idea is loose in the room. Shadows are analytic: Rob is a capsule, the desk a slab. */
export const SURFACE_FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vWorld, vNormal, vView, vColor, vSurface; in float vDepth;
uniform vec3 cameraPosition;
uniform float uFlicker, uDim;
uniform vec4 uGlow; // where the idea is, how bright
uniform vec3 uGlowColour;
uniform vec4 uHand; // the visitor's light, how bright
uniform float uPerson; // an extra light on Rob's back
${GBUFFER}
const vec3 MAIN = ${v3(ROOM.screen.x, ROOM.screen.y, ROOM.screen.z)};
const vec3 LAMP = ${v3(ROOM.lamp[0], ROOM.lamp[1], ROOM.lamp[2])};
const vec3 AMBER = vec3(1.0, 0.6, 0.24);

float underDesk(vec3 p, vec3 light) {
  if (p.y > ${f(ROOM.desk.y - 0.005)}) return 1.0;
  float t = (${f(ROOM.desk.y)} - p.y) / (light.y - p.y);
  vec2 q = mix(p, light, t).xz;
  float x = smoothstep(-0.12, 0.12, min(q.x - ${f(ROOM.desk.left)}, ${f(ROOM.desk.right)} - q.x));
  float z = smoothstep(-0.12, 0.12, min(q.y - ${f(ROOM.desk.back)}, ${f(ROOM.desk.front)} - q.y));
  return 1.0 - x * z;
}
float pastRob(vec3 p, vec3 light) {
  vec3 a = vec3(${f(ROOM.rob.x)}, 0.55, 0.38), b = vec3(${f(ROOM.rob.x)}, 1.26, 0.27);
  vec3 u = light - p, v = b - a, w = p - a;
  float uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), uw = dot(u, w), vw = dot(v, w);
  float d = max(uu * vv - uv * uv, 1e-5);
  float s = clamp((uv * vw - vv * uw) / d, 0.0, 1.0);
  float t = clamp((uv * s + vw) / vv, 0.0, 1.0);
  float gap = length(w + u * s - v * t);
  return mix(1.0, smoothstep(0.07, 0.3, gap), smoothstep(0.06, 0.2, s));
}
float panel(vec3 n, vec3 centre, vec3 face, float wrap, float spread) {
  vec3 l = centre - vWorld;
  float d2 = dot(l, l);
  l /= sqrt(d2);
  return max((dot(n, l) + wrap) / (1.0 + wrap), 0.0) * smoothstep(-0.05, 0.75, dot(-l, face)) / (d2 + spread);
}
float bulb(vec3 n, vec3 at, float wrap, float spread) {
  vec3 l = at - vWorld;
  float d2 = dot(l, l);
  return max((dot(n, l / sqrt(d2)) + wrap) / (1.0 + wrap), 0.0) / (d2 + spread);
}
void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  float front = panel(n, MAIN, vec3(0.0, 0.0, 1.0), 0.12, 0.09) * underDesk(vWorld, MAIN) * pastRob(vWorld, MAIN);

  vec3 l = LAMP - vWorld;
  float d2 = dot(l, l);
  l /= sqrt(d2);
  float cone = smoothstep(0.28, 0.8, l.y);
  float lamp = max((dot(n, l) + 0.1) / 1.1, 0.0) * cone / (d2 + 0.03) * underDesk(vWorld, LAMP);
  // What leaves through the open top of the shade and washes up the wall.
  float up = max(dot(n, l), 0.0) * smoothstep(0.55, 0.95, -l.y) / (d2 + 0.12);

  vec3 toWindow = vec3(0.7, 1.85, -0.9) - vWorld;
  float night = max(dot(n, normalize(toWindow)) * 0.7 + 0.3, 0.0) / (1.0 + dot(toWindow, toWindow));

  vec3 light = AMBER * uFlicker * front * 0.72;
  light += vec3(1.0, 0.57, 0.21) * (lamp * 0.2 + up * 0.15);
  // The glow the monitor throws on the wall behind it.
  vec2 halo = (vWorld.xy - MAIN.xy) * vec2(0.8, 1.25);
  light += AMBER * 0.2 * exp(-dot(halo, halo) * 3.2) * step(vWorld.z, -0.7) * max(n.z, 0.0);
  light += vec3(0.1, 0.24, 0.3) * night * 0.3;
  // The hall spills over the floor through the doorway.
  vec2 spill = (vWorld.xz - ${v2((ROOM.door.left + ROOM.door.right) / 2, -0.9)}) * vec2(1.7, 0.75);
  light += vec3(1.0, 0.6, 0.27) * 0.34 * exp(-dot(spill, spill) * 1.6) * max(n.y, 0.0) * step(vWorld.y, 0.1);
  light += vec3(0.02, 0.0135, 0.0085) * (0.6 + 0.4 * n.y);
  // Just enough from behind the camera to model his back.
  vec3 door = vec3(-1.6, 2.1, 3.4) - vWorld;
  light += vec3(1.0, 0.64, 0.34) * max(dot(n, normalize(door)), 0.0) * mix(0.4, 1.5, step(0.65, vSurface.y)) / (1.5 + dot(door, door)) * step(-0.8, vWorld.z);
  light += vec3(1.0, 0.68, 0.38) * uPerson * max(dot(n, vec3(-0.28, 0.72, 0.635)) * 0.8 + 0.2, 0.0);
  light *= uDim;
  light += uGlowColour * uGlow.w * bulb(n, uGlow.xyz, 0.25, 0.3);
  light += vec3(1.0, 0.66, 0.36) * uHand.w * bulb(n, uHand.xyz, 0.1, 0.12);

  vec3 colour = vColor * light;
  // Contour light. Physically it is the same monitor; drawn stronger so the
  // silhouette still reads when one character is four centimetres wide.
  float graze = 1.0 - abs(dot(n, v));
  vec3 toMain = normalize(MAIN - vWorld);
  float behind = max(dot(-v, toMain) * 0.5 + 0.5, 0.0);
  float wrap = max(dot(n, toMain) + 0.45, 0.0) / 1.45;
  float falloff = 1.0 / (0.7 + dot(MAIN - vWorld, MAIN - vWorld));
  vec3 contour = mix(vec3(1.0, 0.62, 0.27), uGlowColour * 1.4, clamp(uGlow.w, 0.0, 0.7));
  colour += contour * vSurface.y * smoothstep(0.45, 0.95, graze) * wrap * behind * falloff * 1.35 * uFlicker;
  colour += vColor * vSurface.x * mix(uDim, 1.0, step(0.5, vSurface.x));
  // Alpha tells the cell pass who matters: 1 is a surface with its own text, 0.25 someone alive.
  outColor = vec4(colour, 0.25 * step(0.65, vSurface.y));
  writeShape(normalize(gl_FrontFacing ? vView : -vView), vDepth);
}`;

/**
 * An idea carries its own studio light, so it reads the same on the monitor
 * and in the room. Parts wait for the line of code that makes them.
 */
export const IDEA_FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vWorld, vNormal, vView, vColor, vSurface; in float vDepth;
uniform vec3 cameraPosition;
uniform float uMade, uHeat;
${GBUFFER}
void main() {
  if (vSurface.z > uMade) discard;
  vec3 n = normalize(gl_FrontFacing ? vView : -vView);
  float key = max((dot(n, normalize(vec3(-0.5, 0.62, 0.6))) + 0.12) / 1.12, 0.0);
  float fill = max(dot(n, normalize(vec3(0.86, 0.12, 0.3))), 0.0);
  vec3 colour = vColor * (vec3(1.0, 0.68, 0.36) * key * 0.62 + vec3(0.12, 0.5, 0.58) * fill * 0.3 + 0.03);
  float edge = pow(1.0 - abs(n.z), 2.5);
  colour += mix(vec3(1.0, 0.64, 0.3), vec3(0.2, 0.75, 0.85), smoothstep(0.0, 0.7, n.x)) * edge * vSurface.y * 0.3;
  colour += vColor * vSurface.x;
  // Fresh out of the monitor it is still hot.
  colour += vec3(1.0, 0.6, 0.25) * uHeat * (0.25 + edge);
  outColor = vec4(colour, 0.25);
  writeShape(n, vDepth);
}`;

/**
 * The ground an idea brings along: water or a road that runs out of the
 * monitor, passes under the idea and goes on past the camera.
 */
export const GROUND_VERTEX = /* glsl */ `
precision highp float;
in vec3 position; // x across -1..1, y along 0..1
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 uFrom, uTo;
uniform vec2 uWide;     // half width at the glass and at the idea
uniform float uScale, uSea, uSince;
out vec2 vAt, vStrip; out vec3 vView; out float vDepth, vCrest;
// The same water as swell() in ideas.ts.
float swell(vec2 q) {
  return 0.085 * sin(q.y * 2.3 - uSince * 1.7) + 0.05 * sin(q.x * 1.9 + q.y * 1.3 - uSince * 1.2) + 0.022 * sin(q.x * 4.6 - q.y * 3.4 + uSince * 2.1);
}
vec3 place(vec2 g, out vec2 at, out float crest) {
  vec3 way = uTo - uFrom;
  float k = g.y / 0.5;
  vec3 c = uFrom + way * k;
  c.y = mix(uFrom.y, uTo.y, smoothstep(0.0, 0.55, k)); // level well before the idea, so nothing sinks into it
  vec2 dir = normalize(way.xz);
  float wide = mix(uWide.x, uWide.y, smoothstep(0.0, 0.9, k));
  c.xz += vec2(-dir.y, dir.x) * g.x * wide;
  at = vec2(g.x * wide, (k - 1.0) * length(way)) / uScale;
  crest = uSea > 0.5 ? swell(at) : 0.0;
  c.y += crest * uScale * smoothstep(0.0, 0.7, k);
  return c;
}
void main() {
  vec2 ignore; float skip;
  vec3 world = place(position.xy, vAt, vCrest);
  vec3 a = place(position.xy + vec2(0.01, 0.0), ignore, skip) - world, b = place(position.xy + vec2(0.0, 0.005), ignore, skip) - world;
  vec3 normal = normalize(cross(b, a));
  vView = mat3(viewMatrix) * (normal.y < 0.0 ? -normal : normal);
  vStrip = position.xy;
  vec4 view = viewMatrix * vec4(world, 1.0);
  vDepth = -view.z;
  gl_Position = projectionMatrix * view;
}`;

export const GROUND_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vAt, vStrip; in vec3 vView; in float vDepth, vCrest;
uniform float uSea, uSince, uRun, uMade, uScale;
${NOISE}
${GBUFFER}
void main() {
  float grain = valueNoise(vAt * 5.0 + 7.0) * 0.6 + valueNoise(vAt * 13.0) * 0.4;
  // It runs out along its length, and frays at the sides.
  if (vStrip.y > uRun * 1.12 - grain * 0.12) discard;
  if (uMade < (uSea > 0.5 ? 2.0 : 8.0)) discard;
  vec3 n = normalize(gl_FrontFacing ? vView : -vView);
  vec3 colour;
  if (uSea > 0.5) {
    if (abs(vStrip.x) > 0.72 + grain * 0.4) discard;
    float up = smoothstep(-0.1, 0.13, vCrest);
    colour = mix(vec3(0.006, 0.05, 0.07), vec3(0.03, 0.27, 0.34), up);
    // Foam along the crests, and around the hull and floats.
    float thread = smoothstep(0.06, 0.0, abs(fract(vCrest * 13.0 + valueNoise(vAt * 2.4 + uSince * 0.3) * 0.9) - 0.5) - 0.02);
    colour += vec3(0.12, 0.5, 0.58) * thread * up;
    colour += vec3(0.6, 0.85, 0.85) * smoothstep(0.09, 0.15, vCrest) * step(0.56, valueNoise(vec2(vAt.x * 5.0, vAt.y * 16.0 - uSince * 0.8))) * 0.55;
    // Lamplight lies on the water in pieces.
    float spark = step(0.8, valueNoise(vec2(vAt.x * 9.0, vAt.y * 22.0 - uSince * 1.4)));
    colour += vec3(1.0, 0.58, 0.22) * spark * smoothstep(2.6, 0.0, length(vAt - vec2(-0.4, -0.6))) * 0.7;
    colour += vec3(0.1, 0.4, 0.46) * pow(1.0 - abs(n.z), 3.0) * 0.4;
  } else {
    float x = vStrip.x;
    if (abs(x) > 0.985 - grain * 0.03) discard;
    float run = vAt.y - uSince * 3.4;
    colour = vec3(0.035, 0.026, 0.02) * (0.7 + grain * 0.6);
    colour += vec3(1.0, 0.62, 0.26) * smoothstep(0.05, 0.03, abs(abs(x) - 0.86)) * 0.42;
    colour += vec3(1.0, 0.84, 0.58) * step(abs(x), 0.045) * step(fract(run * 0.62), 0.52) * 0.8;
    // Reflectors along the edge streak by.
    colour += vec3(0.16, 0.7, 0.8) * step(0.9, abs(x)) * step(fract(run * 0.8), 0.16);
    // The headlight on the asphalt in front.
    vec2 beam = (vAt - vec2(0.0, 1.35)) * vec2(1.7, 0.85);
    colour += vec3(1.0, 0.74, 0.42) * exp(-dot(beam, beam) * 1.5) * 0.4 * (0.6 + grain * 0.8) * step(6.0, uMade);
  }
  outColor = vec4(colour, 0.0);
  writeShape(n, vDepth);
}`;

/** Sets one line of code at `at` (in characters), crisp when large and averaged when small. */
const TYPESET = /* glsl */ `
const vec2 SLOT = vec2(1.0 / 16.0, 1.0 / 6.0);
const vec2 CODE = ${v2(CODE.columns, CODE.rows)}, PICTURE = ${v2(PICTURE.columns, PICTURE.rows)};
vec3 toned(float token) {
  if (token > 3.5) return vec3(0.34, 0.86, 0.92);
  if (token > 2.5) return vec3(1.0, 0.86, 0.62) * 1.15;
  if (token > 1.5) return vec3(1.0, 0.42, 0.1) * 1.05;
  return vec3(1.0, 0.68, 0.3);
}
float inkAt(sampler2D master, float glyph, vec2 at, vec2 dx, vec2 dy) {
  if (glyph < 0.5) return 0.0;
  vec2 origin = vec2(mod(glyph, 16.0), floor(glyph / 16.0));
  dx *= SLOT; dy *= SLOT;
  float ink = textureGrad(master, (origin + clamp(fract(at), 0.03, 0.97)) * SLOT, dx, dy).r;
  float soft = clamp(max(length(dx * vec2(864.0, 576.0)), length(dy * vec2(864.0, 576.0))) * 0.7, 0.04, 1.0);
  return mix(smoothstep(0.5 - soft * 0.5, 0.5 + soft * 0.5, ink), ink, smoothstep(0.5, 1.0, soft));
}
// Brighter than the screen can show turns to paper white, never to yellow.
vec3 limit(vec3 c) {
  float peak = max(max(c.r, max(c.g, c.b)), 1.0);
  return mix(vec3(1.0, 0.9, 0.7), c / peak, 1.0 / peak);
}
vec2 tokenAt(sampler2D text, vec2 cell) { return floor(texelFetch(text, ivec2(cell), 0).rg * 255.0 + 0.5); }
/** The lit glass: warm behind the code, night blue behind the picture. */
vec3 glass(vec2 at) {
  vec2 d = at - vec2(at.x < 0.5 ? 0.25 : 0.75, 0.5);
  float middle = exp(-dot(d, d) * 7.0);
  return at.x < 0.5 ? vec3(1.0, 0.5, 0.17) * (0.013 + 0.016 * middle) : vec3(0.2, 0.75, 0.9) * (0.006 + 0.016 * middle);
}
`;

export const PLANE_VERTEX = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in vec2 uv;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec2 vUv; out vec3 vView; out float vDepth;
void main() {
  vUv = uv;
  vView = mat3(viewMatrix) * mat3(modelMatrix) * normal;
  vec4 view = viewMatrix * modelMatrix * vec4(position, 1.0);
  vDepth = -view.z;
  gl_Position = projectionMatrix * view;
}`;

/** The monitor as a light source. Its characters are set later, in the page pass. */
export const SCREEN_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; in vec3 vView; in float vDepth;
uniform sampler2D tCode, tPicture;
uniform float uFlicker, uShown;
${GBUFFER}
${TYPESET}
void main() {
  vec2 at = vec2(vUv.x, 1.0 - vUv.y);
  vec3 colour = glass(at) * 4.0;
  if (at.x < 0.5) colour += toned(1.0) * step(0.5, tokenAt(tCode, floor(vec2(at.x * 2.0, at.y) * CODE)).x) * 0.3;
  else {
    vec4 cell = texelFetch(tPicture, ivec2(vec2(at.x * 2.0 - 1.0, at.y) * PICTURE), 0);
    colour += cell.rgb * step(0.5, cell.a) * 0.7 * uShown;
  }
  outColor = vec4(colour * uFlicker, 1.0);
  writeShape(normalize(vView), vDepth);
}`;

export const DRAWING_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; in vec3 vView; in float vDepth;
${GBUFFER}
void main() {
  outColor = vec4(vec3(0.05, 0.031, 0.017), 1.0);
  writeShape(normalize(vView), vDepth);
}`;

/** Cebu City at night: hills full of small lights, and low roofs in front of them. */
export const WINDOW_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; in vec3 vView; in float vDepth;
uniform float uTime;
${NOISE}
${GBUFFER}
float ridge(float x, float seed) { return valueNoise(vec2(x * 2.1 + seed, seed)) * 0.7 + valueNoise(vec2(x * 5.3 + seed, 4.0 + seed)) * 0.3; }
void main() {
  vec2 p = vec2(vUv.x * 1.28, vUv.y);
  vec3 colour = mix(vec3(0.02, 0.085, 0.105), vec3(0.003, 0.012, 0.02), smoothstep(0.42, 0.95, p.y));
  // A few stars, and the haze the city leaves over the hills.
  vec2 sky = floor(p * vec2(26.0, 24.0));
  colour += vec3(0.3, 0.75, 0.85) * step(0.955, hash21(sky + 4.0)) * step(0.62, p.y) * (0.35 + 0.65 * hash11(sky.x + sky.y * 3.0 + floor(uTime * 1.4 + sky.x)));

  float far = 0.46 + ridge(p.x, 3.0) * 0.26, near = 0.29 + ridge(p.x + 0.4, 9.0) * 0.22;
  for (int i = 0; i < 2; i++) {
    float top = i == 0 ? far : near;
    if (p.y > top) continue;
    colour = i == 0 ? vec3(0.004, 0.022, 0.03) : vec3(0.003, 0.012, 0.017);
    // Houses on the slope, closer together further down; some roads show as strings of light.
    vec2 cell = p * (i == 0 ? vec2(34.0, 44.0) : vec2(25.0, 32.0));
    float id = hash21(floor(cell) + float(i) * 40.0);
    float depth = smoothstep(top, top - 0.2, p.y);
    float road = smoothstep(0.018, 0.0, abs(p.y - (top - 0.07 - 0.03 * sin(p.x * 9.0 + float(i) * 2.0))));
    float on = max(step(0.93 - depth * 0.17, id), road * step(0.35, id)) * step(length(fract(cell) - 0.5), 0.42);
    float twinkle = 0.7 + 0.3 * sin(uTime * (1.0 + id * 2.0) + id * 40.0);
    colour += on * twinkle * mix(vec3(0.95, 0.48, 0.16), vec3(0.16, 0.7, 0.8), step(0.93, fract(id * 17.0))) * (i == 0 ? 0.55 : 0.85);
  }
  // A mast on the ridge with its slow warning light.
  float mast = step(abs(p.x - 0.82), 0.006) * step(p.y, 0.83) * step(0.55, p.y);
  colour = mix(colour, vec3(0.05, 0.22, 0.26), mast);
  colour += vec3(1.0, 0.5, 0.2) * smoothstep(0.03, 0.0, distance(p, vec2(0.82, 0.835))) * smoothstep(0.2, 1.0, sin(uTime * 1.6)) * 1.2;

  // Low roofs: gables of corrugated iron, a few windows still lit.
  for (int i = 0; i < 2; i++) {
    float pitch = i == 0 ? 0.31 : 0.46, shift = i == 0 ? 0.07 : 0.31;
    float house = floor((p.x + shift) / pitch), x = fract((p.x + shift) / pitch);
    float eave = (i == 0 ? 0.15 : 0.03) + hash11(house + 5.0 * float(i)) * 0.055;
    float roof = eave + (0.5 - abs(x - 0.5)) * (i == 0 ? 0.11 : 0.14);
    if (p.y < roof) {
      float ribs = step(0.5, fract(x * (i == 0 ? 11.0 : 15.0)));
      colour = p.y > eave ? mix(vec3(0.02, 0.1, 0.12), vec3(0.045, 0.2, 0.23), ribs) : vec3(0.004, 0.016, 0.021);
      vec2 w = abs(vec2(fract(x * 3.0) - 0.5, (p.y - eave + 0.045) / 0.045));
      float lit = step(0.52, hash21(vec2(house, floor(x * 3.0) + 9.0 * float(i))));
      colour += step(w.x, 0.27) * step(w.y, 0.5) * lit * vec3(1.0, 0.56, 0.2) * 0.8;
    }
  }
  // Wires sag from post to post, as they do on every street here.
  float post = step(abs(p.x - 0.21), 0.009) * step(p.y, 0.4);
  float wire = 0.0;
  for (int i = 0; i < 3; i++) {
    float u = (p.x - 0.21) / 1.07;
    wire = max(wire, smoothstep(0.007, 0.002, abs(p.y - (0.385 - float(i) * 0.022 - 0.09 * u * (1.0 - u) * (1.0 + float(i) * 0.3)))) * step(0.0, u));
  }
  colour = mix(colour, vec3(0.04, 0.17, 0.2), max(post, wire * 0.8));
  outColor = vec4(colour * 0.8, 0.0);
  writeShape(normalize(vView), vDepth);
}`;

/** Structure tensor of depth and normals: how strong a contour is, and which way it runs. */
export const EDGE_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D tShape;
uniform vec2 uTexel;
void main() {
  vec4 l = texture(tShape, vUv - vec2(uTexel.x, 0.0)), r = texture(tShape, vUv + vec2(uTexel.x, 0.0));
  vec4 d = texture(tShape, vUv - vec2(0.0, uTexel.y)), u = texture(tShape, vUv + vec2(0.0, uTexel.y));
  vec4 c = texture(tShape, vUv);
  vec4 gx = r - l, gy = u - d;
  // A receding floor has a depth slope but no jump: keep only what bends.
  gx.w = sign(gx.w) * max(abs(l.w + r.w - 2.0 * c.w) * 9.0 - 0.12, 0.0);
  gy.w = sign(gy.w) * max(abs(d.w + u.w - 2.0 * c.w) * 9.0 - 0.12, 0.0);
  gx.xyz *= 0.55; gy.xyz *= 0.55;
  float xx = dot(gx, gx), yy = dot(gy, gy), xy = dot(gx, gy);
  float strength = smoothstep(0.1, 0.65, sqrt(xx + yy));
  vec2 turn = vec2(xx - yy, 2.0 * xy);
  outColor = vec4(-turn / max(length(turn), 1e-5) * strength, strength, 1.0);
}`;

/**
 * One texel per character cell. Compares the 2 x 4 brightness zones of the
 * cell with the measured ink of every glyph and keeps last frame's glyph
 * unless another one is clearly better, so a drifting camera cannot make the
 * page shimmer. Contours use a line character that follows the edge.
 */
export const CELL_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D tColor, tEdge, tPrevious, tShapes;
uniform vec2 uResolution, uCell;
uniform float uKeep;
${COLOR}
${NOISE}
const float BAR = 92.0, SLASH = 15.0, BACK = 60.0, DASH = 13.0, UNDER = 63.0;
vec2 toUv(vec2 pixel) { return vec2(pixel.x, uResolution.y - pixel.y) / uResolution; }

/** One phosphor: everything warm is pulled onto the same umber-amber-paper ramp. Rain keeps its cyan. */
vec3 phosphor(vec3 c, float level) {
  float warm = smoothstep(0.0, 0.3, (c.r - c.b) / max(c.r, 1e-4));
  vec3 ramp = level < 0.55 ? mix(vec3(0.86, 0.43, 0.14), vec3(1.0, 0.6, 0.2), level / 0.55) : mix(vec3(1.0, 0.6, 0.2), vec3(1.0, 0.86, 0.6), (level - 0.55) / 0.45);
  float value = max(c.r, max(c.g, c.b));
  return mix(c, ramp * value, warm * 0.72);
}

void main() {
  ivec2 id = ivec2(gl_FragCoord.xy);
  vec2 centre = (vec2(id) + 0.5) * uCell;
  float zones[8];
  vec3 mean = vec3(0.0), bright = vec3(0.0);
  float brightest = -1.0, screen = 0.0, subject = 0.0;
  vec3 edge = vec3(0.0);
  vec2 mass = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec2 zone = vec2(float(i & 1) * 0.5 - 0.25, float(i >> 1) * 0.25 - 0.375);
    vec2 uv = toUv(centre + zone * uCell);
    vec4 s = textureLod(tColor, uv, 0.0);
    vec3 c = acesFilm(s.rgb * 1.7);
    float l = luma(c);
    zones[i] = l;
    mean += c * 0.125;
    screen += s.a * 0.125;
    if (s.a < 0.45) subject = max(subject, s.a);
    if (l > brightest) { brightest = l; bright = c; }
    vec3 e = texture(tEdge, uv).rgb;
    edge += e * 0.125;
    mass += zone * e.b;
  }
  vec4 previous = texelFetch(tPrevious, id, 0);
  float last = uKeep > 0.0 ? previous.a : -1.0;
  float alive = screen > 0.5 ? 0.0 : smoothstep(0.1, 0.22, subject);
  float level = pow(luma(mean), mix(0.5, 0.42, alive));

  float glyph = 0.0;
  vec3 ink = mean;
  bool isLine = last == BAR || last == SLASH || last == BACK || last == DASH || last == UNDER;

  // Surfaces with text of their own (monitor, drawing) are set by the page pass.
  if (screen > 0.5) ink = vec3(0.0);
  else if (edge.b * (1.0 + 0.5 * alive) > (isLine ? 0.17 : 0.25)) {
    float angle = 0.5 * atan(edge.y, edge.x);
    float steep = abs(angle);
    float lean = steep + (last == BAR ? 0.12 : 0.0) - (last == DASH || last == UNDER ? 0.1 : 0.0);
    if (lean > 1.28) glyph = BAR;
    else if (lean < 0.36) glyph = mass.y / max(edge.b * 8.0, 1e-3) > 0.1 ? UNDER : DASH;
    else glyph = angle > 0.0 ? SLASH : BACK;
    // A contour in the dark is still drawn, just barely.
    ink = phosphor(bright * 1.5 + mix(vec3(0.05, 0.031, 0.016), vec3(0.42, 0.24, 0.09), alive) * min(edge.b * (1.0 + alive), 1.0), sqrt(brightest));
  } else if (level > 0.028) {
    float best = 1e9, kept = 1e9;
    float grain = (hash21(vec2(id)) - 0.5) * 0.15;
    float lift = pow(level, 0.78) - level + grain * smoothstep(0.05, 0.3, level);
    vec4 curve = vec4(mix(0.5, 0.42, alive));
    vec4 a = pow(vec4(zones[0], zones[1], zones[2], zones[3]), curve);
    vec4 b = pow(vec4(zones[4], zones[5], zones[6], zones[7]), curve);
    // Push the zones apart so shape wins over plain tone where there is any.
    a = clamp((a - level) * 1.5 + level + lift, 0.0, 1.0);
    b = clamp((b - level) * 1.5 + level + lift, 0.0, 1.0);
    float target = dot(a + b, vec4(0.125));
    vec4 fa = a - target, fb = b - target;
    // Where a cell is flat no glyph is right, so let the cell itself pick among
    // equals: tone areas become a mix of symbols, and stay the same mix.
    float flat_ = 1.0 - smoothstep(0.02, 0.16, sqrt((dot(fa, fa) + dot(fb, fb)) * 0.125));
    int count = textureSize(tShapes, 0).x;
    for (int i = 0; i < count; i++) {
      vec4 da = texelFetch(tShapes, ivec2(i, 0), 0) - a;
      vec4 db = texelFetch(tShapes, ivec2(i, 1), 0) - b;
      vec3 info = texelFetch(tShapes, ivec2(i, 2), 0).rgb;
      float tone = info.g - target;
      float distance_ = (dot(da, da) + dot(db, db)) * 0.125 * mix(1.0, 0.18, flat_) + tone * tone * 2.4;
      distance_ += hash21(vec2(id) * 1.7 + float(i) * 13.1) * 0.022 * flat_ * smoothstep(0.08, 0.3, target) + info.b * flat_ * 0.05;
      if (distance_ < best) { best = distance_; glyph = info.r; }
      if (info.r == last) kept = distance_;
    }
    if (kept < best * 1.35 + 0.006) glyph = last;
    ink = phosphor(mean / max(max(mean.r, max(mean.g, mean.b)), 1e-4), level);
    ink *= mix(0.13, 1.0, smoothstep(0.03, 0.66, level));
  }
  outColor = vec4(mix(ink, previous.rgb, uKeep), glyph);
}`;

/**
 * Puts the characters on the page. Everything the visitor can do happens
 * here, on whole cells: the light that brings out detail, the wave that
 * retypes the room, and the grid getting finer.
 */
export const PAGE_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D tCoarse, tFine, tLens, tCoarseAtlas, tFineAtlas, tLensAtlas, tColor, tCode, tPicture, tDrawing, tMaster;
uniform mat3 uScreenPlane, uDrawingPlane;
uniform vec2 uResolution, uCoarse, uFine, uLensCell;
uniform vec3 uFront;      // centre in pixels, radius
uniform vec4 uLight;      // centre in pixels, radius, strength
uniform vec4 uWaves[3];   // centre in pixels, scramble radius, resolve radius
uniform vec4 uCalm;       // axis (0 x, 1 y), from, to, darkest
uniform vec3 uCaret;      // column, row, on
uniform float uReveal, uTime, uPixel, uShown, uDim;
${COLOR}
${NOISE}
${TYPESET}

vec2 onPlane(mat3 plane) {
  vec3 q = plane * vec3(vUv * 2.0 - 1.0, 1.0);
  return vec2(q.x / q.z, 1.0 - q.y / q.z);
}

vec3 monitor(vec2 at, vec2 dx, vec2 dy) {
  vec3 colour = glass(at);
  if (at.x < 0.5) {
    vec2 size = vec2(2.0, 1.0) * CODE, q = at * size;
    vec2 token = tokenAt(tCode, floor(q));
    colour += toned(token.g) * inkAt(tMaster, token.r, q, dx * size, dy * size);
    // The one red thing.
    vec2 d = abs(q - uCaret.xy - 0.5) - vec2(0.5, 0.42);
    float body = step(max(d.x, d.y), 0.0) * uCaret.z;
    colour = mix(colour, vec3(1.0, 0.0137, 0.0467), body);
    colour += vec3(1.0, 0.014, 0.047) * exp(-length(max(d, 0.0) * vec2(1.0, 1.9)) * 1.5) * 0.14 * uCaret.z * (1.0 - body);
  } else {
    vec2 size = vec2(2.0, 1.0) * PICTURE, q = at * size - vec2(PICTURE.x, 0.0);
    vec4 cell = texelFetch(tPicture, ivec2(q), 0);
    colour += limit(cell.rgb * 1.25) * inkAt(tMaster, cell.a, q, dx * size, dy * size) * uShown;
  }
  colour += vec3(1.0, 0.55, 0.2) * 0.12 * smoothstep(0.0022, 0.0008, abs(at.x - 0.5)) * step(abs(at.y - 0.5), 0.44);
  return colour;
}

float ink(sampler2D atlas, vec2 cell, vec2 pixel, float glyph) {
  ivec2 at = ivec2(floor(mod(pixel, cell))) + ivec2(mod(glyph, 16.0), floor(glyph / 16.0)) * ivec2(cell);
  return texelFetch(atlas, at, 0).r;
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y);
  vec2 coarseId = floor(pixel / uCoarse);
  vec2 coarseCentre = (coarseId + 0.5) * uCoarse;
  float ragged = hash21(coarseId + 3.0);
  float ahead = uFront.z - distance(coarseCentre, uFront.xy) - ragged * 90.0 * uPixel;
  bool fine = ahead > 0.0;

  // Under the visitor's light the characters are smaller, so there is more to see.
  vec2 lensId = floor(pixel / uLensCell);
  vec2 lensCentre = (lensId + 0.5) * uLensCell;
  float beam = uLight.w * smoothstep(uLight.z, uLight.z * 0.5, distance(lensCentre, uLight.xy) + (hash21(lensId) - 0.5) * uLight.z * 0.28);
  bool lens = beam > 0.12;

  vec2 id = lens ? lensId : fine ? floor(pixel / uFine) : coarseId;
  vec2 cell = lens ? uLensCell : fine ? uFine : uCoarse;
  vec2 centre = (id + 0.5) * cell;
  vec4 data = lens ? texelFetch(tLens, ivec2(id), 0) : fine ? texelFetch(tFine, ivec2(id), 0) : texelFetch(tCoarse, ivec2(id), 0);
  float glyph = data.a;
  vec3 colour = data.rgb;
  float gain = 1.0;

  // Sparse scatter first, then the room. Bright cells arrive early.
  float seed = hash21(id + 17.0);
  bool contour = glyph == 92.0 || glyph == 15.0 || glyph == 60.0 || glyph == 13.0 || glyph == 63.0;
  float early = (contour ? 0.42 : 0.0) + min(sqrt(luma(colour)), 0.8) * 0.75;
  float arrived = uReveal * 1.35 + early * smoothstep(0.0, 0.25, uReveal) - seed * 1.12;
  if (arrived < 0.0) { glyph = 0.0; gain = 0.0; }
  else if (arrived < 0.07 && glyph > 0.5) { glyph = 1.0 + floor(hash21(id + 5.0) * 93.0); gain = 0.55; }
  gain *= 1.0 + 0.5 * uLight.w * smoothstep(uLight.z * 1.9, uLight.z * 0.5, distance(centre, uLight.xy));

  // Enter key: everything the ring crosses is typed again, centre first.
  float flash = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 wave = uWaves[i];
    if (wave.z <= 0.0) continue;
    float d = distance(centre, wave.xy) + (seed - 0.5) * 46.0 * uPixel;
    if (d < wave.z && d > wave.w) {
      glyph = 1.0 + floor(hash21(id + floor(uTime * 24.0 + seed * 5.0) * 7.0) * 93.0);
      colour = max(colour, vec3(0.055, 0.028, 0.01));
      flash += exp(-(wave.z - d) / (70.0 * uPixel)) * 0.9 + exp(-(d - wave.w) / (26.0 * uPixel)) * 0.35;
    }
  }
  colour += vec3(1.0, 0.56, 0.2) * min(flash, 1.0) * 0.55;

  float shape = lens ? ink(tLensAtlas, cell, pixel, glyph) : fine ? ink(tFineAtlas, cell, pixel, glyph) : ink(tCoarseAtlas, cell, pixel, glyph);
  // New, finer characters glow for a moment where the front has just passed.
  if (!lens) gain *= 1.0 + 0.8 * exp(-max(ahead, 0.0) / (60.0 * uPixel)) * step(0.0, ahead) * step(1.0, uFront.z);
  vec3 page = limit(colour * gain * 1.15) * shape;
  vec4 under = textureLod(tColor, vUv, 0.0);
  page += textureLod(tColor, vUv, 1.0).rgb * 0.035 * smoothstep(0.1, 0.7, uReveal);

  // Text that belongs to a surface keeps its place and its perspective, so a
  // line of code can never be cut by the grid.
  vec2 onScreen = onPlane(uScreenPlane), onDrawing = onPlane(uDrawingPlane);
  vec4 screenSlope = vec4(dFdx(onScreen), dFdy(onScreen)), drawingSlope = vec4(dFdx(onDrawing), dFdy(onDrawing));
  float own = smoothstep(0.42, 0.6, under.a);
  if (own > 0.0) {
    vec3 set = vec3(0.0);
    if (all(greaterThan(onScreen, vec2(0.0))) && all(lessThan(onScreen, vec2(1.0)))) set = monitor(onScreen, screenSlope.xy, screenSlope.zw);
    else if (all(greaterThan(onDrawing, vec2(0.0))) && all(lessThan(onDrawing, vec2(1.0)))) {
      vec2 size = vec2(textureSize(tDrawing, 0)), q = onDrawing * size;
      set = (vec3(0.032, 0.018, 0.008) + vec3(1.0, 0.74, 0.42) * inkAt(tMaster, tokenAt(tDrawing, floor(q)).r, q, drawingSlope.xy * size, drawingSlope.zw * size)) * uDim;
    }
    page = mix(page, set * smoothstep(0.05, 0.6, uReveal), own);
  }
  // Light bleeding in the phosphor.
  vec3 haze = textureLod(tColor, vUv, 5.0).rgb * 0.5 + textureLod(tColor, vUv, 6.5).rgb * 0.5;
  page += haze * vec3(0.05, 0.044, 0.04) * smoothstep(0.0, 0.5, uReveal);

  float axis = uCalm.x < 0.5 ? vUv.x : 1.0 - vUv.y;
  page *= mix(uCalm.w, 1.0, smoothstep(uCalm.y, uCalm.z, axis));
  outColor = vec4(linearToSRGB(page), 1.0);
}`;

/** The characters of the code leave their lines, fly to the shape they describe, and land on it. */
export const LETTER_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 start;   // column, row, glyph
in vec4 finish;  // place on the idea, a random number
uniform mat4 viewMatrix, projectionMatrix, uIdea;
uniform float uFly, uSize, uTime;
out vec2 vAt; out float vGlyph, vLit;
void main() {
  float seed = finish.w;
  float t = clamp(uFly * 2.0 - seed, 0.0, 1.0);
  float ease = t * t * (3.0 - 2.0 * t);
  vec2 place = (start.xy + 0.5) / vec2(${f(CODE.columns * 2)}, ${f(CODE.rows)});
  vec3 from = ${v3(ROOM.screen.x - ROOM.screen.width / 2, ROOM.screen.y + ROOM.screen.height / 2, ROOM.screen.z + 0.004)} + vec3(place.x * ${f(ROOM.screen.width)}, -place.y * ${f(ROOM.screen.height)}, 0.0);
  vec3 to = (uIdea * vec4(finish.xyz, 1.0)).xyz;
  vec3 at = mix(from, to, ease);
  // They swing wide before they find their place.
  float swing = sin(t * 3.14159265);
  float turn = seed * 40.0 + t * 5.0;
  at += vec3(cos(turn) * 1.3, sin(turn) * 0.8 + 0.3, 0.3 + seed * 0.6) * swing * uSize * (0.12 + 0.55 * fract(seed * 7.0) * fract(seed * 7.0));
  float size = mix(${f(ROOM.screen.width / (CODE.columns * 2))}, uSize * 0.026, ease) * (1.0 + swing * 0.35);
  vec4 view = viewMatrix * vec4(at, 1.0);
  view.xy += position.xy * vec2(1.0, 1.8) * size;
  vAt = vec2(position.x + 0.5, 0.5 - position.y);
  vGlyph = start.z;
  vLit = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.86, t);
  gl_Position = vLit > 0.0 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const LETTER_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vAt; in float vGlyph, vLit; out vec4 outColor;
uniform sampler2D tMaster;
${COLOR}
${TYPESET}
void main() {
  float ink = inkAt(tMaster, floor(vGlyph + 0.5), clamp(vAt, 0.001, 0.999), dFdx(vAt), dFdy(vAt)) * vLit;
  outColor = vec4(linearToSRGB(vec3(1.0, 0.8, 0.5)), 1.0) * ink;
}`;

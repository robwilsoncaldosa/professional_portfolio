import { COLOR, NOISE } from '../../glsl';
import { AVENUES, CROSSINGS, LAND } from './plan';
import { MEET, MEET_GLSL } from '../../meet';

/**
 * How the city is lit. There are two suns: the monitor on the horizon, large
 * and cool, and the streets below, small and warm. The monitor's soft shadows
 * are marched through a height map of the whole city, the light of the streets
 * is read from a map that every lamp and every car is painted into.
 */

const f = (n: number) => n.toFixed(4);

const UNTONE = /* glsl */ `
// The inverse of acesFilm: what has to be sent through the lens to arrive as this colour.
vec3 untone(vec3 y) {
  y = min(y, vec3(0.985));
  vec3 a = 2.51 - 2.43 * y, b = 0.03 - 0.59 * y;
  return (-b + sqrt(b * b + 0.56 * a * y)) / (2.0 * a);
}
`;

const LIGHT = /* glsl */ `
uniform sampler2D tHeight;
uniform sampler2D tLight;
uniform vec4 uMap;        // x and z of the corner, 1 / size
uniform vec3 uScreen;     // middle of the monitor
uniform vec2 uScreenHalf;
uniform vec3 uGlow;       // what you see when you look at the monitor
uniform float uPower;     // how much stronger it lights things than it looks
uniform vec4 uHand;       // the visitor's hand: position, brightness
uniform vec4 uLamp;       // the headlight: position, brightness
uniform vec3 uLampAim;
uniform vec3 uEye;

vec2 onMap(vec2 xz) { return (xz - uMap.xy) * uMap.zw; }
float skyline(vec2 xz) { return texture(tHeight, onMap(xz)).r; }

float moonlight(vec3 p, vec3 l) {
  float open = 1.0;
  float t = 0.09 + 0.05 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < STEPS; i++) {
    vec3 q = p + l * t;
    open = min(open, 0.5 + 0.5 * (q.y - skyline(q.xz)) / (t * 0.2 + 0.04));
    t *= 1.7;
  }
  open = clamp(open, 0.0, 1.0);
  return open * open * (3.0 - 2.0 * open);
}

/** Dark where blocks stand close together. */
float crevice(vec3 p, vec3 n) {
  vec2 o = p.xz + n.xz * 0.2;
  const vec2 AROUND[4] = vec2[4](vec2(0.24, 0.1), vec2(-0.1, 0.24), vec2(-0.24, -0.1), vec2(0.1, -0.24));
  float shut = 0.0;
  for (int i = 0; i < 4; i++) shut += clamp((skyline(o + AROUND[i]) - p.y - 0.03) * 2.0, 0.0, 1.0);
  return 1.0 - shut * 0.21;
}

/** The monitor seen in a surface: a rectangle that gets softer with distance and roughness. */
float mirrored(vec2 hit, float blur) {
  vec2 e = smoothstep(-vec2(blur), vec2(blur), uScreenHalf - abs(hit));
  vec2 spread = uScreenHalf / (uScreenHalf + blur * 0.55);
  return e.x * e.y * spread.x * spread.y;
}

/** \`thin\` lets light through from behind, like cloth. */
vec3 shade(vec3 p, vec3 n, vec3 albedo, float gloss, float thin) {
  vec3 v = normalize(uEye - p);
  vec3 to = uScreen - p;
  float away = dot(to, to);
  vec3 l = to / sqrt(away);
  float up = max(n.y, 0.0);
  float open = moonlight(p + n * 0.05 + vec3(0.0, 0.05 * up, 0.0), l);
  float air = crevice(p, n);
  float facing = dot(n, l);
  float size = 4.0 * uScreenHalf.x * uScreenHalf.y / (away * 0.55 + 240.0);
  vec3 cool = uGlow * uPower * size;
  vec3 sum = cool * (max((facing + 0.10) / 1.10, 0.0) * open + thin * max(-facing, 0.0) * mix(0.4, 1.0, open));

  // The streets light everything from below.
  vec2 at = onMap(p.xz + n.xz * 0.22);
  vec3 near = texture(tLight, at).rgb;
  vec3 wide = textureLod(tLight, at, 3.6).rgb;
  vec3 warm = near * exp(-max(p.y, 0.0) * 2.0) * 7.0 + wide * exp(-max(p.y, 0.0) * 0.9) * 2.2;
  sum += warm * (1.0 - 0.88 * up) * air;
  sum += (vec3(0.62, 0.66, 0.74) * 0.13 * (0.25 + 0.75 * up) + vec3(1.0, 0.86, 0.72) * 0.5 * max(dot(n, vec3(-0.45, 0.53, 0.72)), 0.0)) * air; // a dim lamp somewhere behind us

  vec3 h = uHand.xyz - p;
  float hd = dot(h, h);
  sum += vec3(1.0, 0.86, 0.68) * uHand.w * max(dot(n, h / sqrt(hd)), 0.0) / (0.35 + hd * hd * 0.5);

  vec3 b = p - uLamp.xyz;
  float bd = length(b);
  float cone = smoothstep(0.66, 0.96, dot(b / bd, uLampAim));
  sum += vec3(1.0, 0.86, 0.62) * uLamp.w * cone * max(dot(n, -b / bd) + 0.12, 0.0) / (0.5 + bd * bd * 0.4);

  float grazing = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  float fresnel = (0.04 + 0.62 * grazing) * (0.35 + 0.9 * gloss);
  vec3 r = reflect(-v, n);
  vec3 shine = warm * fresnel * 0.7 * air;
  float t = (uScreen.z - p.z) / min(r.z, -0.02);
  if (r.z < -0.02 && t > 0.0) {
    vec2 hit = p.xy + r.xy * t - uScreen.xy;
    float tight = mirrored(hit, t * mix(0.26, 0.05, gloss)), loose = mirrored(hit, t * 0.55);
    shine += uGlow * fresnel * (tight * (0.4 + gloss) + loose * 0.55) * mix(0.12, 1.0, open);
  }
  return albedo * sum + shine;
}

/** Dust in the air, lit by both. It is what makes the far rows look far. */
vec3 haze(vec3 color, vec3 p, float far) {
  vec3 dir = (p - uEye) / far;
  float toward = max(dot(dir, normalize(uScreen - uEye)), 0.0);
  float amount = 1.0 - exp(-max(far - 5.0, 0.0) * 0.02);
  vec3 dust = vec3(0.0012, 0.0012, 0.0014) + uGlow * (0.022 * pow(toward, 9.0) + 0.030 * pow(toward, 50.0));
  dust += textureLod(tLight, onMap(p.xz), 4.6).rgb * 0.16 * exp(-max(p.y, 0.0) * 0.8);
  return mix(color, dust, amount);
}
`;

const head = (low: boolean) => /* glsl */ `
precision highp float;
#define STEPS ${low ? 6 : 8}
${COLOR}${NOISE}${UNTONE}${LIGHT}
`;

/** The stretchable block. HEIGHT draws the same city straight from above, brightness is altitude. */
export const blockVertex = (height: boolean) => /* glsl */ `
precision highp float;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec4 uMap;
in vec2 aCorner;
in vec2 aDir;
in vec4 aRing;
in vec4 iPlace;
in vec4 iSize;
in vec4 iTurn;
in vec4 iInk;
in vec4 iPrint;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vFace;   // where on the top face, whether it is the top, whether it is a pale cap
out vec4 vInk;
out vec4 vPrint;
out vec4 vArt;    // where in the picture, how far down its page, whether there is one
flat out vec2 vHalf;
uniform vec2 uArtScale;
uniform vec2 uPlayScale;

vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

void main() {
  vec3 hs = iSize.xyz * 0.5;
  float least = min(hs.x, hs.z);
  float fillet = min(iSize.w, min(hs.y, least * 0.9));
  float plan = min(fillet * 2.1, least * 0.98);
  vec2 at = hs.xz - iPlace.w * aRing.z;
  plan = min(plan, min(at.x, at.y) * 0.98);
  fillet = min(fillet, plan);
  vec2 edge = (aCorner * (at - plan) + aDir * (plan - fillet + fillet * aRing.x)) * aRing.w;
  float y = aRing.z > 0.5 ? iSize.y - fillet + fillet * aRing.y : fillet + fillet * aRing.y;
  vec3 n = vec3(aDir.x * aRing.x, aRing.y, aDir.y * aRing.x);
  n.y += aRing.x * iPlace.w / max(iSize.y, 0.001);
  if (aRing.z > 0.5 && aRing.w < 0.999) {
    vec2 flat_ = max(at - fillet, vec2(0.001));
    vec2 q = clamp(edge / flat_, -1.0, 1.0);
    y -= iPrint.z * (1.0 - q.x * q.x) * (1.0 - q.y * q.y);
    n = vec3(-iPrint.z * 2.0 * q.x / flat_.x * (1.0 - q.y * q.y), 1.0, -iPrint.z * 2.0 * q.y / flat_.y * (1.0 - q.x * q.x));
  }
  vec3 world = turn(iTurn, vec3(edge.x, y, edge.y)) + iPlace.xyz;
  vWorld = world;
  vNormal = turn(iTurn, normalize(n));
  vFace = vec4(edge, aRing.z * aRing.y, hs.x);
  vInk = iInk;
  vPrint = iPrint;
  vHalf = hs.xz;
  vArt = vec4(0.0);
  if (iPrint.x < -5.0) {
    // The middle of its face in the picture comes as one number, twelve bits each way.
    float both = -iPrint.x - 10.0, u = floor(both / 4096.0);
    vec2 uv = vec2(u, both - u * 4096.0) / 4095.0 + edge / iPrint.w * uArtScale;
    vArt = iPrint.y < -0.5 ? vec4(vec2(u, both - u * 4096.0) / 4095.0 + edge / iPrint.w * uPlayScale, 0.0, 2.0) : vec4(uv, uv.y * iPrint.y, 1.0);
    vPrint = vec4(-1.0, 0.0, 0.0, 0.0);
  }
  ${height
    ? 'gl_Position = vec4((world.xz - uMap.xy) * uMap.zw * 2.0 - 1.0, 1.0 - world.y * 0.08, 1.0);'
    : 'gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);'}
}
`;

export const heightFragment = /* glsl */ `
precision highp float;
in vec3 vWorld;
out vec4 outColor;
void main() { outColor = vec4(vWorld.y, 0.0, 0.0, 1.0); }
`;

/** Legends sit in cells this many units wide, in an atlas of this many columns and rows. */
export const LEGEND = { cell: 0.56, columns: 10, rows: 7 } as const;

export const blockFragment = (low: boolean) => /* glsl */ `
${head(low)}
${MEET_GLSL}
uniform sampler2D tLegends;
uniform vec2 uResolution;
uniform float uPaper;     // 1 while the white key is the lit paper of the shared frame
uniform sampler2D tArt;   // the website
uniform float uDone;      // how much of it is finished, from the top
uniform float uDots;      // size of the two dots: half a screen height in units
uniform sampler2D tPlay;  // the next scene, live, on the keys of the console's screen
uniform vec4 uPlay;       // how a place on that screen becomes one in the picture: right, then up
uniform float uSharp;     // the lens is told that the screen is this close, so that all of it is in focus
in vec3 vWorld;
in vec3 vNormal;
in vec4 vFace;
in vec4 vInk;
in vec4 vPrint;
in vec4 vArt;
flat in vec2 vHalf;
out vec4 outColor;

/** A part of a page: first its plan, then the real thing, pulled down over it. */
vec3 lit(vec3 plan, vec2 ax, vec2 ay) {
  vec2 inside = vHalf - abs(vFace.xy);
  float rim = 1.0 - smoothstep(0.010, 0.022, min(inside.x, inside.y));
  vec3 drawing = mix(plan, vec3(0.10, 0.30, 0.19), rim * 0.8);
  vec3 real = sRGBToLinear(textureGrad(tArt, vec2(vArt.x, 1.0 - vArt.y), ax, -ay).rgb);
  float to = uDone - vArt.z;
  vec3 page = mix(drawing, real, smoothstep(0.0, 0.006, to));
  page = mix(page, vec3(0.02, 0.85, 0.38), exp(-abs(to) * 170.0) * step(uDone, 1.03));
  vec3 front = untone(page * 0.93);
  float above = 0.7 + 0.6 * max(normalize(vNormal).y, 0.0);
  vec3 side = mix(plan * vec3(0.05, 0.22, 0.13), real * vec3(0.50, 0.60, 0.54), step(0.0, to)) * above; // finished parts only stand out a little
  return mix(side, front, smoothstep(0.55, 0.9, vFace.z));
}

void main() {
  float far = length(uEye - vWorld);
  vec2 ax = dFdx(vArt.xy), ay = dFdy(vArt.xy);
  if (vArt.w > 1.5) {
    mat2 m = mat2(uPlay.xz, uPlay.yw);
    vec3 live = untone(sRGBToLinear(textureGrad(tPlay, clamp(0.5 + m * (vArt.xy - 0.5), 0.0, 1.0), m * ax, m * ay).rgb));
    outColor = vec4(live * mix(0.3, 1.0, smoothstep(0.55, 0.9, vFace.z)), uSharp);
    return;
  }
  if (vArt.w > 0.5) {
    vec3 page = lit(vInk.rgb, ax, ay);
    outColor = vec4(mix(page, haze(page, vWorld, far), 0.45), far); // it shines, so the dust hides less of it
    return;
  }
  if (vInk.a < 0.0) { outColor = vec4(vInk.rgb, far); return; }
  vec3 n = normalize(vNormal);
  vec3 albedo = vInk.rgb;
  float top = step(0.9, vFace.z);
  float pale = step(0.25, luma(albedo));

  // The skin of moulded plastic: only there when you are close.
  vec2 g = n.y > 0.6 ? vFace.xy : vec2(vFace.x + vFace.y, vWorld.y);
  float close = clamp(1.6 - length(fwidth(g)) * 120.0, 0.0, 1.0);
  if (close > 0.0) {
    vec2 bump = vec2(valueNoise(g * 95.0), valueNoise(g * 95.0 + 41.0)) - 0.5;
    n = normalize(n + vec3(bump.x, 0.0, bump.y) * 0.04 * close);
    albedo *= 1.0 + (valueNoise(g * 210.0) - 0.5) * 0.07 * close;
  }

  float ink = 0.0;
  if (vPrint.x < -1.5) {
    vec2 d = vec2(vFace.x, abs(vFace.y) - ${f(MEET.dots.gap)} * uDots);
    float edge = fwidth(vFace.x) + 0.0004;
    ink = (1.0 - smoothstep(-edge, edge, length(d) - ${f(MEET.dots.radius)} * uDots)) * top;
  } else if (vPrint.x > -0.5) {
    // Words on wide keys stand to the left, letters in the middle.
    vec2 c = vec2(vFace.x + max(vFace.w - 0.53, 0.0) * 0.92, vFace.y) / ${f(LEGEND.cell)};
    vec2 scale = vec2(1.0 / ${f(LEGEND.columns)}, -1.0 / ${f(LEGEND.rows)});
    vec2 cell = vec2(mod(vPrint.x + 0.5, ${f(LEGEND.columns)}) - 0.5, floor((vPrint.x + 0.5) / ${f(LEGEND.columns)}));
    vec2 uv = vec2(cell.x + 0.5 + c.x, ${f(LEGEND.rows)} - cell.y - 0.5 - c.y) * abs(scale);
    float inside = step(max(abs(c.x), abs(c.y)), 0.49) * top;
    ink = textureGrad(tLegends, uv, dFdx(c) * scale, dFdy(c) * scale).r * inside;
  }
  albedo = mix(albedo, mix(vec3(0.78, 0.76, 0.70), vec3(0.012), pale), ink);

  vec3 color = shade(vWorld, n, albedo, vInk.a * (1.0 - ink * 0.95), vPrint.w);
  // A key that was just pressed lets the light under it through its legend.
  color += vec3(1.0, 0.42, 0.09) * vPrint.y * (ink * 2.4 * (1.0 - pale) + 0.5 * exp(-max(vWorld.y - 0.1, 0.0) * 5.0));
  color = haze(color, vWorld, far);
  if (vPrint.x < -1.5 && uPaper > 0.0) {
    vec2 p = (gl_FragCoord.xy / uResolution - 0.5) * vec2(uResolution.x / uResolution.y, 1.0) * 2.0;
    vec3 paper = mix(litPaper(p), vec3(0.035), ink);
    color = mix(color, untone(sRGBToLinear(paper)), uPaper * top);
  }
  outColor = vec4(color, far);
}
`;

const worldVertex = /* glsl */ `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
in vec3 normal;
in vec3 color;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vColor;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = mat3(modelMatrix) * normal;
  vColor = color;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
export const figureVertex = worldVertex;

/** Rob: cloth and skin, matt, with the monitor around his edges. */
export const figureFragment = (low: boolean) => /* glsl */ `
${head(low)}
in vec3 vWorld;
in vec3 vNormal;
in vec3 vColor;
out vec4 outColor;
void main() {
  float far = length(uEye - vWorld);
  vec3 n = normalize(vNormal);
  vec3 color = shade(vWorld, n, vColor, 0.15, 0.0);
  vec3 v = normalize(uEye - vWorld), l = normalize(uScreen - vWorld);
  color += uGlow * 0.36 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0) * max(dot(-v, l), 0.0);
  outColor = vec4(haze(color, vWorld, far), far);
}
`;

/** Smooth parts: what is written on the block, for shapes that are none. */
export const solidVertex = worldVertex.replace('in vec3 color;', 'in vec4 color;').replace('out vec3 vColor;', 'out vec4 vColor;');
export const solidFragment = (low: boolean) => /* glsl */ `
${head(low)}
in vec3 vWorld;
in vec3 vNormal;
in vec4 vColor;
out vec4 outColor;
void main() {
  float far = length(uEye - vWorld);
  vec3 color = vColor.a < 0.0 ? vColor.rgb : shade(vWorld, normalize(vNormal), vColor.rgb, vColor.a, 0.0);
  outColor = vec4(haze(color, vWorld, far), far);
}
`;

export const paperVertex = worldVertex.replace('in vec3 color;', 'in vec3 page;').replace('vColor = color;', 'vColor = page;');
/** An open book: print, and what the pencil has put on it so far. */
export const paperFragment = (low: boolean) => /* glsl */ `
${head(low)}
uniform sampler2D tPrint, tDrawn;
uniform float uDrawn;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vColor;   // where on the sheet; 0 for the cut edges
out vec4 outColor;
void main() {
  float far = length(uEye - vWorld);
  vec2 uv = vec2(vColor.x, 1.0 - vColor.y);
  vec3 print = texture(tPrint, uv).rgb;
  vec2 hand = texture(tDrawn, uv).rg;
  vec3 albedo = mix(print, vec3(0.020, 0.021, 0.026), hand.r * 0.92 * (1.0 - smoothstep(uDrawn - 0.004, uDrawn + 0.002, hand.g)));
  if (vColor.z < 0.5) {
    float leaf = fract(vColor.y * 22.0 + valueNoise(vec2(vColor.x * 3.0, vColor.y * 9.0)) * 1.4);
    albedo = vec3(0.70, 0.60, 0.44) * mix(1.0, 0.62 + 0.5 * leaf, clamp(1.3 - fwidth(vColor.y) * 22.0, 0.0, 1.0));
  }
  vec3 color = shade(vWorld, normalize(vNormal), albedo, 0.08, 0.12);
  outColor = vec4(haze(color, vWorld, far), far);
}
`;

export const plainVertex = /* glsl */ `
precision highp float;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
in vec2 uv;
out vec3 vWorld;
out vec2 vUv;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** The streets are the circuit board: copper lines, solder points, and a gloss like wet asphalt. */
export const streetFragment = (low: boolean) => /* glsl */ `
${head(low)}
const float AVENUES[${AVENUES.length}] = float[${AVENUES.length}](${AVENUES.map(f).join(', ')});
const float CROSSINGS[${CROSSINGS.length}] = float[${CROSSINGS.length}](${CROSSINGS.map(f).join(', ')});
in vec3 vWorld;
out vec4 outColor;

float copper(float across, float along, float aa) {
  float line = 0.0;
  for (int i = -1; i <= 1; i++) {
    float d = abs(across - float(i) * 0.68 + 0.04 * sign(float(i))) - 0.014;
    line = max(line, (1.0 - smoothstep(-aa, aa, d)) * (0.03 / (0.03 + aa)));
  }
  float dot_ = length(vec2(across, mod(along, 1.55) - 0.775));
  return max(line, (1.0 - smoothstep(0.0, 0.02 + aa, abs(dot_ - 0.075) - 0.022)) * (0.05 / (0.05 + aa)));
}

void main() {
  vec3 p = vWorld;
  float far = length(uEye - p);
  float aa = length(fwidth(p.xz));
  vec2 land = smoothstep(vec2(0.6), vec2(-0.6), abs(p.xz - vec2(${f((LAND.left + LAND.right) / 2)}, ${f((LAND.near + LAND.far) / 2)})) - vec2(${f((LAND.right - LAND.left) / 2)}, ${f((LAND.near - LAND.far) / 2)}));
  float city = land.x * land.y;
  float line = 0.0;
  for (int i = 0; i < ${AVENUES.length}; i++) line = max(line, copper(p.x - AVENUES[i], p.z, aa) * step(abs(p.x - AVENUES[i]), 1.2));
  for (int i = 0; i < ${CROSSINGS.length}; i++) line = max(line, copper((p.z - CROSSINGS[i]) * 1.6, p.x, aa) * step(abs(p.z - CROSSINGS[i]), 0.62));
  line *= city;

  float wet = fbm(p.xz * 1.7) * city;
  vec2 ripple = (vec2(valueNoise(p.xz * 9.0), valueNoise(p.xz * 9.0 + 17.0)) - 0.5) * 0.05 * smoothstep(0.7, 0.3, wet);
  vec3 n = normalize(vec3(ripple.x, 1.0, ripple.y));
  vec3 light = texture(tLight, onMap(p.xz)).rgb * city;
  vec3 color = shade(p, n, vec3(mix(0.006, 0.02, city)), mix(0.55, 1.0, smoothstep(0.35, 0.65, wet)) * mix(0.12, 1.0, city), 0.0);
  color += light * (0.22 + 0.16 * wet) + light * line * 2.6;
  outColor = vec4(haze(color, p, far), far);
}
`;

/** The dark room behind it all, with the monitor's glow in the air. */
export const roomFragment = /* glsl */ `
precision highp float;
#define STEPS 1
${COLOR}${NOISE}${LIGHT}
in vec3 vWorld;
out vec4 outColor;
void main() {
  float far = length(uEye - vWorld);
  outColor = vec4(haze(vec3(0.0), vWorld, far), far);
}
`;

/** The monitor. Its page is drawn once; what has been typed so far is revealed cell by cell. */
export const monitorFragment = /* glsl */ `
precision highp float;
${COLOR}${UNTONE}
uniform sampler2D tPage;
uniform sampler2D tGuest;  // what the visitor types on their own keyboard
uniform vec4 uCaret;       // column, row, brightness, row of the visitor's line
uniform vec2 uGrid;
uniform vec3 uGlow;
uniform vec3 uEye;
uniform float uSharp;     // the lens is told that the page is this close, so that it can be read
in vec3 vWorld;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec2 cell = vec2(vUv.x, 1.0 - vUv.y) * uGrid;
  vec2 at = floor(cell);
  float typed = at.y < uCaret.y - 0.5 || (at.y < uCaret.y + 0.5 && at.x < uCaret.x - 0.5) ? 1.0 : 0.0;
  float ink = texture(tPage, vUv).r * typed;
  vec2 guest = vec2(vUv.x, 1.0 - (cell.y - uCaret.w));
  if (guest.y > 0.0 && guest.y < 1.0) ink = max(ink, texture(tGuest, guest).r);
  vec2 q = vUv - 0.5;
  vec3 paper = uGlow * (1.03 - dot(q, q) * 0.42);
  vec3 color = mix(paper, vec3(0.004), ink);
  vec2 c = (cell - uCaret.xy - vec2(0.42, 0.5)) / vec2(0.30, 0.42);
  color = mix(color, vec3(1.6, 0.014, 0.045), step(max(abs(c.x), abs(c.y)), 1.0) * uCaret.z);
  outColor = vec4(color, uSharp);
}
`;

/** A light in the street: small, round, far too bright, so that the lens turns it into a disc. */
export const carVertex = /* glsl */ `
precision highp float;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec2 uResolution;
in vec3 position;
in vec4 iSpot;
in vec4 iTint;
out vec2 vAt;
out vec3 vTint;
void main() {
  vec4 eye = viewMatrix * vec4(iSpot.x, 0.075, iSpot.y, 1.0);
  float pixel = -eye.z / (projectionMatrix[1][1] * uResolution.y * 0.5);
  float size = 0.055, seen = max(size, pixel * 1.3);
  eye.xy += position.xy * seen * vec2(1.25, 1.0);
  vAt = position.xy;
  // The bands that light the streets are not lamps.
  vTint = iTint.a > 0.5 ? vec3(0.0) : iTint.rgb * (size * size) / (seen * seen);
  gl_Position = iTint.a > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * eye;
}
`;
export const carFragment = /* glsl */ `
precision highp float;
in vec2 vAt;
in vec3 vTint;
out vec4 outColor;
void main() {
  float d = dot(vAt, vAt);
  outColor = vec4(vTint * 7.0 * smoothstep(1.0, 0.25, d), 0.0);
}
`;

/** The same lights painted from above into the map that lights the city. */
export const splatVertex = /* glsl */ `
precision highp float;
uniform vec4 uMap;
in vec3 position;
in vec4 iSpot;
in vec4 iTint;
out vec2 vAt;
out vec4 vTint;
void main() {
  vAt = position.xy;
  vTint = iTint;
  gl_Position = vec4((iSpot.xy + position.xy * iSpot.zw - uMap.xy) * uMap.zw * 2.0 - 1.0, 0.0, 1.0);
}
`;
export const splatFragment = /* glsl */ `
precision highp float;
in vec2 vAt;
in vec4 vTint;
out vec4 outColor;
void main() {
  vec2 q = vAt * vAt;
  vec2 soft = (exp(-3.5 * q) - 0.03) / 0.97;
  vec2 band = 1.0 - q * q * q * q;
  float x = vTint.a > 0.5 && vTint.a < 1.5 ? band.x : soft.x;
  float y = vTint.a > 1.5 ? band.y : soft.y;
  outColor = vec4(vTint.rgb * max(x, 0.0) * max(y, 0.0), 1.0);
}
`;

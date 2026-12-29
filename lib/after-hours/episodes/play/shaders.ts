import { NOISE } from '../../glsl';
import { RAMP_DEFINES, FADE_STEPS, FIRST_UNLIT_RAMP } from './palette';
import { INLAND_GLSL } from './terrain';

export const TORCH_COUNT = 8;

/**
 * Nothing here outputs a colour. The world pass writes, per low-res pixel:
 *   r ramp, g light level 0..1, b how much of that light is fire, a object id.
 * The resolve pass turns that into palette entries, outlines and rim light.
 */
export const VOXEL_VERTEX = /* glsl */ `
in vec4 aInfo;
#ifdef USE_INSTANCING
in vec3 aMeta;
#endif
uniform float uTime;
flat out int vRamp;
flat out float vId;
flat out float vFlash;
flat out vec3 vNormal;
out float vAo;
out vec3 vWorld;
void main() {
  int packed = int(aInfo.y + 0.5);
  int face = packed / 4;
  vAo = float(packed - face * 4) / 3.0;
  vec3 n = vec3(0.0);
  n[face / 2] = (face % 2 == 0) ? 1.0 : -1.0;
  vec4 local = vec4(position, 1.0);
  vId = aInfo.z;
  vFlash = 0.0;
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
    n = mat3(instanceMatrix) * n;
    vId = aMeta.x;
    vFlash = aMeta.y;
  #endif
  vRamp = int(aInfo.x + 0.5);
  #ifdef USE_INSTANCING
    if (aMeta.z > 0.5) vRamp = int(aMeta.z - 0.5);
  #endif
  vec4 world = modelMatrix * local;
  if (aInfo.w > 127.5) {
    float s = (aInfo.w - 128.0) / 127.0;
    float w = uTime * 5.0 - position.y * 0.28 - position.x * 0.5 + world.z * 0.3;
    world.xyz += vec3(sin(w * 0.7) * 0.8, cos(w) * 0.5, sin(w) * 1.5) * s;
  } else if (aInfo.w > 0.5) {
    float s = aInfo.w / 127.0;
    float w = uTime * 0.9 + world.x * 0.02 + world.z * 0.031;
    world.x -= (sin(w) + 0.45 * sin(w * 2.3 + 1.0) + 0.6) * s * 3.0;
    world.y += sin(w * 1.7 + world.x * 0.12) * s * 0.9;
  }
  vNormal = mat3(modelMatrix) * n;
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const SHADOW_FRAGMENT = /* glsl */ `
out vec4 outData;
void main() { outData = vec4(1.0); }
`;

const LIGHTS = /* glsl */ `
uniform sampler2D tShadow;
uniform mat4 uShadowMatrix;
uniform vec3 uMoonDir;
uniform vec4 uTorch[${TORCH_COUNT}];
uniform vec4 uFlare;
uniform float uDawn;
float moonlight(vec3 p, vec3 n) {
  float facing = max(dot(n, uMoonDir), 0.0);
  if (facing <= 0.0) return 0.0;
  vec3 s = (uShadowMatrix * vec4(p + n * 0.35 + uMoonDir * 0.5, 1.0)).xyz;
  if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) return facing;
  return facing * step(s.z, texture(tShadow, s.xy).r + 0.0008);
}
float fire(vec4 torch, vec3 p, vec3 n, float reach) {
  vec3 to = torch.xyz - p;
  float d = length(to);
  float fall = max(0.0, 1.0 - d / reach);
  return torch.w * fall * fall * (0.42 + 0.58 * max(dot(n, to / max(d, 0.001)), 0.0));
}
// The moon finds the middle of the beach and leaves the edges of the frame to the dark.
float pool(vec3 p) { return mix(0.5, 1.0, smoothstep(112.0, 40.0, length(vec2(p.x + 2.0, (p.z + 6.0) * 1.25)))); }
// x level, y warmth
vec2 lightAt(vec3 p, vec3 n, float ao) {
  float ambient = (0.35 + 0.13 * n.y + 0.07 * n.z + 0.05 * n.x) * mix(0.62, 1.0, ao);
  float moon = moonlight(p, n) * 0.5;
  float dim = pool(p) * uDawn;
  float warm = fire(uFlare, p, n, 46.0);
  for (int i = 0; i < ${TORCH_COUNT}; i++) warm += fire(uTorch[i], p, n, 40.0);
  return vec2((ambient + moon) * dim + warm * 0.6 * uDawn, clamp(warm * 2.1 - moon * 0.45, 0.0, 1.0));
}
`;

const HEAD = /* glsl */ `
precision highp float;
precision highp int;
${RAMP_DEFINES}
layout(location = 0) out vec4 outData;
uniform float uTime;
vec4 pack(int ramp, float level, float warm, float id) {
  return vec4(float(ramp) / 255.0, clamp(level, 0.0, 1.0), clamp(warm, 0.0, 1.0), id / 255.0);
}
`;

export const VOXEL_FRAGMENT = /* glsl */ `
${HEAD}
${LIGHTS}
flat in int vRamp;
flat in float vId;
flat in float vFlash;
flat in vec3 vNormal;
in float vAo;
in vec3 vWorld;
void main() {
  if (vFlash > 0.5) { outData = pack(R_WHITE, 1.0, 0.0, vId); return; }
  vec3 n = normalize(vNormal);
  if (vRamp >= ${FIRST_UNLIT_RAMP}) { outData = pack(vRamp, 0.62 + 0.22 * n.y + 0.1 * n.z, 0.0, vId); return; }
  if (vId > 39.5 && vId < 43.5) {
    // The spire and its figure stand in open moonlight, away from the beach.
    float lit = 0.34 + 0.13 * n.y + 0.07 * n.z + 0.05 * n.x + max(dot(n, uMoonDir), 0.0) * 0.4;
    outData = pack(vRamp, lit * mix(0.68, 1.0, vAo), 0.0, vId);
    return;
  }
  vec2 light = lightAt(vWorld, n, vAo);
  outData = pack(vRamp, light.x, light.y, vId);
}
`;

export const TERRAIN_FRAGMENT = /* glsl */ `
${HEAD}
${LIGHTS}
${NOISE}
${INLAND_GLSL}
uniform vec4 uMark; // x, lane z, strength, pulse
uniform vec2 uAway;
uniform float uHorizon;
flat in int vRamp;
flat in vec3 vNormal;
in float vAo;
in vec3 vWorld;
void main() {
  if (dot(vWorld.xz, uAway) > uHorizon - 2.0) discard;
  vec3 n = vNormal;
  vec2 light = lightAt(vWorld, n, vAo);
  vec2 grid = floor(vWorld.xz + 0.01);
  int ramp = vRamp;
  float level = light.x;
  float d = inland(grid);
  if (n.y > 0.5) {
    float grain = hash21(grid);
    float ripple = sin(grid.x * 0.55 + sin(grid.y * 0.16) * 2.4 + valueNoise(grid * 0.06) * 5.0);
    if (ramp == R_SAND) {
      level += ripple > 0.72 ? -0.05 : 0.0;
      level += (valueNoise(grid * 0.045) - 0.5) * 0.16;
      // Trodden sand where the lines have been fighting.
      float trod = smoothstep(60.0, 44.0, abs(grid.y)) * smoothstep(62.0, 10.0, abs(grid.x + 4.0));
      level -= step(0.86, valueNoise(grid * 0.42)) * 0.13 * trod;
      level += step(0.992, grain) * 0.18;
    } else {
      level += (valueNoise(grid * 0.35) - 0.5) * 0.3 + step(0.9, grain) * 0.14;
    }
    float runup = 4.0 + 3.0 * sin(uTime * 0.7 + grid.y * 0.07) + 1.8 * sin(uTime * 0.43 - grid.y * 0.045);
    if (d < runup) {
      float edge = runup - d;
      bool lace = valueNoise(grid * 0.5 + uTime * 0.12) > 0.66 && edge < 7.0;
      if (edge < 1.7 || lace) { ramp = R_FOAM; level = level + 0.08; }
      else { ramp = R_SEA; level = level * 0.62 + 0.12; }
    } else if (d < 11.0) {
      ramp = R_WET;
      level += d > 9.5 && grain > 0.5 ? 0.1 : 0.0;
    }
    // Two chevrons blink ahead of the bracket: this way, toward the sea.
    float across = abs(vWorld.z - uMark.y);
    float along = vWorld.x - uMark.x;
    if (uMark.z > 0.5 && across < 6.0) {
      for (int i = 0; i < 2; i++) {
        float v = along - 27.0 - float(i) * 7.0 + across;
        float beat = step(fract(uTime * 1.4 - float(i) * 0.3), 0.55);
        if (v >= 0.0 && v < 2.8) { ramp = R_MARKER; level = 0.2 + beat * 0.45 + uMark.w * 0.4; }
      }
    }
  }
  outData = pack(ramp, level, light.y, 0.0);
}
`;

export const SEA_VERTEX = /* glsl */ `
in vec2 aCell;
in float aFace;
uniform float uTime;
uniform float uCell;
uniform float uHorizon;
uniform vec2 uAway;
flat out vec2 vCell;
flat out float vLift;
flat out int vFace;
out vec3 vWorld;
${INLAND_GLSL}
void main() {
  vec2 c = aCell + uCell * 0.5;
  float calm = smoothstep(uHorizon, uHorizon - 60.0, dot(c, uAway)) * smoothstep(0.0, 16.0, -inland(c));
  float lift = sin(c.x * 0.13 + c.y * 0.05 + uTime * 0.85) + 0.8 * sin(c.y * 0.17 - c.x * 0.06 - uTime * 0.62) + 0.5 * sin((c.x + c.y) * 0.31 + uTime * 1.3);
  lift = floor(lift * calm * 1.7 + 0.5) * 0.5;
  vec3 world = vec3(aCell.x + position.x * uCell, position.y > 0.5 ? lift - 0.6 : -5.0, aCell.y + position.z * uCell);
  vCell = aCell / uCell;
  vLift = lift;
  vFace = int(aFace + 0.5);
  vWorld = world;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

export const SEA_FRAGMENT = /* glsl */ `
${HEAD}
${LIGHTS}
${NOISE}
${INLAND_GLSL}
uniform float uHorizon;
uniform float uMoonSide;
uniform vec2 uAway;
uniform vec2 uRight;
flat in vec2 vCell;
flat in float vLift;
flat in int vFace;
in vec3 vWorld;
void main() {
  float depth = dot(vWorld.xz, uAway);
  if (depth > uHorizon) discard;
  float side = dot(vWorld.xz, uRight);
  float far = clamp(depth / uHorizon, 0.0, 1.0);
  vec3 n = vFace == 2 ? vec3(0.0, 1.0, 0.0) : vFace == 1 ? vec3(-1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
  float warm = fire(uFlare, vWorld, n, 46.0);
  for (int i = 0; i < ${TORCH_COUNT}; i++) warm += fire(uTorch[i], vWorld, n, 40.0);
  int ramp = R_SEA;
  float level = 0.3 + vLift * 0.085 - (vFace == 2 ? 0.0 : 0.16);
  level += (valueNoise(vec2(side * 0.05, depth * 0.16) + uTime * 0.05) - 0.5) * 0.24;
  if (vFace == 2) {
    // Long flat dashes that tighten toward the horizon, the pixel-art shorthand for distance.
    float squeeze = mix(1.7, 0.75, far);
    float row = floor(depth / squeeze);
    float dash = hash21(vec2(floor(side / mix(5.0, 9.0, hash11(row)) + row * 3.7), row));
    float beat = fract(dash * 7.0 + uTime * 0.22 + hash11(row) );
    if (dash > 0.82 && beat < 0.55) level += 0.17;
    // Moon road.
    float road = exp(-pow((side - uMoonSide) / mix(20.0, 11.0, far), 2.0)) * smoothstep(-70.0, 30.0, depth);
    float glint = hash21(vec2(floor((side + row * 5.3) / 4.0), row + floor(uTime * 2.2 + dash * 6.0) * 17.0));
    if (glint < road * mix(0.26, 0.6, far)) { ramp = R_FOAM; level = 0.46 + road * 0.5; }
    // Breakers walk toward the sand.
    float off = -inland(floor(vWorld.xz + 0.01));
    if (off < 34.0) {
      vec2 g = floor(vWorld.xz + 0.01);
      float crest = fract(off / 15.0 + uTime * 0.13 + valueNoise(g * 0.035) * 0.8);
      float torn = valueNoise(g * 0.4 + uTime * 0.2);
      if (crest < 0.13 && torn > 0.32 + off * 0.012) { ramp = R_FOAM; level = 0.62 + crest * 1.5; }
      else if (crest < 0.3) level += 0.1;
      else if (off < 7.0) level += 0.12;
    }
  }
  outData = pack(ramp, level + warm * 0.4, warm * 1.3, 0.0);
}
`;

/** Sword trails: a flat crescent that opens and closes with `aSwing.w`. */
export const ARC_VERTEX = /* glsl */ `
in vec4 aPlace; // xyz centre, radius
in vec4 aSwing; // facing, tilt, start angle, age 0..1
out vec2 vArc;
flat out float vAge;
void main() {
  float a = aSwing.z - position.x * 2.6;
  float r = aPlace.w * mix(0.62, 1.0, position.y);
  vec3 p = vec3(cos(a) * r * aSwing.x, sin(a) * r * cos(aSwing.y), sin(a) * r * sin(aSwing.y));
  vArc = position.xy;
  vAge = aSwing.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(aPlace.xyz + p, 1.0);
}
`;
export const ARC_FRAGMENT = /* glsl */ `
${HEAD}
in vec2 vArc;
flat in float vAge;
void main() {
  float head = min(1.0, vAge * 5.0);
  float tail = smoothstep(0.4, 1.0, vAge);
  float along = (vArc.x - tail) / max(head - tail, 0.001);
  if (along < 0.0 || along > 1.0 || abs(vArc.y - 0.62) > 0.4 * along) discard;
  outData = pack(R_FOAM, 0.55 + 0.45 * along, 0.0, 0.0);
}
`;

/** Embers over the torches and fireflies in the palms, one pixel each. */
export const SPARK_VERTEX = /* glsl */ `
in vec2 aSeed; // kind (0 ember, 1 firefly), phase
uniform float uTime;
uniform float uDot;
flat out float vKind;
flat out float vLife;
void main() {
  vec3 p = position;
  float aPhase = aSeed.y;
  float t = uTime * mix(0.22, 0.09, aSeed.x) + aPhase;
  float life = fract(t);
  float turn = floor(t) * 7.31 + aPhase * 40.0;
  if (aSeed.x < 0.5) {
    p.y += life * 34.0;
    p.x += sin(life * 5.0 + turn) * 3.0 * life - life * life * 20.0;
    p.z += cos(life * 4.0 + turn) * 3.0 * life;
    vLife = 1.0 - life;
  } else {
    p += vec3(sin(t * 5.0 + turn) * 7.0, sin(t * 7.0 + aPhase * 9.0) * 3.0, cos(t * 4.0 + turn) * 6.0);
    vLife = smoothstep(0.1, 0.5, sin(uTime * 1.6 + aPhase * 50.0));
  }
  vKind = aSeed.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_PointSize = uDot;
}
`;
export const SPARK_FRAGMENT = /* glsl */ `
${HEAD}
flat in float vKind;
flat in float vLife;
void main() {
  if (vLife < 0.12) discard;
  outData = vKind < 0.5 ? pack(R_GLOW, 0.12 + vLife * 0.7, 0.0, 0.0) : pack(R_LEAF, 0.95, 0.0, 0.0);
}
`;

const DITHER = /* glsl */ `
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
`;

export const RESOLVE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
out vec4 outColor;
uniform sampler2D tData;
uniform sampler2D tDepth;
uniform sampler2D tRamp;
uniform sampler2D tPalette;
uniform vec2 uSize;
uniform float uUnit;      // low-res pixels per world unit
uniform vec3 uMoon;       // centre in pixels, radius in units
uniform float uHorizonY;  // pixels
uniform float uTime;
uniform float uGeneration;
uniform float uFade;
uniform float uDepthRange;
${RAMP_DEFINES}
${NOISE}
${DITHER}

// Returns a palette index. The first ten colours are the sky ramp.
int sky(vec2 p) {
  vec2 s = (p - uMoon.xy) / uUnit;
  float up = (p.y - uHorizonY) / uUnit;
  if (up < 0.0) return 10;
  float r = length(s) / uMoon.z;
  float dither = bayer8(p);
  if (uGeneration < 1.5) dither = 0.5 + (dither - 0.5) * 0.45;
  float glow = 1.0 + max(0.0, 2.7 * exp(-up / 13.0) + 2.4 * exp(-max(r - 1.0, 0.0) * 1.7) - 0.3);

  float drift = uTime * 0.35;
  // Clouds keep below the middle of the moon, so its face stays clear.
  float band = smoothstep(4.0, 14.0, up) * smoothstep(0.2, -0.75, s.y / uMoon.z) * 1.04;
  vec2 q = vec2((s.x + drift) * 0.022, up * 0.13);
  float cloud = fbm(q) * band;
  float above = fbm(q + vec2(-0.012, 0.16)) * band;
  bool covered = cloud > 0.44;

  if (r < 1.0) {
    float maria = fbm(s / uMoon.z * 1.9 + vec2(4.3, 1.7));
    float tone = 9.45 - smoothstep(0.42, 0.62, maria) * 1.15 - smoothstep(0.7, 1.0, r) * 0.55 * step(s.x + s.y, 4.0);
    for (int i = 0; i < 5; i++) {
      vec2 c = (hash22(vec2(float(i), 3.7)) - 0.5) * 1.3;
      float k = length(s / uMoon.z - c) / (0.06 + 0.09 * hash11(float(i) + 2.0));
      if (k < 1.0) tone -= 0.55; else if (k < 1.3 && s.y / uMoon.z > c.y) tone += 0.4;
    }
    if (!covered) return int(clamp(floor(tone + (dither - 0.5) * 0.6), 7.0, 9.0));
    return above < 0.44 ? 7 : 5;
  }
  if (covered) {
    float lit = exp(-max(r - 1.0, 0.0) * 0.9);
    if (above < 0.44 && lit > 0.12) return int(floor(2.6 + lit * 3.4 + dither * 0.6));
    return int(floor(clamp(1.3 + lit * 1.9 + 1.2 * exp(-up / 14.0), 0.0, 5.0) + dither * 0.7));
  }

  // Far islands.
  float ridge = 2.0 + 9.0 * valueNoise(vec2(s.x * 0.03 + 9.0, 1.0)) * smoothstep(20.0, 80.0, abs(s.x + 12.0)) + 1.5 * valueNoise(vec2(s.x * 0.17, 4.0));
  if (up < ridge) {
    vec2 lamp = floor(vec2(s.x * 0.8, up * 0.9));
    if (hash21(lamp + 5.0) > 0.985 && up < 3.0) return 24;
    return up < 1.2 ? 3 : 2;
  }

  // One pixel stars on a grid that travels with the sky, not the screen.
  vec2 field = (p - uMoon.xy) / (uUnit * 8.0);
  vec2 home = floor(field);
  vec2 seat = floor((home + 0.15 + 0.7 * hash22(home)) * uUnit * 8.0);
  float pick = hash21(home + 31.0);
  if (pick > 0.6 && r > 1.5 && all(equal(floor(p - uMoon.xy), seat))) {
    float twinkle = 0.5 + 0.5 * sin(uTime * (0.8 + pick * 2.0) + pick * 90.0);
    return pick > 0.94 ? (twinkle > 0.3 ? 8 : 6) : pick > 0.78 ? (twinkle > 0.35 ? 6 : 5) : 4;
  }
  return int(clamp(floor(glow + dither), 1.0, 7.0));
}

int rampOf(vec4 g) { return int(g.r * 255.0 + 0.5); }

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 last = ivec2(uSize) - 1;
  vec4 here = texelFetch(tData, p, 0);
  int ramp = rampOf(here);
  int index;
  if (ramp == R_SKY) {
    index = sky(gl_FragCoord.xy);
  } else {
    float z = texelFetch(tDepth, p, 0).r * uDepthRange;
    float level = here.g;
    float warm = here.b;
    bool outline = false;
    bool rim = false;
    for (int i = 0; i < 4; i++) {
      ivec2 o = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(0, 1) : i == 2 ? ivec2(-1, 0) : ivec2(0, -1);
      ivec2 q = clamp(p + o, ivec2(0), last);
      vec4 there = texelFetch(tData, q, 0);
      if (ramp != R_MARKER && rampOf(there) == R_MARKER) outline = true;
      if (there.a == here.a) continue;
      float gap = z - texelFetch(tDepth, q, 0).r * uDepthRange;
      if (there.a > 0.0 && gap > 0.6) outline = true;
      if (here.a > 0.0 && i < 2 && gap < -2.0) rim = true;
    }
    if (outline && ramp != R_WHITE && ramp < R_GLOW) {
      index = warm > 0.45 ? 20 : (ramp == R_SEA || ramp == R_FOAM ? 10 : 0);
    } else {
      if (rim && ramp < R_GLOW) { level = min(1.0, level + 0.3); warm *= 0.6; }
      float dither = bayer4(gl_FragCoord.xy) + 0.03;
      bool smoothRamp = ramp == R_SAND || ramp == R_WET || ramp == R_ROCK || ramp == R_GRASS;
      float amount = smoothRamp ? 1.0 : ramp == R_SEA ? 0.55 : 0.25;
      int step8 = int(clamp(floor(level * 8.0 + (dither - 0.5) * amount), 0.0, 7.0));
      bool lit = warm > (smoothRamp ? 0.12 + dither * 0.55 : 0.34);
      index = int(texelFetch(tRamp, ivec2(step8 + (lit ? 8 : 0), ramp), 0).r * 255.0 + 0.5);
    }
  }
  // Whole steps, undithered: old palettes faded all at once.
  float fade = clamp(floor(uFade * ${(FADE_STEPS - 1).toFixed(1)} + 0.5), 0.0, ${(FADE_STEPS - 1).toFixed(1)});
  outColor = vec4(texelFetch(tPalette, ivec2(index, int(uGeneration) * ${FADE_STEPS} + int(fade)), 0).rgb, 1.0);
}
`;

export const UPSCALE_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tImage;
uniform vec2 uScreen;
uniform vec2 uOffset;
uniform float uScale;
void main() {
  vec2 at = (floor(vUv * uScreen) + uOffset) / uScale;
  vec3 c = texelFetch(tImage, ivec2(at), 0).rgb;
  // Big early pixels get the thin dark lattice of an old handheld screen.
  vec2 inside = fract(at) * uScale;
  if (uScale > 7.0 && (inside.x < 1.0 || inside.y < 1.0)) c *= 0.82;
  outColor = vec4(c, 1.0);
}
`;

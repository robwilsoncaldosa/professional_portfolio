import { COLOR, NOISE } from '../../glsl';
import { MEET, MEET_GLSL, meetingNumber } from '../../meet';

// Balay-Balay in one look: a real room, almost no light, film grain. One worn
// flashlight, one lamp inside the blankets, three candles and a blue night outside.

/** Gives the blankets a little life, and lets a knuckle push into them. */
const CLOTH = /* glsl */ `
uniform float uCloth;
uniform float uTime;
uniform vec4 uKnock;   // where, and how far the cloth is pushed
uniform float uShake;
vec3 drape(vec3 p, vec3 n) {
  if (uCloth < 0.5) return p;
  float hang = smoothstep(0.02, 0.5, p.y);
  float d = distance(p, uKnock.xyz);
  p += n * uKnock.w * exp(-d * d * 26.0);
  p += n * hang * (sin(uTime * 1.05 + p.z * 1.4) * 0.007 + sin(d * 17.0 - uTime * 26.0) * exp(-d * 2.6) * uShake * 0.018);
  return p;
}
`;

export const ROOM_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 normal;
in vec2 uv;
in vec4 color;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
${CLOTH}
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
out vec3 vTint;
flat out float vLayer;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  world.xyz = drape(world.xyz, vNormal);
  vWorld = world.xyz;
  vUv = vec2(uv.x, 1.0 - uv.y);
  vTint = color.rgb * color.rgb * 4.0;
  vLayer = floor(color.a * 255.0 + 0.5);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const DEPTH_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }
`;
export const DEPTH_FRAGMENT = /* glsl */ `
precision highp float;
out vec4 outColor;
void main() { outColor = vec4(1.0); }
`;

/** The reflector is old: a hard spot, a dark gap, a ring, one dull side and a dent in the glass. Same numbers as in the game. */
const TORCH = /* glsl */ `
uniform vec4 uTorch;    // place and power
uniform vec3 uTorchX;
uniform vec3 uTorchY;
uniform vec3 uTorchZ;
vec3 worn(vec3 at) {
  vec3 d = at - uTorch.xyz;
  float z = dot(d, uTorchZ);
  if (z < 0.05) return vec3(0.0);
  vec2 p = vec2(dot(d, uTorchX), dot(d, uTorchY)) / z * 1.80;
  float reach = 1.0 - smoothstep(0.62, 1.0, length(p));
  if (reach <= 0.0) return vec3(0.0);
  vec2 o = p + vec2(-0.05, 0.04), dent = p - vec2(0.27, 0.20);
  float r = length(o), a = atan(o.y, o.x), g = (r - 0.33) * 9.0, h = (r - 0.56 + 0.025 * sin(a * 3.0 + 0.7)) * 12.0;
  float b = 0.72 + 0.95 * exp(-r * r * 22.0) - 0.30 * exp(-g * g) + 0.42 * exp(-h * h);
  b *= 1.0 - 0.30 * smoothstep(0.1, 0.5, r) * clamp(sin(a - 2.2) * 0.5 + 0.5, 0.0, 1.0);
  b *= 1.0 - 0.45 * exp(-dot(dent, dent) * 130.0);
  vec3 tint = mix(vec3(1.05, 0.92, 0.76), vec3(1.0, 1.0, 0.98), clamp(exp(-r * r * 14.0) + 0.55 * exp(-h * h), 0.0, 1.0));
  float near = dot(d, d);
  return vec3(1.0, 0.9, 0.74) * tint * max(b, 0.0) * reach * uTorch.w / (near + 1.6);
}
`;

export const ROOM_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2DArray;
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec3 vTint;
flat in float vLayer;
out vec4 outColor;
uniform sampler2DArray tCloth;
uniform sampler2D tTorchDepth;
uniform sampler2D tLampDepth;
uniform mat4 uTorchMatrix;
uniform mat4 uLampMatrix;
uniform vec3 cameraPosition;
uniform vec4 uLamp;      // place and power
uniform vec4 uCandle;    // place and power
uniform float uCloth;
uniform float uNight;
${COLOR}
${NOISE}
${TORCH}

const vec2 DISC[8] = vec2[8](vec2(-0.7, 0.2), vec2(0.5, 0.75), vec2(0.1, -0.35), vec2(0.85, -0.2), vec2(-0.4, -0.8), vec2(-0.2, 0.9), vec2(0.45, -0.85), vec2(-0.95, -0.35));
float shade(sampler2D map, mat4 matrix, vec3 at, float width, float bias) {
  vec4 q = matrix * vec4(at, 1.0);
  if (q.w <= 0.0) return 1.0;
  vec3 s = q.xyz / q.w * 0.5 + 0.5;
  if (any(lessThan(s.xy, vec2(0.002))) || any(greaterThan(s.xy, vec2(0.998)))) return 1.0;
  float angle = hash21(gl_FragCoord.xy) * 6.2832, light = 0.0;
  mat2 spin = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  for (int i = 0; i < 8; i++) light += step(s.z - bias / q.w, texture(map, s.xy + spin * DISC[i] * width).r);
  return light / 8.0;
}

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 base = vTint;
  float gloss = 18.0, sheen = 0.03;
  if (vLayer < 200.0) {
    vec4 t = texture(tCloth, vec3(vUv, vLayer));
    base *= t.rgb;
    // Lean the surface by how bright the picture is: cracks, weave and grain catch the light.
    vec2 dx = dFdx(vUv), dy = dFdy(vUv);
    float h = luma(t.rgb), hx = luma(texture(tCloth, vec3(vUv + dx, vLayer)).rgb) - h, hy = luma(texture(tCloth, vec3(vUv + dy, vLayer)).rgb) - h;
    vec3 px = dFdx(vWorld), py = dFdy(vWorld);
    vec3 r1 = cross(py, n), r2 = cross(n, px);
    float det = dot(px, r1);
    float depth = vLayer > 5.5 && vLayer < 6.5 ? 0.05 : vLayer < 5.5 ? 0.009 : 0.020;
    n = normalize(abs(det) * n - sign(det) * depth * (hx * r1 + hy * r2));
    if (vLayer > 5.5 && vLayer < 6.5) { gloss = 70.0; sheen = 0.42 * (0.5 + h); }
    else if (vLayer > 8.5 && vLayer < 9.5) { gloss = 34.0; sheen = 0.10; }
  } else if (vLayer < 254.5) {
    // A pane with the night behind it.
    outColor = vec4(vec3(0.034, 0.066, 0.135) * uNight * (0.75 + 0.5 * valueNoise(vWorld.zy * 3.0)), 1.0);
    return;
  }
  vec3 eye = normalize(cameraPosition - vWorld);
  vec3 light = vec3(0.0), shine = vec3(0.0);

  // The flashlight.
  vec3 beam = worn(vWorld);
  if (beam.r > 0.0) {
    vec3 l = normalize(uTorch.xyz - vWorld);
    float lit = shade(tTorchDepth, uTorchMatrix, vWorld + n * 0.012, 0.0022, 0.012);
    light += beam * lit * (uCloth > 0.5 ? 0.25 + 0.75 * max(dot(n, l), 0.0) : max(dot(n, l), 0.0));
    shine += beam * lit * pow(max(dot(n, normalize(l + eye)), 0.0), gloss) * sheen * 2.0;
  }

  // The lamp in the fort. The blankets glow from the inside; past them only the opening lets it out.
  {
    vec3 d = uLamp.xyz - vWorld;
    float q = dot(d, d);
    vec3 l = d / sqrt(q);
    float fall = uLamp.w / (q + 0.12) * (1.0 - smoothstep(9.0, 26.0, q));
    vec3 warm = vec3(1.0, 0.56, 0.24) * fall;
    float face = dot(n, l);
    if (uCloth > 0.5) {
      float inside = step(0.0, face);
      light += warm * mix(vec3(0.62, 0.40, 0.24) * (0.35 + 0.65 * abs(face)), vec3(0.25 + 0.75 * face), inside) * 0.8;
    } else {
      vec4 s = uLampMatrix * vec4(vWorld, 1.0);
      bool ahead = s.w > 0.0 && max(abs(s.x), abs(s.y)) < s.w;
      float open_ = ahead ? shade(tLampDepth, uLampMatrix, vWorld + n * 0.01, 0.006, 0.02) : 0.0;
      float glow = 0.10 * smoothstep(0.0, 0.3, q);
      light += warm * max(face, 0.0) * (open_ + glow);
      light += warm * 0.035;
      shine += warm * open_ * pow(max(dot(n, normalize(l + eye)), 0.0), gloss) * sheen * 2.6;
    }
  }

  // Candles on the altar, and what comes in through the shutters.
  {
    vec3 d = uCandle.xyz - vWorld;
    float q = dot(d, d);
    light += vec3(1.0, 0.50, 0.18) * uCandle.w / (q + 0.05) * (0.25 + 0.75 * max(dot(n, d / sqrt(q)), 0.0)) * (1.0 - smoothstep(3.0, 9.0, q));
  }
  float window_ = max(dot(n, normalize(vec3(0.75, 0.30, 0.55))), 0.0) * 0.6 + max(dot(n, normalize(vec3(-0.5, 0.75, -0.4))), 0.0) * 0.7;
  light += vec3(0.10, 0.17, 0.44) * uNight * (0.030 + window_ * 0.075 * smoothstep(1.2, -2.6, vWorld.x));

  outColor = vec4(base * light + shine, 1.0);
}
`;

export const FLAME_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;   // which candle, as a place
in vec2 uv;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
out vec2 vAt;
flat out float vSeed;
void main() {
  vAt = uv * 2.0 - 1.0;
  vSeed = position.x * 40.0;
  vec4 view = viewMatrix * vec4(position, 1.0);
  view.xy += vAt * vec2(0.085, 0.11);
  view.x += (vAt.y + 0.6) * sin(uTime * 3.1 + vSeed) * 0.006;
  gl_Position = projectionMatrix * view;
}
`;
export const FLAME_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vAt;
flat in float vSeed;
uniform float uTime;
uniform float uPower;
out vec4 outColor;
void main() {
  vec2 p = vAt * vec2(5.2, 2.6);
  p.x += sin(vAt.y * 5.0 - uTime * 7.0 + vSeed) * 0.10 * (vAt.y + 0.5);
  float body = length(vec2(p.x * (1.0 + max(p.y, 0.0) * 1.3), p.y * (p.y > 0.0 ? 0.62 : 1.5)));
  float flame = smoothstep(0.62, 0.20, body);
  float halo = exp(-dot(vAt, vAt) * 4.5) * 0.10 * smoothstep(1.0, 0.6, length(vAt));
  outColor = vec4((vec3(3.4, 1.9, 0.62) * flame + vec3(1.0, 0.42, 0.12) * halo) * uPower, 1.0);
}
`;

export const DUST_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec3 uEye;
uniform float uTime;
uniform float uSize;
${TORCH}
out vec3 vLight;
void main() {
  vec3 h = position;
  vec3 at = vec3(-0.6, 0.0, 0.4) + (fract(h + vec3(sin(uTime * 0.11 + h.y * 30.0) * 0.03, -uTime * 0.0045 * (0.5 + h.x), uTime * 0.004)) - vec3(0.5, 0.0, 0.5)) * vec3(4.4, 2.3, 4.2);
  float away = distance(at, uEye);
  vLight = worn(at) * smoothstep(0.35, 0.9, away) * (0.3 + 0.7 * fract(h.x * 91.0));
  vec4 view = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp(uSize * (0.5 + fract(h.z * 57.0)) / away, 1.0, 16.0);
}
`;
export const DUST_FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vLight;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  outColor = vec4(vLight * smoothstep(1.0, 0.1, d) * 0.16, 1.0);
}
`;

export const BLUR = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform vec2 uStep;
uniform float uCut;
void main() {
  vec3 sum = vec3(0.0);
  float weight = 0.0;
  for (int i = -4; i <= 4; i++) {
    float w = exp(-float(i * i) / 7.0);
    vec3 c = min(texture(tScene, vUv + uStep * float(i)).rgb, vec3(6.0));
    sum += max(c - uCut, 0.0) * w;
    weight += w;
  }
  outColor = vec4(sum / weight, 1.0);
}
`;

export const FILM = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene;
uniform sampler2D tGlow;
uniform float uTime;
uniform float uTall;
uniform float uGrain;
uniform vec4 uSpot;    // the circle of the flashlight: middle, radius (half screen heights), how much of it is left alone in the dark
uniform float uExact;  // 1 at the cut to the next scene
uniform float uAspect;
${COLOR}
${NOISE}
${MEET_GLSL}
void main() {
  vec2 c = vUv - 0.5;
  vec3 color = texture(tScene, vUv).rgb;
  color.r = mix(color.r, texture(tScene, vUv - c * 0.0022).r, 0.8);
  color.b = mix(color.b, texture(tScene, vUv + c * 0.0022).b, 0.8);
  color += texture(tGlow, vUv).rgb * 0.55;
  vec2 s = vec2(vUv.x, 1.0 - vUv.y);
  // The words stand in the dark part of the room. The beam may cross them, only dimmer.
  float words = uTall > 0.5 ? 1.0 - smoothstep(0.32, 0.52, s.y) : (1.0 - smoothstep(0.26, 0.52, s.x)) * (1.0 - smoothstep(0.38, 0.66, s.y));
  color *= 1.0 - words * 0.80 * (1.0 - uSpot.w);
  vec2 spot = (vUv - 0.5) * 2.0 * vec2(uAspect, 1.0) - uSpot.xy;
  color *= 1.0 - uSpot.w * smoothstep(uSpot.z, uSpot.z * 1.9, length(spot));
  color *= 1.0 - dot(c, c) * 0.75;
  color = linearToSRGB(acesFilm(color * 1.12));
  float tick = floor(uTime * 24.0);
  float grain = hash21(gl_FragCoord.xy + vec2(tick * 17.0, tick * 5.0)) + hash21(gl_FragCoord.yx * 0.5 + tick * 9.0) - 1.0;
  color += grain * uGrain * (0.022 + 0.05 * (1.0 - luma(color)) * smoothstep(0.0, 0.25, luma(color)));
  color += vec3(0.004, 0.004, 0.007);
  // Drawn at the size the beam has right now, so there is only ever one circle.
  if (uExact > 0.0) color = mix(color, meetFrame(${meetingNumber('light')}, spot * ${MEET.light.radius.toFixed(2)} / uSpot.z), uExact);
  outColor = vec4(color, 1.0);
}
`;

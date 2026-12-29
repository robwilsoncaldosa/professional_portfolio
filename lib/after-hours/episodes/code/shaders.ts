import { COLOR, NOISE } from '../../glsl';

/** Room geometry the shaders need to know about (metres). */
export const ROOM = {
  screen: { x: -0.05, y: 1.1, z: -0.42, width: 0.72, height: 0.405 },
  side: { x: 0.68, y: 1.06, z: -0.3, width: 0.54, height: 0.33, turn: -0.5 },
  lamp: [-1.08, 1.2, -0.42],
  desk: { y: 0.74, left: -1.55, right: 1.12, back: -0.8, front: 0.1 },
  window: { left: 0.04, right: 1.34, bottom: 1.39, top: 2.36 },
  rob: { x: -0.2 },
} as const;

const f = (value: number) => value.toFixed(4);
const v3 = (x: number, y: number, z: number) => `vec3(${f(x)}, ${f(y)}, ${f(z)})`;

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
out vec3 vWorld, vNormal, vView, vColor; out vec2 vSurface; out float vDepth;
void main() {
  vec4 world = modelMatrix * vec4(position + normal * surface.z * uBreath, 1.0);
  vWorld = world.xyz;
  vNormal = mat3(modelMatrix) * normal;
  vView = mat3(viewMatrix) * vNormal;
  vColor = color;
  vSurface = surface.xy;
  vec4 view = viewMatrix * world;
  vDepth = -view.z;
  gl_Position = projectionMatrix * view;
}`;

/** Lamp, two monitors and a wet window. Shadows are analytic: Rob is a capsule, the desk a slab. */
export const SURFACE_FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vWorld, vNormal, vView, vColor; in vec2 vSurface; in float vDepth;
uniform vec3 cameraPosition;
uniform float uFlicker;
${GBUFFER}
const vec3 MAIN = ${v3(ROOM.screen.x, ROOM.screen.y, ROOM.screen.z)};
const vec3 SIDE = ${v3(ROOM.side.x, ROOM.side.y, ROOM.side.z)};
const vec3 SIDE_FACE = ${v3(Math.sin(ROOM.side.turn), 0, Math.cos(ROOM.side.turn))};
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
void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  float shade = underDesk(vWorld, MAIN) * pastRob(vWorld, MAIN);
  float front = panel(n, MAIN, vec3(0.0, 0.0, 1.0), 0.12, 0.09) * shade;
  float side = panel(n, SIDE, SIDE_FACE, 0.12, 0.09) * underDesk(vWorld, SIDE);

  vec3 l = LAMP - vWorld;
  float d2 = dot(l, l);
  l /= sqrt(d2);
  float cone = smoothstep(0.28, 0.8, l.y);
  float lamp = max((dot(n, l) + 0.1) / 1.1, 0.0) * cone / (d2 + 0.03) * underDesk(vWorld, LAMP);
  // What leaves through the open top of the shade and washes up the wall.
  float up = max(dot(n, l), 0.0) * smoothstep(0.55, 0.95, -l.y) / (d2 + 0.12);

  vec3 toWindow = vec3(0.7, 1.85, -0.9) - vWorld;
  float night = max(dot(n, normalize(toWindow)) * 0.7 + 0.3, 0.0) / (1.0 + dot(toWindow, toWindow));

  vec3 light = AMBER * uFlicker * (front * 0.62 + side * 0.34);
  light += vec3(1.0, 0.57, 0.21) * (lamp * 0.2 + up * 0.15);
  // Bias light: the glow the monitors throw on the wall behind them.
  vec2 halo = (vWorld.xy - vec3(MAIN.xy, 0.0).xy) * vec2(0.8, 1.25);
  light += AMBER * 0.2 * exp(-dot(halo, halo) * 3.2) * step(vWorld.z, -0.7) * max(n.z, 0.0);
  light += vec3(0.1, 0.24, 0.3) * night * 0.3;
  light += vec3(0.02, 0.0135, 0.0085) * (0.6 + 0.4 * n.y);
  // A door left open somewhere behind the camera: just enough to model his back.
  vec3 door = vec3(-1.6, 2.1, 3.4) - vWorld;
  light += vec3(1.0, 0.64, 0.34) * max(dot(n, normalize(door)), 0.0) * mix(0.4, 1.5, step(0.65, vSurface.y)) / (1.5 + dot(door, door)) * step(-0.8, vWorld.z);

  vec3 colour = vColor * light;
  // Contour light. Physically it is the same monitors; drawn stronger so the
  // silhouette still reads when one character is four centimetres wide.
  float graze = 1.0 - abs(dot(n, v));
  vec3 toMain = normalize(MAIN - vWorld);
  float behind = max(dot(-v, toMain) * 0.5 + 0.5, 0.0);
  float wrap = max(dot(n, toMain) + 0.45, 0.0) / 1.45;
  float falloff = 1.0 / (0.7 + dot(MAIN - vWorld, MAIN - vWorld));
  colour += vec3(1.0, 0.62, 0.27) * vSurface.y * smoothstep(0.45, 0.95, graze) * wrap * behind * falloff * 1.35 * uFlicker;
  colour += vColor * vSurface.x;
  // Alpha tells the cell pass who matters: 1 is a monitor, 0.25 someone alive.
  outColor = vec4(colour, 0.25 * step(0.65, vSurface.y));
  writeShape(normalize(gl_FrontFacing ? vView : -vView), vDepth);
}`;

/** Sets one line of code at `at` (in characters), crisp when large and averaged when small. */
const TYPESET = /* glsl */ `
const vec2 SLOT = vec2(1.0 / 16.0, 1.0 / 6.0);
const vec3 GLOW = vec3(1.0, 0.52, 0.17) * 0.03;
/** Lit glass behind the text: brightest near the line being typed, which has its own band. */
vec3 ground(vec2 at, vec2 size, float row) {
  vec2 d = (at - vec2(size.x * 0.5, 7.5)) / size;
  return GLOW * (0.3 + 0.75 * exp(-dot(d, d) * 5.0) + 0.55 * step(abs(floor(at.y) - row), 0.1));
}
vec3 toned(float token) {
  float tone = token > 3.5 ? 0.4 : token > 2.5 ? 0.85 : token > 1.5 ? 1.3 : 1.0;
  return mix(vec3(1.0, 0.56, 0.19), vec3(1.0, 0.8, 0.5), step(1.2, tone)) * tone;
}
vec3 typeset(sampler2D master, vec2 token, vec2 at, vec2 dx, vec2 dy) {
  if (token.r < 0.5) return vec3(0.0);
  vec2 origin = vec2(mod(token.r, 16.0), floor(token.r / 16.0));
  dx *= SLOT; dy *= SLOT;
  float ink = textureGrad(master, (origin + clamp(fract(at), 0.03, 0.97)) * SLOT, dx, dy).r;
  float soft = clamp(max(length(dx * vec2(864.0, 576.0)), length(dy * vec2(864.0, 576.0))) * 0.7, 0.04, 1.0);
  ink = mix(smoothstep(0.5 - soft * 0.5, 0.5 + soft * 0.5, ink), ink, smoothstep(0.5, 1.0, soft));
  return toned(token.g) * ink;
}
// Brighter than the screen can show turns to paper white, never to yellow.
vec3 limit(vec3 c) {
  float peak = max(max(c.r, max(c.g, c.b)), 1.0);
  return mix(vec3(1.0, 0.9, 0.7), c / peak, 1.0 / peak);
}
vec2 tokenAt(sampler2D text, vec2 cell, vec2 size) {
  return floor(texelFetch(text, ivec2(mod(cell, size)), 0).rg * 255.0 + 0.5);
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

/** A monitor: real characters from the text texture, legible once the camera is close. */
export const SCREEN_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; in vec3 vView; in float vDepth;
uniform sampler2D tText, tMaster;
uniform vec2 uText;
uniform float uScroll, uFlicker, uGain;
${GBUFFER}
${TYPESET}
void main() {
  vec2 at = vec2(vUv.x, 1.0 - vUv.y) * uText;
  vec2 dx = dFdx(at), dy = dFdy(at);
  at.y += uScroll;
  vec3 colour = GLOW * 4.0 + typeset(tMaster, tokenAt(tText, floor(at), uText), at, dx, dy) * 1.2;
  outColor = vec4(colour * uGain * uFlicker, 1.0);
  writeShape(normalize(vView), vDepth);
}`;

/** Cebu past midnight through a wet pane: towers, the cable-stayed bridge, rain. */
export const WINDOW_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; in vec3 vView; in float vDepth;
uniform float uTime;
${NOISE}
${GBUFFER}
float towers(vec2 p, float pitch, float low, float high, float seed, out vec2 local) {
  float id = floor(p.x / pitch);
  float top = mix(low, high, hash11(id * 7.13 + seed));
  float wide = mix(0.62, 0.94, hash11(id * 3.7 + seed));
  local = vec2(fract(p.x / pitch), p.y);
  return step(local.x, wide) * step(p.y, top);
}
void main() {
  vec2 p = vec2(vUv.x * 1.25, vUv.y);
  // Water running down the glass bends what is behind it.
  float run = valueNoise(vec2(p.x * 22.0, p.y * 3.0 + uTime * 0.35));
  p.x += (run - 0.5) * 0.018;

  vec3 colour = mix(vec3(0.014, 0.05, 0.066), vec3(0.002, 0.008, 0.013), smoothstep(0.15, 0.75, p.y));
  vec2 local;
  if (towers(p, 0.2, 0.3, 0.66, 3.0, local) > 0.5) {
    colour = vec3(0.004, 0.014, 0.02);
    vec2 pane = vec2(p.x / 0.057, p.y / 0.084);
    float lit = hash21(floor(pane) + 11.0);
    vec2 g = abs(fract(pane) - 0.5);
    float on = step(0.62, lit) * step(max(g.x, g.y), 0.36);
    colour += on * mix(vec3(0.05, 0.3, 0.36), vec3(0.62, 0.34, 0.12), step(0.86, lit)) * 0.75;
  }
  // Bridge: two pylons, fans of cable, a lit deck.
  float deck = 0.2;
  for (int i = 0; i < 2; i++) {
    float x = 0.3 + float(i) * 0.6;
    float dx = abs(p.x - x);
    float mast = step(dx, 0.011 + 0.02 * (0.55 - p.y)) * step(p.y, 0.56);
    float reach = 0.25;
    float h = (p.y - deck) / 0.33;
    float fan = 0.0;
    if (dx < reach && h > 0.0 && h < 1.0 - dx / reach) fan = smoothstep(0.35, 0.05, abs(fract((h / (1.0 - dx / reach)) * 3.0) - 0.5));
    colour = mix(colour, vec3(0.12, 0.62, 0.7), mast * 0.9);
    colour += vec3(0.05, 0.3, 0.36) * fan * 0.6;
  }
  float road = smoothstep(0.016, 0.0, abs(p.y - deck));
  colour += road * mix(vec3(0.08, 0.4, 0.46), vec3(0.95, 0.42, 0.12), step(0.5, fract(p.x * 14.0 - uTime * 0.12)));
  colour *= mix(1.0, 0.25, step(p.y, deck - 0.02));
  // Broken reflections on the Mactan channel.
  colour += step(p.y, deck - 0.02) * vec3(0.05, 0.3, 0.36) * step(0.72, valueNoise(vec2(p.x * 9.0, p.y * 60.0 + uTime * 0.4)));

  // Rain: slanted strokes at two distances.
  for (int i = 0; i < 2; i++) {
    float size = i == 0 ? 11.0 : 19.0;
    vec2 q = vec2((p.x + p.y * 0.22) * size, p.y * size * 0.16 + uTime * (i == 0 ? 2.6 : 1.9) + hash11(floor((p.x + p.y * 0.22) * size) + float(i) * 9.0) * 7.0);
    float drop = step(0.55, hash21(floor(q) + float(i) * 31.0));
    float stroke = smoothstep(0.24, 0.02, abs(fract(q.x) - 0.5)) * smoothstep(0.0, 0.12, fract(q.y)) * smoothstep(0.6, 0.3, fract(q.y));
    colour += vec3(0.12, 0.46, 0.54) * drop * stroke * (i == 0 ? 0.42 : 0.2);
  }
  outColor = vec4(colour * 0.7, 0.0);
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
uniform sampler2D tColor, tEdge, tPrevious, tShapes, tEditor, tLog;
uniform vec2 uResolution, uCell;
uniform float uKeep, uSide;
uniform vec4 uEditorPlace, uLogPlace; // cell on screen, character that sits there
uniform vec4 uTextSize;
uniform vec2 uLarge;
${COLOR}
${NOISE}
${TYPESET}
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
  vec2 token;
  bool isLine = last == BAR || last == SLASH || last == BACK || last == DASH || last == UNDER;

  if (screen > 0.5) {
    bool log = centre.x > uSide;
    vec4 place = log ? uLogPlace : uEditorPlace;
    if ((log ? uLarge.y : uLarge.x) > 0.5) glyph = log ? 129.0 : 128.0;
    else {
      vec2 at = vec2(id) - place.xy + place.zw;
      vec2 size = log ? uTextSize.zw : uTextSize.xy;
      token = vec2(0.0);
      if (at.x >= 0.0 && at.y >= 0.0 && at.x < size.x && at.y < size.y) token = log ? tokenAt(tLog, at, size) : tokenAt(tEditor, at, size);
      glyph = token.r;
      ink = toned(token.g);
    }
  } else if (edge.b * (1.0 + 0.5 * alive) > (isLine ? 0.17 : 0.25)) {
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
 * here, on whole cells: the light that shows the source underneath, the
 * enter-key wave that retypes the room, and the grid getting finer.
 */
export const PAGE_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D tCoarse, tFine, tLens, tCoarseAtlas, tFineAtlas, tLensAtlas, tPage, tColor, tEditor, tLog, tMaster;
uniform mat3 uEditorPlane, uLogPlane;
uniform vec4 uTextSize;
uniform float uLogScroll;
uniform vec2 uResolution, uCoarse, uFine, uLensCell, uPage;
uniform vec3 uFront;      // centre in pixels, radius
uniform vec4 uLight;      // centre in pixels, radius, strength
uniform vec4 uWaves[3];   // centre in pixels, scramble radius, resolve radius
uniform float uReveal, uTime, uGlyphs, uPixel;
uniform vec4 uCalm;       // axis (0 x, 1 y), from, to, darkest
${COLOR}
${NOISE}
${TYPESET}

vec2 onGlass(mat3 plane, vec2 size) {
  vec3 q = plane * vec3(vUv * 2.0 - 1.0, 1.0);
  return vec2(q.x / q.z, 1.0 - q.y / q.z) * size;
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

  vec2 lensId = floor(pixel / uLensCell);
  vec2 lensCentre = (lensId + 0.5) * uLensCell;
  float beam = uLight.w * smoothstep(uLight.z, uLight.z * 0.5, distance(lensCentre, uLight.xy) + (hash21(lensId) - 0.5) * uLight.z * 0.28);
  bool lens = beam > 0.12 && textureLod(tColor, vec2(lensCentre.x, uResolution.y - lensCentre.y) / uResolution, 0.0).a < 0.5;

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

  // The cursor is a lamp held over the source. Between the words the room stays.
  if (lens) {
    float pane = floor(id.x / uPage.x);
    ivec2 at = ivec2(mod(id.x, uPage.x), mod(id.y + pane * 23.0, uPage.y));
    vec2 token = floor(texelFetch(tPage, at, 0).rg * 255.0 + 0.5);
    if (token.r > 0.5) {
      glyph = token.r;
      colour = (toned(token.g) * 0.8 + colour * 0.7) * mix(0.3, 1.0, beam);
      gain = 1.0;
    } else gain *= 0.45;
  } else gain *= 1.0 + 0.7 * uLight.w * smoothstep(uLight.z * 1.9, uLight.z * 0.7, distance(centre, uLight.xy));

  // Enter key: everything the ring crosses is typed again, centre first.
  float flash = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 wave = uWaves[i];
    if (wave.z <= 0.0) continue;
    float d = distance(centre, wave.xy) + (seed - 0.5) * 46.0 * uPixel;
    if (d < wave.z && d > wave.w && glyph < 127.5) {
      glyph = 1.0 + floor(hash21(id + floor(uTime * 24.0 + seed * 5.0) * 7.0) * 93.0);
      colour = max(colour, vec3(0.055, 0.028, 0.01));
      flash += exp(-(wave.z - d) / (70.0 * uPixel)) * 0.9 + exp(-(d - wave.w) / (26.0 * uPixel)) * 0.35;
    }
  }
  colour += vec3(1.0, 0.56, 0.2) * min(flash, 1.0) * 0.55;

  vec2 onEditor = onGlass(uEditorPlane, uTextSize.xy), onLog = onGlass(uLogPlane, uTextSize.zw);
  vec4 slopeEditor = vec4(dFdx(onEditor), dFdy(onEditor)), slopeLog = vec4(dFdx(onLog), dFdy(onLog));
  float shape = glyph > 127.5 ? 0.0 : lens ? ink(tLensAtlas, cell, pixel, glyph) : fine ? ink(tFineAtlas, cell, pixel, glyph) : ink(tCoarseAtlas, cell, pixel, glyph);
  // New, finer characters glow for a moment where the front has just passed.
  if (!lens) gain *= 1.0 + 0.8 * exp(-max(ahead, 0.0) / (60.0 * uPixel)) * step(0.0, ahead) * step(1.0, uFront.z);

  vec3 page = limit(colour * gain * 1.15) * shape;
  if (glyph > 128.5) page = typeset(tMaster, tokenAt(tLog, floor(onLog + vec2(0.0, uLogScroll)), uTextSize.zw), onLog, slopeLog.xy, slopeLog.zw) * 0.8;
  else if (glyph > 127.5) page = typeset(tMaster, tokenAt(tEditor, floor(onEditor), uTextSize.xy), onEditor, slopeEditor.xy, slopeEditor.zw);
  vec4 under = textureLod(tColor, vUv, 1.0);
  bool inEditor = onEditor.x > -1.0 && onEditor.x < uTextSize.x + 0.5;
  vec3 glass = inEditor ? ground(onEditor, uTextSize.xy, glyph > 127.5 ? 7.0 : -1.0) : ground(onLog, uTextSize.zw, -1.0);
  page += mix(under.rgb * 0.035, glass, smoothstep(0.4, 0.6, under.a)) * smoothstep(0.1, 0.7, uReveal);
  // Light bleeding in the phosphor.
  vec3 haze = textureLod(tColor, vUv, 5.0).rgb * 0.5 + textureLod(tColor, vUv, 6.5).rgb * 0.5;
  page += haze * vec3(0.05, 0.042, 0.036) * smoothstep(0.0, 0.5, uReveal);
  page *= uGlyphs;

  float axis = uCalm.x < 0.5 ? vUv.x : 1.0 - vUv.y;
  float calm = mix(uCalm.w, 1.0, smoothstep(uCalm.y, uCalm.z, axis));
  page *= mix(calm, 1.0, lens ? 0.6 * beam : 0.0);

  outColor = vec4(linearToSRGB(page), 1.0);
}`;

/** The one red thing: a block caret with a little light around it. */
export const CARET_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
uniform vec4 uCaret;
uniform vec2 uResolution;
uniform float uSpread;
out vec2 vPixel;
void main() {
  vPixel = position.xy * 2.0 * (uCaret.zw + uSpread);
  vec2 ndc = (uCaret.xy + vPixel) / uResolution * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
}`;

export const CARET_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vPixel; out vec4 outColor;
uniform vec4 uCaret;
uniform float uSpread, uOn;
void main() {
  vec2 q = abs(vPixel) - uCaret.zw;
  float body = clamp(0.5 - max(q.x, q.y), 0.0, 1.0) * uOn;
  float d = length(max(q, 0.0)) / uSpread;
  float glow = pow(max(1.0 - d, 0.0), 3.0) * 0.3 * uOn;
  vec3 red = vec3(1.0, 0.1216, 0.2392);
  outColor = vec4(red * max(body, glow), body);
}`;

/**
 * The editor page folds open around the caret row: what was above becomes a
 * ceiling, what was below becomes a floor, and both run on into the dark as
 * terrain made of source code.
 */
export const SHEET_VERTEX = /* glsl */ `
precision highp float;
in vec3 position; // x across, distance along the sheet, -1 floor / 1 ceiling
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 uOrigin;      // caret in the world
uniform vec2 uLetter;      // size of one character
uniform float uOpen, uHills;
out vec2 vText; out vec3 vPlace; out float vAway;
${NOISE}
void main() {
  float side = position.z;
  float shown = side < 0.0 ? 7.0 : 8.0;
  float n = position.y;
  float along = min(n, shown * uLetter.y);
  float further = max(n - shown * uLetter.y, 0.0) * uOpen;
  float edge = side < 0.0 ? -7.5 * uLetter.y : 7.5 * uLetter.y;
  float angle = uOpen * 1.5707963;
  vec3 world = uOrigin + vec3(position.x, edge - side * along * cos(angle), -along * sin(angle) - further);
  float wide = smoothstep(0.1, 1.0, abs(position.x));
  float ridge = 1.0 - abs(valueNoise(vec2(position.x * 2.6 + side * 7.0, n * 2.1)) * 2.0 - 1.0);
  float small = valueNoise(vec2(position.x * 9.0, n * 7.0)) - 0.5;
  float hill = wide * (0.1 + 0.62 * ridge * ridge + 0.1 * small) + 0.012 * small;
  float deep = smoothstep(0.0, 0.8, n);
  world.y -= side * hill * uHills * deep * (side < 0.0 ? 1.0 : 0.55);
  world.y += side * uHills * (side < 0.0 ? 0.0 : 0.22 * n);
  vText = vec2(position.x / uLetter.x, side < 0.0 ? 15.0 - n / uLetter.y : n / uLetter.y);
  vec4 view = viewMatrix * vec4(world, 1.0);
  vAway = -view.z;
  vPlace = vec3(position.x, n, side);
  gl_Position = projectionMatrix * view;
}`;

export const SHEET_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vText; in vec3 vPlace; in float vAway; out vec4 outColor;
uniform sampler2D tEditor, tPage, tMaster;
uniform vec2 uResolution, uEditor, uPage, uCaretCell;
uniform float uOpen, uShow, uFade, uTime, uPixel;
uniform vec4 uLight;
uniform vec4 uWaves[3];
uniform vec4 uCalm;
${COLOR}
${NOISE}
${TYPESET}
void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y);
  vec2 at = vec2(vText.x + uCaretCell.x + 0.5, vText.y);
  vec2 dx = dFdx(at), dy = dFdy(at);
  vec2 cell = floor(at);
  bool editor = cell.x >= 0.0 && cell.x < uEditor.x && cell.y >= 0.0 && cell.y < uEditor.y
    && (vPlace.z < 0.0 ? cell.y > uCaretCell.y : cell.y <= uCaretCell.y);
  vec2 token = editor
    ? tokenAt(tEditor, cell, uEditor)
    : tokenAt(tPage, cell + vec2(uPage.x * 4.0 + 9.0, uPage.y * 4.0 + (vPlace.z < 0.0 ? 4.0 : 31.0)), uPage);
  float seed = hash21(cell + vPlace.z * 50.0);

  float lit = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 wave = uWaves[i];
    float d = distance(pixel, wave.xy) + (seed - 0.5) * 60.0 * uPixel;
    if (wave.z > 0.0 && d < wave.z && d > wave.w) {
      token.r = 1.0 + floor(hash21(cell + floor(uTime * 24.0 + seed * 5.0) * 7.0) * 93.0);
      token.g = 1.0;
      lit += exp(-(wave.z - d) / (90.0 * uPixel));
    }
  }

  vec3 colour = typeset(tMaster, token, at, dx, dy);
  float fog = exp(-max(vAway - 0.45, 0.0) * 1.15);
  float close = smoothstep(0.05, 0.24, vAway);
  float light = uLight.w * smoothstep(uLight.z * 1.3, 0.0, distance(pixel, uLight.xy));
  vec3 base = editor ? ground(at, uEditor, uCaretCell.y) * (1.0 - uOpen) : vec3(0.0);
  float power = fog * close + light * 1.1 * fog + lit * 1.6;
  colour = limit(toned(token.g) * power) * colour / max(toned(token.g), vec3(1e-3)) + base;
  colour += vec3(1.0, 0.45, 0.12) * lit * 0.05;
  // Beyond the monitor there was nothing until the page opened.
  float beyond = editor ? 1.0 : smoothstep(0.1, 0.6, uOpen);
  float axis = uCalm.x < 0.5 ? gl_FragCoord.x / uResolution.x : pixel.y / uResolution.y;
  colour *= beyond * uFade * mix(uCalm.w, 1.0, smoothstep(uCalm.y, uCalm.z, axis));
  // Same letters in the same place as the monitor underneath, so this fade is invisible.
  float cover = smoothstep(0.0, 0.5, uShow * 1.5 - distance(pixel, uResolution * 0.5) / length(uResolution * 0.5));
  outColor = vec4(linearToSRGB(colour), cover * (uOpen > 0.0 ? 1.0 : editor ? 1.0 : 0.0));
}`;

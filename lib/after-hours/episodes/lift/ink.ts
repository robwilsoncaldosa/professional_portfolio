import { BODY } from './body.glsl';
import { INKS } from './inks.glsl';
import { ROOM } from './room.glsl';

/**
 * The ink pass of one panel. Everything is cut from flat inks at full
 * resolution; "tone" only ever decides how wide a stroke is. `sp` is the
 * page in units of its height, origin in the middle.
 */
export const INK_FRAGMENT = /* glsl */ `${INKS}
uniform sampler2D tA, tB;
uniform vec3 uCam, uCamX, uCamY, uCamZ, uLight;
uniform vec2 uQuad[4];
/** x hatch spacing in metres, y outline width in pixels, z strain 0..1, w tremble offset */
uniform vec4 uPen;
/** x 0 paper or 1 black, y border width (0 when the panel fills the page), z rain, w seconds */
uniform vec4 uPanel;
/** Page position, radius, presence */
uniform vec4 uSun;
/** x shift, y 0 roofs only or 1 with palms and wires (-1 for nothing), z drift of the clouds, w where it ends on the left. In the room: zw the corner that stays black */
uniform vec4 uTown;
/** x strain, y smile */
uniform vec2 uFace;
/** x how far the page has flooded over the dark, y the bar is still steel, z how much of the street is drawn, w red sky */
uniform vec4 uDawn;
/** Page position (on the room's wall: metres), radius, 0 on that wall, 1 hanging into the panel or 2 on a pole */
uniform vec4 uClock;
/** Hour, minute and second hand */
uniform vec3 uHands;
/** The lamp behind the doorway */
uniform vec3 uDoor;
/** The shadow's joints on the wall: head, shoulders, hip, knee, elbow, both hands */
uniform vec2 uShade[7];
/** x lamp, y doorway, z radius of the two dots that are left without them */
uniform vec3 uGlow;
/** Where those dots are on the page */
uniform vec4 uEyes;
/** Feet hitting the ground: page position, age 0..1, amount */
uniform vec4 uPuff;
${BODY}${ROOM}
vec3 ray(vec2 uv) {
  vec2 s = uv * 2.0 - 1.0;
  return normalize(uCamZ * uLens.x + uCamX * (s.x * uLens.y - uLens.z) + uCamY * (s.y - uLens.w));
}

/** Coconut palm: a trunk that leans, fronds that droop. */
float palm(vec2 q, float h, float lean, float seed, float k) {
  if (abs(q.x - lean * 0.6) > 0.13 || q.y > h + 0.08 || q.y < -0.01) return 0.0;
  float t = clamp(q.y / h, 0.0, 1.0);
  float ink = aak(0.0042 * (1.25 - 0.55 * t) - abs(q.x - lean * t * t), k) * step(q.y, h);
  vec2 d = q - vec2(lean, h);
  for (int i = 0; i < 9; i++) {
    float turn = mix(-0.35, 3.5, (float(i) + 0.6 * hash(seed + float(i))) / 9.0);
    vec2 dir = vec2(cos(turn), sin(turn));
    float len = 0.07 + 0.025 * hash(seed + float(i) * 3.0);
    float s = clamp(dot(d, dir), 0.0, len);
    s = clamp(dot(d + vec2(0.0, 7.0 * s * s), dir), 0.0, len);
    float leaf = 0.35 + 0.65 * abs(fract(s * 190.0) * 2.0 - 1.0);
    ink = max(ink, aak(0.0115 * leaf * sin(3.1416 * min(s / len + 0.08, 1.0)) - length(d + vec2(0.0, 7.0 * s * s) - dir * s), k));
  }
  return ink;
}

/** The neighbourhood behind the bar: roofs, palms, a power pole and its wires. x solid, y thin, z cut out */
vec3 town(vec2 q, float k) {
  float solid_ = 0.0, thin = 0.0, cut = 0.0;
  float c = floor(q.x / 0.15), f = fract(q.x / 0.15);
  vec2 h = hash2(vec2(c + 40.0, 3.0));
  float wall = 0.026 + 0.045 * h.x;
  float gable = h.y < 0.5 ? 1.0 - abs(2.0 * f - 1.0) : h.y < 0.75 ? f : 1.0 - f;
  float top = wall + 0.032 * gable + (N(vec2(q.x * 0.8, 0.3)).g - 0.5) * 0.008;
  solid_ = aak(top - q.y, k);
  // Eaves, corrugated iron, one or two lit windows.
  cut = aak(0.0011 - abs(q.y - wall - 0.002), k) * step(q.y, top - 0.004);
  float sheet = abs(fract(f * 17.0) - 0.5) * 2.0;
  cut = max(cut, aa(0.34 - sheet - 0.35 * step(0.6, hash(c * 3.0))) * step(wall + 0.006, q.y) * step(q.y, top - 0.0035) * step(0.35, h.x));
  vec2 pane = abs(vec2((f - 0.3 - 0.4 * h.y) * 0.15, q.y - wall * 0.52)) - vec2(0.0075, 0.0062);
  cut = max(cut, aak(-max(pane.x, pane.y), k) * step(0.4, hash(c + 9.0)) * step(0.0009, abs((f - 0.3 - 0.4 * h.y) * 0.15)));
  if (uTown.y < 0.5) return vec3(solid_, thin, cut);
  thin = max(palm(q - vec2(-0.215, 0.0), 0.2, 0.03, 2.0, k), max(palm(q - vec2(0.42, 0.0), 0.255, -0.05, 5.0, k), palm(q - vec2(0.5, 0.0), 0.17, 0.045, 9.0, k)));
  for (int i = 0; i < 2; i++) {
    float x = i == 0 ? 0.27 : -0.52, tall = i == 0 ? 0.33 : 0.25;
    vec2 p = q - vec2(x, 0.0);
    float pole = max(abs(p.x) - 0.0026, p.y - tall);
    pole = min(pole, max(abs(p.x) - 0.026, abs(p.y - tall + 0.02) - 0.0017));
    pole = min(pole, max(abs(p.x) - 0.019, abs(p.y - tall + 0.045) - 0.0015));
    thin = max(thin, aak(-pole, k));
  }
  for (int i = 0; i < 4; i++) {
    float fi = float(i), lower = fi < 2.0 ? 0.0 : 0.025;
    float side = mod(fi, 2.0) * 0.036 - 0.018;
    float t = (q.x - side + 0.52) / 0.79;
    float right = 0.31 - lower + 0.002, left = 0.23 - lower;
    // Between the poles, then on to the next one outside the picture.
    float y = t < 1.0 ? mix(left, right, t) - (0.17 + 0.03 * fi) * t * (1.0 - t) : right - (t - 1.0) * (0.13 + 0.02 * fi);
    thin = max(thin, aak(0.62 / k - abs(q.y - y), k) * step(0.0, t));
  }
  return vec3(solid_, thin, cut);
}

float rain(vec2 sp, float layer) {
  vec2 q = mat2(0.985, 0.174, -0.174, 0.985) * sp;
  float g = 0.021 + 0.008 * layer;
  float c = floor(q.x / g);
  float h = hash(c + 57.0 * layer);
  float y = q.y * (2.3 - 0.5 * layer) + uPanel.w * (3.4 + h) + h * 17.0;
  float r = floor(y);
  vec2 h2 = hash2(vec2(c, r + 31.0 * layer));
  float len = 0.2 + 0.4 * h2.y;
  float along = fract(y) / len;
  float w = (0.8 + 0.7 * h2.x) / uRes.y * (1.0 - 0.6 * along);
  return aak(w - abs(q.x - (c + 0.3 + 0.4 * h2.x) * g), uRes.y) * step(along, 1.0) * step(1.0 - 0.62 * uPanel.z, h2.y);
}

void main() {
  vec2 sp = (vUv - 0.5) * vec2(uLens.y, 1.0);
  float inside_ = 1e3;
  for (int i = 0; i < 4; i++) {
    vec2 e = normalize(uQuad[(i + 1) % 4] - uQuad[i]), v = sp - uQuad[i];
    inside_ = min(inside_, v.x * e.y - v.y * e.x);
  }
  vec4 wob = N(sp * 1.7);
  vec4 wob2 = N(sp * 0.9 + 0.5);
  inside_ += (wob.g - 0.5) * 0.004;
  bool framed = uPanel.y > 0.0;
  if (framed && inside_ < -0.002) discard;

  // A hand draws these edges: warp every lookup by a few pixels, and shake it under load.
  vec2 warp = (vec2(wob.g, wob2.g) - 0.5) * 0.0036 + (N(sp * 2.1 + uPen.w).rg - 0.5) * 0.0045 * uPen.z;
  vec2 uv = vUv + warp * vec2(1.0 / uLens.y, 1.0);
  float night = uPanel.x;
  if (uDawn.x < 1.0) {
    // The page comes over the dark in wide strokes, from the bar outwards.
    float lane = floor(sp.y * 9.0 + 0.5), way = mod(lane, 2.0) * 2.0 - 1.0;
    float bristle = N(vec2(sp.x * 0.25 + lane * 0.31, sp.y * 1.1)).b;
    night = 1.0 - aa(uDawn.x * 2.75 - (sp.x / uLens.y * way + 0.5) - abs(lane) * 0.23 - (bristle - 0.4) * 0.45) * step(0.001, uDawn.x);
  }
  bool awake = uBar.z > 1.5;
  vec3 ground = mix(PAPER, INK, night);
  vec3 line = mix(INK, PAPER, night);
  vec3 col = ground;

  vec3 rd = ray(uv);
  vec3 flatRay = normalize(vec3(rd.x, 0.0, rd.z));
  float horizon = rd.y / max(dot(rd, flatRay), 1e-3);
  float draw = uDawn.z;

  // Sun: a flat disc that dissolves into dots towards the horizon, crossed by thin clouds.
  vec2 sd = sp - uSun.xy;
  float sr = length(sd);
  float sun = 0.0;
  if (uSun.w > 0.0) {
    sun = aa(uSun.z - sr + (wob.g - 0.5) * 0.012) * aa(uSun.w * 1.3 - (sd.y / uSun.z * 0.5 + 0.5) - (N(vec2(sp.x * 0.45 + 0.2, sp.y * 0.8)).b - 0.5) * 0.5 - 0.12);
    float fade = smoothstep(-0.25, -0.98, sd.y / uSun.z);
    vec2 cell = mat2(0.7071, -0.7071, 0.7071, 0.7071) * sd / 0.0115;
    sun *= aa((1.0 - fade) * 0.98 - length(fract(cell) - 0.5) + step(fade, 0.02));
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      vec2 q = sd - vec2(uSun.z * (hash(fi + 3.0) * 1.9 - 0.95) + uTown.z * (0.4 + 0.3 * fi), uSun.z * (0.02 - 0.24 * fi));
      float half_ = uSun.z * (0.45 + 0.45 * hash(fi + 8.0));
      float e = 0.028 * uSun.z * (1.0 + 0.25 * fi) * (1.0 - pow(abs(q.x) / half_, 2.0)) - abs(q.y + (N(vec2(sp.x * 0.5, fi * 0.27)).r - 0.5) * 0.02);
      sun *= 1.0 - aa(e + (wob.g - 0.5) * 0.006);
    }
  }
  if (uDawn.x < 1.0) sun *= 1.0 - night;
  col = mix(col, RED, sun);
  if (uDawn.w > 0.0) {
    // When it all goes better than it should, the red runs over the whole sky and leaves the sun white.
    float reach_ = uSun.z * 0.98 + 2.3 * uDawn.w * uDawn.w - sr;
    float field = aa(reach_ + (N(vec2(sp.x * 0.25, sp.y * 1.1)).b - 0.5) * 0.3 * smoothstep(0.0, 0.3, uDawn.w));
    float pale = sun * aa(uSun.z * 1.3 * smoothstep(0.12, 0.5, uDawn.w) - sr + (wob.g - 0.5) * 0.012);
    field *= step(0.0, horizon);
    col = mix(col, mix(RED, PAPER, pale), max(field, sun));
    sun = max(sun, field);
  }

  float ahead = dot(rd, uCamZ);
  vec2 tq = vec2(dot(rd, uCamX) / ahead + uTown.x, horizon);
  float grown = smoothstep(0.35, 1.0, draw);
  if (uTown.y >= 0.0 && tq.y > -0.01 && tq.y < 0.36 && grown > 0.0) {
    vec3 houses = town(vec2(tq.x, tq.y / grown), uLens.x * uRes.y * 0.5) * step(0.0, horizon);
    // The brush stops before it reaches the words.
    houses *= aa(sp.x - uTown.w + (N(vec2(sp.x * 0.3, sp.y * 0.9)).b - 0.5) * 0.12);
    // Thin things are cut out of whatever is behind them.
    col = mix(col, mix(line, INK, sun), houses.y);
    col = mix(col, INK, houses.x);
    col = mix(col, PAPER, houses.z * houses.x);
    // By night only their outline is left.
    col = mix(col, PAPER, houses.x * (1.0 - houses.x) * 4.0 * night * step(sun, 0.5));
  }
  if (!awake) {
    // However many days go by in the dream, it is always now.
    vec2 q = sp - uClock.xy;
    float seen = uClock.w > 1.5 ? draw : 1.0;
    if (uClock.w < 1.5) col = mix(col, line, aak(0.0011 - abs(q.x), uRes.y) * step(uClock.z, q.y));
    vec3 face = clockFace(q, uClock.z, uRes.y, uHands);
    col = mix(col, INK, aak(uClock.z * 1.14 - length(q), uRes.y) * step(0.5, seen));
    col = mix(mix(col, PAPER, face.x * step(0.5, seen)), INK, max(face.y, face.z) * step(0.5, seen));
  }

  // Upsample the G-buffer from texels of the same form only, so edges never bleed.
  ivec2 size = textureSize(tB, 0);
  vec2 tx = uv * vec2(size) - 0.5;
  ivec2 corner_ = ivec2(floor(tx));
  vec2 fr = fract(tx);
  ivec2 nearest = clamp(corner_ + ivec2(step(0.5, fr)), ivec2(0), size - 1);
  vec4 a0 = texelFetch(tA, nearest, 0), b0 = texelFetch(tB, nearest, 0);
  int code = int(b0.w + 0.5), side = code >> 4, id = code & 15;
  bool body0 = id >= 1 && id <= 12;
  vec4 a = vec4(0.0), b = vec4(0.0);
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1);
    ivec2 at = clamp(corner_ + o, ivec2(0), size - 1);
    vec4 ai = texelFetch(tA, at, 0), bi = texelFetch(tB, at, 0);
    int idi = int(bi.w + 0.5) & 15;
    vec2 w2 = mix(1.0 - fr, fr, vec2(o));
    float w = w2.x * w2.y * ((idi >= 1 && idi <= 12) == body0 && (!body0 || abs(ai.w - a0.w) < 0.05) ? 1.0 : 0.0);
    a += ai * w;
    b += bi * w;
    total += w;
  }
  a = total > 1e-3 ? a / total : a0;
  b = total > 1e-3 ? b / total : b0;
  float t = a.w;
  float mpp = t * 2.0 / (uLens.x * uRes.y);
  float ppm = 1.0 / mpp;
  vec3 p = uCam + rd * t;

  // Ground: shadows are solid; by night only the light around his feet is drawn.
  vec3 fp = uCam + rd * (uCam.y / max(-rd.y, 1e-3));
  vec4 fn = N(vec2(fp.x * 0.16 + fp.z * 0.05, fp.z * 0.55));
  float sh = id == GROUND ? b.y : 1.0;
  float dark = aa(0.45 - sh + (fn.b - 0.5) * 0.5) * step(length(fp.xz), 4.0);
  float pool = smoothstep(2.1, 0.2, length(fp.xz - vec2(uHip.x, uHip.z)));
  float lit = aa(pool * 1.05 - fn.b * 0.9 - 0.12) * (1.0 - dark) * step(0.05, pool);
  // Worn concrete: a few cracks and pebbles.
  float crack = aa(0.012 - abs(N(fp.xz * 0.11 + 0.3).r - 0.5) + (fn.g - 0.62) * 0.05) * step(length(fp.xz), 2.6);
  vec3 floorCol = mix(mix(PAPER, INK, max(dark, crack)), mix(INK, PAPER, lit * (1.0 - crack)), night);
  float inked = aa(draw * 5.0 - length(fp.xz) - (fn.b - 0.5) * 1.2);
  col = mix(col, floorCol, step(horizon, 0.0) * mix(inked, 1.0, step(0.999, draw)));
  if (awake && !body0) col = room(rd, sh);

  // What jumps up when he lands.
  if (uPuff.w > 0.0) {
    for (int k = 0; k < 2; k++) {
      float g = k == 0 ? 0.026 : 0.012;
      vec2 c = floor(sp / g);
      vec2 h = hash2(c + 90.0 + 31.0 * float(k));
      vec2 centre = (c + 0.25 + 0.5 * h) * g;
      vec2 from_ = centre - uPuff.xy;
      float ring = length(from_ * vec2(0.62, 1.5)) / (0.05 + 0.17 * uPuff.z);
      float near = smoothstep(1.0, 0.55, ring) * step(-0.03, from_.y);
      float size_ = g * (0.06 + 0.26 * pow(fract(h.y * 9.7), 3.0)) * step(1.0 - near * 0.5 * uPuff.w, fract(h.x * 17.3 + h.y * 5.1));
      col = mix(col, line, aak(size_ - length(sp - centre), uRes.y) * step(0.0002, size_));
    }
  }

  if (uPanel.z > 0.0) col = mix(col, line, rain(sp, 1.0));

  // ---------------------------------------------------------------- him
  float solid = body0 ? 1.0 : 0.0;
  float key = dot(a.xyz, uLight), rim = 0.0;
  bool soft = false;
  vec3 body3 = INK;
  if (body0) {
    float out_ = side == 0 ? 1.0 : -1.0;
    vec3 origin = uHip, axis = uTorsoUp;
    float bend = 2.2, weight = 0.0;
    // Bent over, the shirt rides up on his lap instead of hanging down between his thighs.
    float ridden = 0.1 * smoothstep(0.1, 0.7, dot(uThigh[0] + uThigh[1], uTorsoFront) * 0.5);
    if (id == SHIRT) {
      vec3 q = torsoSpace(p);
      if (q.y < hemLine(q.x) + ridden) id = SEAT;
    }
    bool skin = id == ARM || id == HAND || id == LEG || id == HEAD;
    if (id == SLEEVE) { origin = uShoulder[side]; axis = uUpper[side]; }
    else if (id == ARM) { origin = uElbow[side]; axis = dot(p - origin, uFore[side]) > 0.0 ? uFore[side] : uUpper[side]; }
    else if (id == HAND) { origin = uHand[side]; axis = uHandDir[side]; }
    else if (id == SHORTS) { origin = uHipJoint[side]; axis = uThigh[side]; }
    else if (id == LEG) { origin = uKnee[side]; axis = dot(p - origin, uShank[side]) > 0.0 ? uShank[side] : uThigh[side]; }
    else if (id == SHOE) { origin = uAnkle[side]; axis = normalize(uToe[side] + 0.3 * uSole[side]); }
    else if (id == HEAD) { origin = uHead; axis = normalize(uHeadUp + uHeadFront * 0.5); }
    else if (id == HAIR) { origin = uHead; axis = normalize(uHeadFront - uHeadUp * 0.3); }
    else if (id == IRON) { origin = vec3(0.0); axis = p.y > uBar.x - 0.035 ? vec3(uRoom.w, 0.0, uRoom.z) : vec3(0.0, 1.0, 0.0); bend = 0.0; }
    else if (id == BED) { origin = vec3(0.0); axis = normalize(vec3(0.16, 1.0, 0.0)); bend = 0.6; }
    float u = dot(p - origin, axis);

    float tone = smoothstep(-0.05, 0.8, key) * smoothstep(0.1, 0.55, b.y);
    tone *= mix(0.45, 1.0, smoothstep(0.2, 0.75, b.z));
    vec3 rimDir = normalize(uCamX * 0.78 + vec3(0.0, 0.42, 0.0) + uCamZ * 0.42);
    rim = smoothstep(0.5, 0.8, dot(a.xyz, rimDir)) * smoothstep(0.3, 0.6, b.z) * mix(0.55, 1.0, night);

    vec3 base = PAPER;
    // Lines a hand would add: seams, folds, the face.
    float drawn = 0.0, wiped = 0.0;
    if (id == SHIRT) {
      vec3 q = torsoSpace(p);
      float ahead_ = dot(a.xyz, uTorsoFront), m = abs(q.x), up_ = q.y + 0.01 * sin(q.x * 40.0);
      float stretch = uBuild.z * 12.0;
      // Soft cloth: the front stays light, so chest and belly never read as cut muscle.
      weight = -0.1 - 0.22 * smoothstep(0.2, 0.7, ahead_);
      drawn = aak(0.0028 - abs(q.y - hemLine(q.x) - ridden - 0.012), ppm);
      float collar = length(vec2(q.x, (q.z - 0.004) * 1.05));
      float open_ = step(0.35, q.y);
      base = mix(base, SKIN, aak(0.082 - collar, ppm) * open_);
      drawn = max(drawn, aak(0.0034 - abs(collar - 0.082), ppm) * open_);
      if (ahead_ > -0.1) {
        // The cloth pulls from the armpits, and across the belly.
        drawn = max(drawn, stroke(vec2(q.x, up_), vec2(0.142, 0.345), vec2(0.07, 0.25 - 0.03 * stretch), 0.0062, ppm));
        drawn = max(drawn, stroke(vec2(-q.x, up_), vec2(0.14, 0.35), vec2(0.06, 0.29 - 0.05 * stretch), 0.0062, ppm));
        drawn = max(drawn, stroke(vec2(-q.x, up_), vec2(0.146, 0.29), vec2(0.095, 0.21), 0.0052, ppm));
        drawn = max(drawn, stroke(vec2(q.x, up_), vec2(0.158, 0.05), vec2(0.075, 0.018), 0.0056, ppm));
        drawn = max(drawn, stroke(vec2(-q.x, up_), vec2(0.158, 0.07), vec2(0.09, 0.03), 0.0056, ppm));
        drawn = max(drawn, stroke(vec2(-q.x, up_), vec2(0.15, 0.0), vec2(0.06, -0.026), 0.005, ppm));
      } else {
        drawn = max(drawn, stroke(vec2(m, up_), vec2(0.13, 0.34), vec2(0.04, 0.27), 0.006, ppm));
        drawn = max(drawn, stroke(vec2(q.x, up_), vec2(0.14, 0.06), vec2(0.03, 0.015), 0.006, ppm));
        drawn = max(drawn, stroke(vec2(-q.x, up_), vec2(0.13, 0.1), vec2(0.05, 0.03), 0.005, ppm));
      }
    } else if (id == SLEEVE) {
      weight = -0.1;
      drawn = aak(0.0028 - abs(u - SLEEVE_END + 0.014), ppm);
    } else if (id == ARM || id == LEG) {
      base = SKIN;
      if (id == LEG && axis == uShank[side]) {
        float sock = aak(u - 0.262, ppm);
        base = mix(base, PAPER, sock);
        drawn = aak(0.0026 - abs(u - 0.262), ppm);
      }
    } else if (id == HAND) {
      base = SKIN;
      vec3 h = handSpace(p, side, out_);
      float gap = abs(h.x - floor(h.x / 0.021 + 0.5) * 0.021);
      drawn = aak(0.0022 - gap, ppm) * step(abs(h.x), 0.034) * step(mix(0.024, -0.012, uBuild.y), h.y);
    } else if (id == SEAT || id == SHORTS) {
      weight = 0.56;
      if (id == SHORTS) {
        vec3 s = bone(p, origin, axis, uThighFront[side], out_);
        // A stripe down the side says which way the leg points.
        wiped = aak(0.0085 - abs(s.z + 0.004), ppm) * step(0.0, s.x);
        wiped = max(wiped, aak(0.002 - abs(u - SHORTS_END + 0.02), ppm));
      }
    } else if (id == SHOE) {
      vec3 s = shoeSpace(p, side, out_);
      float sole = aak(0.023 - s.y, ppm);
      weight = mix(0.58, -1.0, sole);
      drawn = aak(0.0022 - abs(fract(s.z / 0.024) - 0.5) * 0.024, ppm) * step(s.y, 0.008) * step(0.45, -dot(a.xyz, uSole[side]));
      wiped = aak(0.0026 - abs(fract((s.z - 0.02) / 0.022) - 0.5) * 0.022, ppm) * step(abs(s.x), 0.02) * step(0.02, s.z) * step(s.z, 0.09) * step(0.05, s.y);
    } else if (id == HEAD) {
      base = SKIN;
      vec3 v = headSpace(p);
      float mx = abs(v.x), grit = uFace.x, smile = uFace.y;
      weight = -0.12 * smoothstep(0.0, 0.04, v.z);
      if (v.z > 0.012 && v.y > -0.1) {
        vec2 e = vec2(mx, v.y);
        // From far away brows and lids would grow together into a mask.
        float close_ = smoothstep(170.0, 330.0, ppm);
        drawn = stroke(e, vec2(0.015, 0.031 - 0.011 * grit), vec2(0.052, 0.034 + 0.004 * grit), mix(0.0038, 0.0058, close_), ppm);
        drawn = max(drawn, stroke(e, vec2(0.02, 0.012 - 0.004 * grit), vec2(0.048, 0.008 + 0.002 * grit), 0.004, ppm) * close_);
        drawn = max(drawn, aak(0.0068 * (1.0 - smoothstep(0.3, 0.6, grit)) - length(e - vec2(0.033, 0.0065)), ppm));
        drawn = max(drawn, stroke(vec2(-v.x * out_, v.y), vec2(-0.006, -0.036), vec2(0.014, -0.032), 0.0036, ppm));
        float bow = -0.064 + smile * 9.0 * mx * mx - grit * 4.0 * mx * mx;
        float wide_ = 0.021 + 0.005 * smile + 0.004 * grit;
        drawn = max(drawn, aak(0.0021 + 0.0055 * grit * (1.0 - pow(mx / wide_, 2.0)) - abs(v.y - bow), ppm) * step(mx, wide_));
        wiped = aak(0.0036 * (1.0 - pow(mx / (wide_ * 0.85), 2.0)) - abs(v.y - bow), ppm) * step(mx, wide_ * 0.85) * smoothstep(0.5, 0.8, grit);
      }
    } else if (id == HAIR) {
      weight = 1.5;
      vec3 h = headSpace(p);
      // A few strands catch the light.
      float strand = abs(fract((h.x + h.y * 0.35) / 0.021) - 0.5) * 0.021;
      wiped = aak(0.0024 - strand, ppm) * step(0.5, N(vec2(h.x * 3.0, 0.4)).a) * smoothstep(0.55, 0.62, key) * step(0.045, h.y);
    } else if (id == IRON) {
      weight = awake ? 1.5 : mix(0.42, -0.25, night);
    } else if (id == BED) {
      vec3 v = bedSpace(roomSpace(p));
      soft = sdPillow(v) < 0.004 || sdBlanket(v) < 0.004;
      // Its top takes the light, its sides are left to the dark.
      weight = soft ? mix(awake ? 1.2 : 0.3, -1.6, smoothstep(0.2, 0.28, a.y)) : mix(awake ? 0.75 : 0.3, -0.35, smoothstep(0.25, 0.7, a.y));
      if (soft && v.x > -0.5) {
        // Folds, one stroke each, on top and down the side.
        float fold = (v.x + 0.3 * v.z + 0.035 * sin(v.z * 15.0 + v.x * 6.0)) * 7.0;
        float crease = aak(0.0045 - abs(fract(fold) - 0.5) / 7.0, ppm) * aa(N(vec2(floor(fold) * 0.37, v.z * 0.5 + v.y * 0.7)).r - 0.44);
        if (a.y > 0.3) drawn = crease;
        else if (awake) wiped = crease;
      }
      float phone = sdPhone(v);
      wiped = max(wiped, aak(0.012 - phone, ppm) * step(0.004, phone));
      if (phone < 0.004) weight = 1.5;
    }

    float stripe = u / uPen.x + dot(a.xyz, axis) * bend;
    float saw = abs(fract(stripe) - 0.5) * 2.0;
    // Where strokes would fall closer than the pen is wide, the inker fills in.
    float crowded = step(0.27, fwidth(stripe));
    float patch_ = N(vec2(u, dot(p - origin, uCamX)) * 0.55 + float(id) * 0.13).r;
    float feather = id == IRON ? 0.0 : mix(0.18, 0.95, smoothstep(0.36, 0.62, patch_));
    float darkness = 1.0 - max(tone, rim * 0.96) + weight + uPen.z * 0.06;
    // A white shirt stays white however he bends: only the edges that turn from the eye take ink.
    if (id == SHIRT || id == SLEEVE) darkness = min(darkness, mix(id == SLEEVE ? 0.2 : awake ? 0.42 : 0.8, -0.12, smoothstep(0.3, 0.72, dot(a.xyz, -rd))));
    float e = darkness - 0.5 - feather * (saw - 0.5) + (wob.g - 0.5) * 0.25;
    // The strokes jump at the knee and the elbow; no gradient to go by there.
    bool joint = (id == ARM && abs(dot(p - origin, uFore[side])) < 2.0 * mpp) || (id == LEG && abs(dot(p - origin, uShank[side])) < 2.0 * mpp);
    float black = joint ? step(0.0, e) : mix(aa(e), aa(darkness - 0.5), crowded);
    body3 = mix(base, skin ? SHADE : INK, black);
    // On skin the first shadow is brown, and only the deepest one is ink. Never on the face: ink there reads as a beard.
    float deep = id == HAND ? 0.62 : 0.5;
    if (skin && id != HEAD) body3 = mix(body3, INK, joint ? step(deep, e) : mix(aa(e - deep), aa(darkness - 0.5 - deep), crowded));
    body3 = mix(body3, PAPER, wiped);
    body3 = mix(body3, INK, drawn);
    if (id == IRON && uDawn.y > 0.0) {
      // The bar as it was in the last scene, turning into ink.
      float y = (p.y - uBar.x) / 0.0165;
      float shade_ = 0.10 + 0.62 * pow(max(0.0, 1.0 - abs(y - 0.42) * 1.15), 2.0) + 0.10 * smoothstep(-0.4, -0.9, y);
      vec3 steel = vec3(0.93, 0.95, 1.0) * shade_ * (0.55 + 0.45 * exp(-sp.x * sp.x * 2.2));
      body3 = mix(body3, pow(steel, vec3(2.2)), step(wob.b, uDawn.y * 1.4 - 0.2) * night);
    }
  }

  // Contours. Outside: angular distance to the form in front. Inside: how far the surface has turned away.
  float facing = max(dot(a.xyz, -rd), 0.0);
  // His chest when he sits, and the top of the blanket, are all turned away: there the line keeps to the very edge.
  float inside = facing * facing * (id == IRON ? 0.012 : soft || (id == SHIRT && awake) ? 0.14 : 0.03) / mpp;
  float outside = b.x * uLens.x * uRes.y * 0.5;
  float shaded = smoothstep(0.35, -0.5, key);
  float pen = uPen.y * mix(0.55, 1.5, max(shaded, smoothstep(0.45, 0.7, wob2.r)));
  // Contours swell on the side away from the light, the white separation on the side facing it.
  vec2 away2 = vec2(dFdx(b.x), dFdy(b.x)) + 1e-7;
  float lee = dot(normalize(away2), normalize(vec2(dot(uLight, uCamX), dot(uLight, uCamY))));
  float gutter = uPen.y * mix(0.1, 0.9, smoothstep(-0.7, 0.3, lee));
  gutter *= smoothstep(0.16, 0.24, length(p - uHead));
  if (!body0) gutter = uPen.y * mix(0.0, 1.05, night);
  gutter *= 1.0 - uDawn.y;
  // Broad surfaces turn slowly, so sharpen by the real gradient or the edge greys out.
  // A sleeve seen along the arm is all edge, and would fill up.
  float turnedAway = pen * (id == IRON ? 0.55 : id == SLEEVE ? 0.4 : 0.8) - inside;
  // Flat faces turn away all at once, so they have no such line.
  bool flat_ = (id == BED && !soft) || (id == IRON && p.y < 0.08);
  float inner = flat_ ? 0.0 : clamp(turnedAway / clamp(fwidth(turnedAway), 0.004, 1.0) + 0.5, 0.0, 1.0) * solid;
  // Between two folds the distance hardly changes; without this the line there would be a grey cloud.
  float steep = clamp(length(vec2(dFdx(outside), dFdy(outside))), 0.08, 1.0);
  float outer = clamp((pen * 0.9 - outside) / steep + 0.5, 0.0, 1.0);
  float halo = clamp((pen * 0.9 + gutter - outside) / steep + 0.5, 0.0, 1.0);
  float rimLine = soft ? 1.0 : 1.0 - smoothstep(0.2, 0.6, rim) * night;

  // Without the lamp he is only a shape in front of the doorway.
  if (awake) body3 = mix(INK, body3, uGlow.x);
  col = mix(col, mix(body3, INK, inner * rimLine), solid);
  col = mix(col, PAPER, halo * (awake ? uGlow.x : 1.0));
  col = mix(col, INK, outer);
  if (uPanel.z > 0.0) col = mix(col, PAPER, rain(sp, 0.0));
  if (awake) {
    // The dark keeps the corner where the words are.
    float corner = max(sp.x - uTown.z, sp.y - uTown.w) + (N(vec2(sp.x * 0.3, sp.y * 1.3)).b - 0.5) * 0.05;
    col = mix(col, INK, aa(-corner));
  }

  if (uGlow.z > 0.0) {
    vec2 q = abs(sp.x - uEyes.x) < abs(sp.x - uEyes.z) ? sp - uEyes.xy : sp - uEyes.zw;
    col = mix(col, vec3(0.915), aak(uGlow.z - length(q), uRes.y));
  }

  float alpha = 1.0;
  if (framed) {
    col = mix(col, line, aak(uPanel.y - inside_, uRes.y));
    alpha = aak(inside_, uRes.y);
  }
  outColor = vec4(toSRGB(clamp(col, 0.0, 1.0)), alpha);
}
`;

/**
 * The ink pass. Everything is cut from three flat inks at full resolution:
 * paper, black and red. "Tone" only ever decides how wide a stroke is.
 * `sp` is the page in units of its height, origin in the middle.
 */
export const INK_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D tA, tB, tNoise;
uniform vec3 uCam, uCamX, uCamY, uCamZ, uLight;
uniform vec4 uLens;
uniform vec3 uHip, uTorsoUp, uTorsoFront, uArmDown, uElbow, uShoulder, uHipJoint, uThighDown, uKnee, uShankDown, uHead, uHeadUp, uHeadFront, uGrip;
uniform vec4 uBar;
uniform vec2 uRes;
/** x hatch spacing in metres, y outline width in pixels, z strain 0..1, w tremble offset */
uniform vec4 uPen;
/** x focus lines 0..1, y text zone turned 0..1, z draw-in 0..1, w flood 0..1 */
uniform vec4 uStory;
/** Half plane that holds the text: xy normal, z rest offset, w offset when turned */
uniform vec4 uSafe;
/** Smaller on phones. x widths, y inverse heights */
uniform vec2 uRange;
uniform vec4 uSun;
uniform vec2 uFocus;
/** Opening brush stroke: ends of the bar on the page, then progress, half width, erosion */
uniform vec4 uStrokeEnds;
uniform vec3 uStroke;
/** Impact: page position, age 0..1, on/off */
uniform vec4 uShock;
/** Pointer blots: page position, age in seconds (negative = none), seed */
uniform vec4 uBlots[3];
uniform vec4 uDust;
/** Page x of both plates, amount, page y */
uniform vec4 uSpatter;

const vec3 PAPER = vec3(0.913, 0.888, 0.835);
const vec3 INK = vec3(0.0022, 0.002, 0.0022);
const vec3 RED = vec3(1.0, 0.0137, 0.0467);

vec4 N(vec2 p) { return texture(tNoise, p); }
float hash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
/** Same with a known gradient: one unit of e is k pixels. */
float aak(float e, float k) { return clamp(e * k + 0.5, 0.0, 1.0); }
float aa(float e) { return clamp(e / max(fwidth(e), 1e-5) + 0.5, 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 ray(vec2 uv) {
  vec2 s = uv * 2.0 - 1.0;
  return normalize(uCamZ * uLens.x + uCamX * (s.x * uLens.y - uLens.z) + uCamY * (s.y - uLens.w));
}

/** Focus lines close in from the page edges until nothing white is left. */
float pageInk(vec2 sp) {
  if (uStory.x <= 0.0) return 0.0;
  if (uStory.x >= 1.0 && uStory.y >= 1.0) return 1.0;
  vec2 d = (sp - uFocus) * vec2(0.86, 1.0);
  float turn = atan(d.y, d.x) / 6.2831853 + 0.5;
  float r = length(d);
  float ink = 0.0;
  // Towards the text every spike runs out to its own point.
  float room = dot(sp, uSafe.xy) - mix(uSafe.z, uSafe.w, uStory.y);
  for (int k = 0; k < 2; k++) {
    float count = k == 0 ? 74.0 : 131.0;
    float a = turn * count + float(k) * 0.37;
    float id = mod(floor(a), count);
    float h = hash(id + 11.0 * float(k)), h2 = hash(id * 1.7 + 5.0);
    float start = mix(1.35, -1.1, uStory.x) + (h - 0.5) * 0.85;
    float w = clamp((r - start) / mix(0.5, 1.1, h2), 0.0, 1.0);
    w = min(w, (room - 0.02 - 0.3 * h2 * h2) / 0.42);
    float wide = w * 0.64 - 0.02;
    // Nothing thinner than the pen: hairlines would only read as grey.
    float drawn = step(1.3, wide * r * 12.566 / count * uRes.y);
    ink = max(ink, drawn * aa(wide - abs(fract(a) - 0.5) + (N(vec2(r * 0.6, id * 0.13)).b - 0.5) * 0.12 * w));
  }
  return ink;
}

/** One peak: x half-lit face (0 lit, 1 shade), y coverage. */
vec2 peak(vec2 q, float x, float h, float w, float seed) {
  float rough = N(vec2(q.x * 0.7 + seed, seed)).g - 0.5;
  float e = h * (1.0 - abs(q.x - x) / w) + rough * 0.045 - q.y;
  float crest = q.x - x - (N(vec2(q.y * 1.4, seed * 1.7)).g - 0.5) * 0.09 - (h - q.y) * 0.12;
  // Strokes fall from the summit.
  float drop = h - q.y;
  float fan = (q.x - x) / (drop + 0.03) + (N(q * 0.9 + seed).g - 0.5) * 0.55;
  float stroke = N(vec2(drop * 0.8 + seed, fan * 0.42 + seed)).b;
  float shade = crest > 0.0 ? 1.0 - aa(stroke - 0.66 - drop * 1.1) : aa(stroke - 0.56 + drop * 1.5);
  return vec2(shade, aa(e));
}

/** A drop that hit the page: uneven body, a few long runs, loose satellites. */
float blot(vec2 d, float size, float seed) {
  float r = length(d);
  float turn = atan(d.y, d.x) / 6.2831853 + 0.5;
  // Sampled on a circle in noise space, so the outline closes.
  vec2 ringed = vec2(cos(turn * 6.2831853), sin(turn * 6.2831853));
  float lobes = N(ringed * 0.21 + seed * 0.37).r;
  float body = size * (0.42 + 1.5 * lobes * lobes);
  float ink = aa(body - r);
  float n = 17.0;
  float s = turn * n;
  vec2 h = hash2(vec2(mod(floor(s), n), floor(seed * 13.0)));
  float reach = size * (0.9 + 2.6 * h.x * h.x);
  float across = (fract(s) - 0.5) * 6.2831853 / n * r;
  float run = size * 0.1 * h.y * h.y * smoothstep(reach, body * 0.5, r);
  float drop = size * 0.2 * h.y * h.y * step(0.45, h.y);
  ink = max(ink, aa(run - abs(across)) * step(0.55, h.y) * step(r, reach));
  return max(ink, aak(drop - length(vec2(across, (r - reach) * 0.55)), uRes.y) * step(0.0004, drop));
}

void main() {
  vec2 sp = (vUv - 0.5) * vec2(uLens.y, 1.0);

  // A hand draws these edges: warp every lookup by a few pixels, and shake it under load.
  vec4 wob = N(sp * 1.7);
  vec4 wob2 = N(sp * 0.9 + 0.5);
  vec2 warp = (vec2(wob.g, wob2.g) - 0.5) * 0.0042 + (N(sp * 2.1 + uPen.w).rg - 0.5) * 0.0052 * uPen.z;
  vec2 uv = vUv + warp * vec2(1.0 / uLens.y, 1.0);

  float page = pageInk(sp);
  vec3 ground = mix(PAPER, INK, page);
  vec3 line = mix(INK, PAPER, page);
  vec3 col = ground;

  vec3 rd = ray(uv);
  vec3 flatRay = normalize(vec3(rd.x, 0.0, rd.z));
  float horizon = rd.y / max(dot(rd, flatRay), 1e-3);
  float draw = uStory.z;

  // Sun.
  vec2 sd = sp - uSun.xy;
  float sr = length(sd);
  float bristle = N(vec2(sp.x * 0.45 + 0.2, sp.y * 0.8)).b;
  float sunEdge = uSun.z - sr + (wob.g - 0.5) * 0.012;
  float sun = aa(sunEdge) * aa(uSun.w * 1.3 - (sd.y / uSun.z * 0.5 + 0.5) - (bristle - 0.5) * 0.5 - 0.12);
  // It dissolves into dots towards the horizon.
  mat2 screen = mat2(0.7071, -0.7071, 0.7071, 0.7071);
  float pitch = 0.0125;
  vec2 cell = screen * sd / pitch;
  float fade = smoothstep(-0.18, -0.95, sd.y / uSun.z);
  float screenDot = aa((1.0 - fade) * 0.98 - length(fract(cell) - 0.5) + step(fade, 0.02));
  sun *= screenDot;
  // Cloud bars cut through it.
  float cut = 0.0;
  if (sr < uSun.z * 1.1) for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 c = vec2(uSun.z * (hash(fi + 3.0) * 1.9 - 0.95), uSun.z * (-0.12 - 0.23 * fi));
    float half_ = uSun.z * (0.5 + 0.5 * hash(fi + 8.0));
    vec2 q = sd - c;
    float e = 0.0105 * (1.0 + 0.25 * fi) * (1.0 - pow(abs(q.x) / half_, 2.0)) - abs(q.y + (N(vec2(sp.x * 0.5, fi * 0.27)).r - 0.5) * 0.02);
    cut = max(cut, aa(e + (wob.g - 0.5) * 0.006));
  }
  sun *= 1.0 - cut;
  col = mix(col, RED, sun * step(0.0, horizon));

  // Broken horizon of mountains, lit from the left, kept clear of the figure.
  vec2 mq = vec2((sp.x - uFocus.x) / uRange.x, horizon * uRange.y);
  float grown = smoothstep(0.1, 0.8, draw);
  if (mq.y > -0.01 && mq.y < 0.3 && grown > 0.0) for (int i = 0; i < 5; i++) {
    vec3 m = i == 0 ? vec3(0.74, 0.21, 0.34) : i == 1 ? vec3(-0.37, 0.09, 0.15) : i == 2 ? vec3(0.4, 0.13, 0.22) : i == 3 ? vec3(0.93, 0.13, 0.26) : vec3(-0.2, 0.05, 0.12);
    vec2 k = peak(mq, m.x, m.y * grown, m.z, float(i) * 0.171 + 0.05);
    col = mix(col, mix(PAPER, INK, k.x), k.y * step(0.0, horizon) * step(0.01, grown));
  }

  // G-buffer.
  // Upsample from texels of the same form only, so edges never bleed.
  ivec2 size = textureSize(tB, 0);
  vec2 tx = uv * vec2(size) - 0.5;
  ivec2 corner = ivec2(floor(tx));
  vec2 f = fract(tx);
  ivec2 nearest = clamp(corner + ivec2(step(0.5, f)), ivec2(0), size - 1);
  vec4 a0 = texelFetch(tA, nearest, 0), b0 = texelFetch(tB, nearest, 0);
  // Before the iron arrives the G-buffer is not drawn and may hold an old frame.
  int id = uBar.w > 0.5 ? int(b0.w + 0.5) : 0;
  bool body0 = id >= 1 && id <= 11;
  vec4 a = vec4(0.0), b = vec4(0.0);
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1);
    ivec2 at = clamp(corner + o, ivec2(0), size - 1);
    vec4 ai = texelFetch(tA, at, 0), bi = texelFetch(tB, at, 0);
    bool bodyI = bi.w > 0.5 && bi.w < 11.5;
    vec2 w2 = mix(1.0 - f, f, vec2(o));
    float w = w2.x * w2.y * (bodyI == body0 && (!body0 || abs(ai.w - a0.w) < 0.05) ? 1.0 : 0.0);
    a += ai * w;
    b += bi * w;
    total += w;
  }
  a = total > 1e-3 ? a / total : a0;
  b = total > 1e-3 ? b / total : b0;
  float t = a.w;
  float mpp = t * 2.0 / (uLens.x * uRes.y);
  vec3 p = uCam + rd * t;

  // Floor: shadows are solid; on the black page only the light around the feet is drawn.
  float floorMask = step(horizon, 0.0);
  vec3 fp = uCam + rd * (uCam.y / max(-rd.y, 1e-3));
  vec4 fn = N(vec2(fp.x * 0.16 + fp.z * 0.05, fp.z * 0.55));
  float sh = id == 12 ? b.y : 1.0;
  float nearby = step(length(fp.xz), 3.4);
  float dark = aa(0.45 - sh + (fn.b - 0.5) * 0.5) * nearby;
  float pool = smoothstep(2.3, 0.2, length(fp.xz - vec2(0.0, 0.1)));
  pool *= smoothstep(-0.05, 0.4, dot(sp, uSafe.xy) - uSafe.z);
  float lit = aa(pool * 1.05 - fn.b * 0.9 - 0.12) * (1.0 - dark) * step(0.05, pool);
  vec3 floorCol = mix(mix(PAPER, INK, dark), mix(INK, PAPER, lit), page);
  float inked = aa(draw * 3.4 - length(fp.xz) - (fn.b - 0.5) * 1.2);
  col = mix(col, floorCol, floorMask * mix(inked, 1.0, step(0.999, draw)));

  // Impact: ink thrown out from under the plates, behind the figure.
  float drops = 0.0, bloody = 0.0;
  if (uShock.w > 0.001) {
    vec2 d = (sp - uShock.xy) * vec2(0.66, 1.0);
    float r = length(d), ease = 1.0 - pow(1.0 - uShock.z, 2.6);
    float room = smoothstep(-0.02, 0.22, dot(sp, uSafe.xy) - uSafe.z);
    float spikes = 0.0;
    for (int k = 0; k < 2; k++) {
      float n = k == 0 ? 90.0 : 150.0;
      float s2 = (atan(d.y, d.x) / 6.2831853 + 0.5) * n;
      float i2 = mod(floor(s2), n), h = hash(i2 + 3.0 + float(k) * 31.0), h2 = hash(i2 * 2.3 + 9.0);
      float head = ease * mix(0.3, 1.45, h * h);
      float tail = mix(0.0, 1.35, pow(uShock.z, 1.1)) * mix(0.6, 1.1, h2);
      float along2 = (r - tail) / max(head - tail, 1e-3);
      float w = head > tail ? 0.46 * smoothstep(0.85, 0.45, uShock.z) * smoothstep(0.0, 0.9, along2) * sqrt(max(1.0 - pow(max(along2, 0.0), 14.0), 0.0)) * step(along2, 1.0) : 0.0;
      float wide = w * room - 0.03;
      spikes = max(spikes, aa(wide - abs(fract(s2) - 0.5)) * step(1.5, wide * r * 12.566 / n * uRes.y));
      vec2 h3 = hash2(vec2(i2, 5.0 + float(k)));
      float reach = head * (1.06 + 0.4 * h3.x);
      float size = 0.0105 * h3.y * h3.y * h3.y * (1.0 - 0.4 * uShock.z) * room;
      size = min(size, r * 2.6 / n);
      float drop = aak(size - length(vec2((fract(s2) - 0.5) * r * 6.2831853 / n, (r - reach) * 0.6)), uRes.y) * step(0.001, size);
      drops = max(drops, drop);
      bloody = max(bloody, drop * step(0.72, h2));
    }
    col = mix(col, PAPER, spikes);
  }

  // Spatter where the plates came down.
  if (uSpatter.z > 0.0 && dot(sp, uSafe.xy) > uSafe.z) {
    for (int k = 0; k < 2; k++) {
      float g = k == 0 ? 0.034 : 0.013;
      vec2 c = floor(sp / g);
      vec2 h = hash2(c + 90.0 + 31.0 * float(k));
      vec2 centre = (c + 0.25 + 0.5 * h) * g;
      vec2 l = centre - vec2(uSpatter.x, uSpatter.w), r = centre - vec2(uSpatter.y, uSpatter.w);
      float near = max(smoothstep(0.26, 0.05, length(l * vec2(0.8, 1.0))), smoothstep(0.3, 0.05, length(r * vec2(0.8, 1.0)))) * smoothstep(0.0, 0.16, dot(centre, uSafe.xy) - uSafe.z);
      float chance = fract(h.x * 17.3 + h.y * 5.1);
      float size = g * (0.05 + 0.24 * pow(fract(h.y * 9.7), 3.0)) * step(1.0 - near * 0.34 * uSpatter.z, chance);
      col = mix(col, line, aak(size - length((sp - centre) * vec2(1.0, 1.0 + 0.5 * h.x)), uRes.y) * step(0.0002, size));
    }
  }

  // Opening stroke: one loaded brush, left to right.
  vec2 sa = uStrokeEnds.xy, sb = uStrokeEnds.zw;
  vec2 dir = sb - sa;
  float len = length(dir);
  dir /= len;
  vec2 sq = vec2(dot(sp - sa, dir), dot(sp - sa, vec2(-dir.y, dir.x)));
  float s01 = sq.x / len;
  float hair = N(vec2(sq.x * 0.2 + 0.1, sq.y * 1.3 + 0.4)).b;
  float swell = 0.86 + 0.2 * sin(s01 * 4.4 + 0.9) + 0.3 * smoothstep(0.16, 0.02, s01);
  float width = uStroke.y * swell * sqrt(clamp((s01 + 0.03 + (hair - 0.5) * 0.05) * 26.0, 0.0, 1.0));
  float body = width - abs(sq.y + 0.01 * sin(s01 * 3.0)) + (N(vec2(sq.x * 0.5, 0.2)).r - 0.5) * 0.02 * step(0.002, width) - 0.001;
  // The brush runs dry on the way: hairs part from the edges inwards.
  float rim01 = abs(sq.y) / max(uStroke.y, 1e-3);
  float dry = smoothstep(0.22, 1.05, s01) * 0.42 + rim01 * 0.12 + uStroke.z * 0.75;
  float brush = aa(body) * aa(hair - 0.24 - dry) * aa(uStroke.x * 1.16 - s01 - (hair - 0.35) * 0.3);
  col = mix(col, INK, brush * step(0.0001, uStroke.x));

  // ---------------------------------------------------------------- figure
  float solid = id >= 1 && id <= 11 ? 1.0 : 0.0;
  vec3 pf = vec3(abs(p.x), p.yz);
  vec3 nf = vec3(a.x * sign(p.x), a.yz);
  vec3 origin = uHip, axis = uTorsoUp;
  float bend = 2.2, weight = 0.0, freq = 1.0;
  if (id == 2 || id == 3 || id == 4) { origin = uElbow; axis = uArmDown; }
  else if (id == 5) { origin = uKnee; axis = uThighDown; }
  else if (id == 6) { origin = uKnee; axis = uShankDown; }
  else if (id == 7) { origin = vec3(0.0); axis = normalize(vec3(0.25, 0.25, 1.0)); weight = 0.4; }
  else if (id == 8) { origin = uHead; axis = normalize(uHeadUp + uHeadFront * 0.5); weight = 0.42; }
  else if (id == 9) { origin = uHead; axis = normalize(uHeadFront - uHeadUp * 0.3); weight = 0.5; }
  else if (id >= 10) { origin = vec3(0.0); axis = vec3(1.0, 0.0, 0.0); bend = 0.0; }
  float u = dot(pf - origin, axis);

  float key = dot(a.xyz, uLight);
  float tone = smoothstep(-0.05, 0.85, key) * smoothstep(0.1, 0.55, b.y);
  tone *= mix(0.35, 1.0, smoothstep(0.25, 0.8, b.z));
  vec3 rimDir = normalize(uCamX * 0.78 + vec3(0.0, 0.42, 0.0) + uCamZ * 0.42);
  float rim = smoothstep(0.5, 0.8, dot(a.xyz, rimDir)) * smoothstep(0.3, 0.6, b.z);

  vec3 base = PAPER;
  if (id == 1) {
    float along = dot(pf - uHip, uTorsoUp);
    float belt = aa(0.052 - abs(along - 0.105));
    base = mix(base, RED, belt);
    float shorts = aa(0.055 - along);
    weight = mix(0.0, 0.62, shorts);
    if (nf.z > 0.0 || dot(nf, uTorsoFront) > 0.0) {
      // Buckle and drawstring say which way he faces.
      float bx = pf.x, by = along - 0.105;
      float plate = max(bx - 0.034, abs(by) - 0.031);
      base = mix(base, PAPER, aa(-plate));
      weight = mix(weight, plate > -0.007 || (bx < 0.004 && by > -0.02) ? 1.5 : -1.0, aa(-plate) * belt);
      float lace = abs(bx - 0.008 - 0.012 * sin(along * 24.0 + 1.0)) - 0.0028;
      weight = mix(weight, -1.0, aa(-lace) * step(along, 0.052) * step(-0.045, along));
    }
  } else if (id == 5) {
    weight = 0.62 * aa(0.232 - dot(pf - uHipJoint, uThighDown));
  } else if (id == 7) {
    float sole = aa(0.019 - p.y);
    weight = mix(0.78, -1.0, sole);
  } else if (id == 8) {
    // The brow keeps the eyes black; only the planes that face the light survive.
    vec3 v = pf - uHead;
    float hy = dot(v, uHeadUp), hz = dot(v, uHeadFront);
    float face = smoothstep(-0.03, 0.0, hz) * smoothstep(-0.12, -0.105, hy);
    float socket = smoothstep(0.024, 0.016, abs(hy + 0.008)) * step(0.045, hz) * smoothstep(0.006, 0.014, pf.x);
    float jaw = smoothstep(-0.052, -0.06, hy) * smoothstep(-0.1, -0.09, hy) * step(0.02, hz);
    weight = mix(0.1, 0.08, face) + socket + jaw * 0.32;
  } else if (id == 9) {
    weight = 1.2;
  } else if (id == 4) {
    // Fingers.
    vec2 k = vec2(pf.x - uGrip.x, p.y - uGrip.y);
    float gap = abs(k.x - floor(k.x / 0.0225 + 0.5) * 0.0225);
    weight = smoothstep(0.0032, 0.0014, gap) * step(k.y, 0.026) * step(abs(k.x), 0.034);
    freq = 0.0;
  }

  // Plates: brushed bands across the rims, turned rings on the faces.
  float ringInk = 0.0, isFace = 0.0;
  if (id == 11) {
    vec2 q = vec2(p.z - uGrip.z, p.y - uGrip.y + uBar.x * 0.62);
    float r = length(q), turn = atan(q.y, q.x);
    isFace = step(0.6, abs(nf.x)) * step(0.06, r);
    float glint = 0.5 + 0.5 * cos(2.0 * (turn - 2.3 + uLight.x * 0.6));
    // Seen at a slant, so thin rings need the true width of a pixel across them.
    float w = 0.0085 * glint * glint * glint, k = 1.0 / max(fwidth(r), 1e-5);
    ringInk = max(max(aak(w - abs(r - 0.285), k), aak(w * 0.8 - abs(r - 0.236), k)), max(aak(w * 0.9 - abs(r - 0.125), k), aak(w * 0.6 - abs(r - 0.1), k))) * step(1.6 / k, w);
    u = turn * 0.31;
    freq = 0.8;
    weight = 0.4 + 1.4 * (1.0 - b.z);
  }

  float stripe = u / uPen.x * freq + dot(nf, axis) * bend;
  float saw = abs(fract(stripe) - 0.5) * 2.0;
  // Where strokes would fall closer than the pen is wide, the inker fills in.
  float crowded = step(0.27, fwidth(stripe));
  float patch_ = N(pf.xy * 0.55 + pf.z * 0.4).r;
  float feather = mix(0.18, 0.95, smoothstep(0.36, 0.62, patch_));
  float darkness = 1.0 - max(tone, rim * 0.96) + weight + uPen.z * 0.1;
  if (base.g < 0.1) { darkness = darkness * 0.62 - 0.1; feather = 0.25; }
  float e = darkness - 0.5 - feather * (saw - 0.5) + (wob.g - 0.5) * 0.25;
  float black = mix(aa(e), aa(darkness - 0.5), crowded);
  vec3 body3 = mix(base, INK, black);
  body3 = mix(body3, mix(INK, PAPER, ringInk), isFace);

  // Strain: red ink creeps up the vessels, starting at the grip.
  float across = dot(pf - origin, normalize(cross(axis, uCamZ)));
  float path = u * 34.0 + float(id) * 1.7;
  float v1 = abs(across - 0.013 - 0.011 * sin(path) - 0.004 * sin(path * 2.7));
  float v2 = abs(across + 0.016 - 0.012 * sin(path * 0.8 + 2.0) - 0.003 * sin(path * 3.1));
  float v3 = abs(across - 0.002 - 0.02 * sin(path * 0.55 + 4.0));
  float reached = smoothstep(0.0, 0.25, (uPen.z - 0.45) * 2.2 - length(pf - uGrip) * 1.0);
  float thick = 0.0034 * reached * (0.6 + 0.6 * wob.r);
  float skin = (id == 8 ? 0.0 : id == 1 ? step(0.3, u) : id >= 2 && id <= 6 ? 1.0 : 0.0) * step(weight, 0.05);
  float vein = max(aak(thick - v1, 1.0 / mpp), max(aak(thick * 0.8 - v2, 1.0 / mpp), aak(thick * 0.55 - v3, 1.0 / mpp)));
  body3 = mix(body3, RED, vein * skin * step(0.01, reached) * step(0.32, dot(a.xyz, -rd)));

  // Contours. Outside: angular distance to the form in front. Inside: how far the surface has turned away.
  float facing = max(dot(a.xyz, -rd), 0.0);
  float inside = facing * facing * (id >= 10 ? 0.012 : 0.03) / mpp;
  float outside = b.x * uLens.x * uRes.y * 0.5;
  float side = smoothstep(0.35, -0.5, key);
  float pen = uPen.y * mix(0.55, 1.5, max(side, smoothstep(0.45, 0.7, wob2.r)));
  // Contours swell on the side away from the light, the white separation on the side facing it.
  vec2 away2 = vec2(dFdx(b.x), dFdy(b.x)) + 1e-7;
  float lee = dot(normalize(away2), normalize(vec2(dot(uLight, uCamX), dot(uLight, uCamY))));
  float gutter = uPen.y * mix(0.25, 1.15, smoothstep(-0.7, 0.3, lee));
  // The jaw melts into the shadow it throws on the chest.
  gutter *= smoothstep(0.16, 0.24, length(pf - uHead));
  if (solid < 0.5) gutter = uPen.y * 1.1 * smoothstep(0.35, 0.75, uStory.x);
  // Broad surfaces turn slowly, so sharpen by the real gradient or the edge greys out.
  float turnedAway = pen * (id >= 10 ? 0.55 : 0.8) - inside;
  float inner = clamp(turnedAway / clamp(fwidth(turnedAway), 0.004, 1.0) + 0.5, 0.0, 1.0) * solid;
  float outer = clamp(pen * 0.9 - outside + 0.5, 0.0, 1.0);
  float halo = clamp(pen * 0.9 + gutter - outside + 0.5, 0.0, 1.0);
  if (id == 11) { outer = 0.0; halo = 0.0; }
  float rimLine = 1.0 - smoothstep(0.2, 0.6, rim);

  // Draw-in: contours run ahead of the blacks, outwards from the bar.
  float away = length(pf.yz - uGrip.yz) + max(0.0, abs(p.x) - 1.0) * 0.4 + (wob.r - 0.5) * 0.35;
  bool iron = id >= 10;
  float lineIn = iron ? 1.0 : aa(draw * 1.9 - away);
  float fillIn = iron ? 1.0 : aa(draw * 1.75 - 0.28 - away);

  vec3 onBody = mix(ground, body3, fillIn);
  onBody = mix(onBody, INK, inner * rimLine * lineIn);
  col = mix(col, onBody, solid * max(fillIn, lineIn));
  float present = max(uBar.z, uBar.w);
  col = mix(col, PAPER, halo * present * (id >= 1 && id <= 11 ? fillIn : 1.0));
  col = mix(col, INK, outer * present * mix(lineIn, 1.0, 1.0 - solid));

  // ---------------------------------------------------------------- on top
  // Chalk.
  if (uDust.w > 0.001) {
    for (int k = 0; k < 2; k++) {
      float g = 0.016 + 0.017 * float(k);
      vec2 q = sp + vec2(0.0, uDust.z * (0.6 + 0.5 * float(k)));
      vec2 c = floor(q / g);
      vec2 h = hash2(c + 40.0 * float(k));
      vec2 centre = (c + 0.2 + 0.6 * h) * g;
      float near = smoothstep(0.34, 0.02, length((centre - vec2(0.0, uDust.z * (0.6 + 0.5 * float(k))) - uDust.xy) * vec2(0.75, 1.0)));
      float size = g * 0.15 * pow(fract(h.x * 7.3), 2.0) * step(1.0 - near * uDust.w * 0.6, h.y);
      col = mix(col, PAPER, aak(size - length(q - centre), uRes.y) * step(0.0004, size));
    }
  }

  col = mix(col, mix(PAPER, RED, bloody), drops);

  for (int i = 0; i < 3; i++) {
    vec4 s = uBlots[i];
    if (s.z < 0.0) continue;
    float grow = 1.0 - exp(-s.z * 16.0);
    float gone = smoothstep(1.4, 2.6, s.z);
    float m = blot(sp - s.xy, 0.05 * uRange.x * grow, s.w) * aa(1.02 - gone * 1.4 - (1.0 - N(sp * 2.0).g) * step(0.001, gone));
    col = mix(col, i == 1 ? RED : line, m);
  }

  // The flood: black rises from the bottom behind a white crest.
  if (uStory.w > 0.0001) {
    float q = uStory.w;
    // Runs of ink climb ahead of the level.
    float base2 = -0.62 + q * 1.3 + 0.05 * sin(sp.x * 2.3 + 1.0) + 0.02 * sin(sp.x * 6.1 + 4.0);
    float d = sp.y - base2;
    for (int k = 0; k < 3; k++) {
      float cellX = floor(sp.x / 0.062) + float(k) - 1.0;
      vec2 h2 = hash2(vec2(cellX, 17.0));
      float r = mix(0.005, 0.02, h2.y * h2.y);
      float top = base2 + 0.03 + 0.26 * pow(h2.x, 5.0) * smoothstep(0.0, 0.35, q);
      float x0 = (cellX + 0.3 + 0.4 * h2.y) * 0.062;
      float dc = length(vec2(sp.x - x0, max(sp.y - top, 0.0))) - r;
      float hk = max(0.055 - abs(d - dc), 0.0) / 0.055;
      d = min(d, dc) - hk * hk * 0.055 * 0.25;
    }
    float level = -d + (wob.g - 0.5) * 0.004;
    float lip = 0.0045 + 0.009 * smoothstep(0.35, 0.65, wob2.r);
    // Beads thrown off the crest.
    float g = sp.x * 20.0;
    vec2 h4 = hash2(vec2(floor(g), 3.0));
    float bead = aak(0.0085 * h4.x * h4.x - length(vec2((fract(g) - 0.5) / 20.0, level + 0.03 + 0.07 * h4.y)), uRes.y) * step(0.3, h4.x);
    col = mix(col, PAPER, max(aa(level + lip), bead) * (1.0 - step(0.999, q)));
    col = mix(col, INK, aa(level));
  }

  outColor = vec4(toSRGB(clamp(col, 0.0, 1.0)), 1.0);
}
`;

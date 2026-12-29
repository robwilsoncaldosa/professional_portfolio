/**
 * The room behind him, in the same three inks: black, unless a light falls on
 * it. Drawn straight onto the wall in metres, so it needs no geometry.
 */
export const ROOM = /* glsl */ `
/** x face, y ink, z red. The hands: hour, minute, second */
vec3 clockFace(vec2 q, float r, float k, vec3 turn) {
  float d = length(q);
  float face = aak(r - d, k);
  float mark = atan(q.x, q.y) / 6.28318 * 12.0;
  float off = abs(fract(mark + 0.5) - 0.5) / 12.0 * 6.28318 * d;
  float ink = aak(0.075 * r - abs(d - 0.925 * r), k);
  ink = max(ink, aak(0.035 * r - off, k) * step(0.66 * r, d) * step(d, 0.82 * r));
  vec2 h = vec2(sin(turn.x), cos(turn.x)), m = vec2(sin(turn.y), cos(turn.y)), s = vec2(sin(turn.z), cos(turn.z));
  ink = max(ink, stroke(q, -h * 0.08 * r, h * 0.46 * r, 0.085 * r, k));
  ink = max(ink, stroke(q, -m * 0.08 * r, m * 0.7 * r, 0.06 * r, k));
  float red = max(stroke(q, -s * 0.2 * r, s * 0.76 * r, 0.03 * r, k), aak(0.07 * r - d, k));
  return vec3(face, ink * face, red * face);
}

float limb(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  vec2 d = b - a;
  float h = clamp(dot(p - a, d) / max(dot(d, d), 1e-5), 0.0, 1.0);
  return length(p - a - d * h) - mix(ra, rb, h);
}
/** His shadow. It has a will of its own. */
float shadowSelf(vec2 w) {
  vec2 up = normalize(uShade[1] - uShade[2]);
  float d = limb(w, uShade[2], uShade[1] - up * 0.05, 0.2, 0.15);
  // Head, with his hair.
  vec2 face = normalize(uShade[0] - uShade[1]);
  vec2 h = w - uShade[0];
  h = vec2(dot(h, vec2(face.y, -face.x)), dot(h, face));
  d = smin(d, limb(w, uShade[1], uShade[0], 0.088, 0.07), 0.06);
  d = smin(d, length(h * vec2(1.1, 0.9)) - 0.14, 0.02);
  d = smin(d, length((h - vec2(0.035, 0.1)) * vec2(0.8, 1.25)) - 0.085 - 0.006 * sin(h.x * 70.0), 0.03);
  d = smin(d, limb(w, uShade[2], uShade[3], 0.17, 0.12), 0.08);
  // Two arms with light between them, so that they read as arms.
  float arm = min(limb(w, uShade[1] - up * 0.03, uShade[4], 0.07, 0.052), limb(w, uShade[4], uShade[5], 0.052, 0.036));
  arm = smin(arm, length(w - uShade[5]) - 0.056, 0.015);
  float other = smin(limb(w, uShade[1] - up * 0.24, uShade[6], 0.066, 0.036), length(w - uShade[6]) - 0.054, 0.015);
  return smin(d, min(arm, other), 0.025);
}

/** How much of the light from the doorway gets past him to this point of the floor: open_ */
vec3 room(vec3 rd, float open_) {
  vec3 o = roomSpace(uCam), r = roomSpace(uCam + rd) - o;
  float tw = -o.z / min(r.z, -1e-3);
  vec3 w = o + r * tw;
  float k = uLens.x * uRes.y / (2.0 * tw);
  vec4 grain = N(vec2(w.x * 0.21, w.y * 0.84));
  vec3 col = INK;

  // Lamplight on the wall, round like the sun was.
  vec2 lamp = w.xy - vec2(-1.5, 1.24);
  float radius = 1.04;
  float edge = radius - length(lamp) + (grain.b - 0.45) * 0.12;
  float lit = aa(edge);
  float low = smoothstep(0.1, -0.75, lamp.y / radius);
  vec2 cell = mat2(0.7071, -0.7071, 0.7071, 0.7071) * lamp / 0.042;
  lit *= aa((1.0 - low) * 0.98 - length(fract(cell) - 0.5) + step(low, 0.02));
  // Outside of it a few strokes still catch some.
  float outer = aa(0.16 + edge * 0.55 - abs(fract(w.y / 0.05 + 0.25 * grain.r) - 0.5)) * aa(grain.b - 0.5) * step(edge, 0.0);
  lit = max(lit, outer);
  float self = aak(shadowSelf(w.xy) + (N(w.xy * 0.4).g - 0.5) * 0.02, k);
  // Things keep a hard edge even where the wall is dark.
  col = mix(col, PAPER, lit * self * uGlow.x);

  // The doorway, and the strip of floor behind it.
  float hole = max(abs(w.x) - uBar.y, w.y - 2.04);
  float frame_ = max(max(abs(w.x) - uBar.y - 0.085, w.y - 2.125), -hole);
  col = mix(col, INK, aak(-frame_, k));
  col = mix(col, PAPER, aak(0.008 - abs(max(abs(w.x) - uBar.y - 0.08, w.y - 2.12)), k) * uGlow.y);
  col = mix(col, PAPER, aak(-hole, k) * uGlow.y);
  col = mix(col, INK, aak(0.007 - abs(w.y - 0.2), k) * aak(-hole, k));

  // The clock. Now it runs.
  vec3 face = clockFace(w.xy - uClock.xy, uClock.z, k, uHands);
  col = mix(col, PAPER, face.x * uGlow.y);
  col = mix(col, INK, face.y);
  col = mix(col, RED, face.z * uGlow.y);

  // Where the wall meets the floor.
  float joint_ = aak(0.006 - abs(w.y - 0.004), k) * step(uBar.y, abs(w.x)) * aa(grain.b - 0.42 + 0.3 * exp(-abs(w.x) * 0.9));
  col = mix(col, PAPER, joint_ * uGlow.y);
  if (w.y >= 0.0) return col;

  vec3 g = o + r * (-o.y / min(r.y, -1e-3));
  // The doorway thrown onto the floor by the light in the hall.
  vec3 hall = roomSpace(uDoor);
  float spread = uBar.y - abs(mix(g.x, hall.x, g.z / (g.z - hall.z)));
  float reach_ = N(vec2(g.x * 0.5, g.z * 0.16)).b;
  float strip = aa(spread + (N(g.xz * 0.6).g - 0.5) * 0.02) * aa(1.35 - g.z + (reach_ - 0.5) * 1.5) * aa(open_ - 0.45);
  return mix(INK, PAPER, strip * uGlow.y);
}
`;

import { FOREARM, PALM, SHANK, SPINE, THIGH, UPPER_ARM } from './stance';

const f = (value: number) => value.toFixed(4);

/**
 * Signed distance field of an ordinary man of 1.63 m and 70 kg in a T-shirt,
 * shorts and trainers, of the bar he is working on, and of his bed. Every
 * part lives in the space of its own bone: x outwards, y along the bone, z to its front.
 * The torso and head are symmetric in their own space; limbs come in pairs.
 */
export const BODY = /* glsl */ `
uniform vec3 uHip, uTorsoUp, uTorsoFront, uTorsoSide;
uniform vec3 uShoulder[2], uUpper[2], uUpperFront[2], uElbow[2], uFore[2], uForeFront[2];
uniform vec3 uHand[2], uHandDir[2], uHandBack[2];
uniform vec3 uHipJoint[2], uThigh[2], uThighFront[2], uKnee[2], uShank[2], uShankFront[2];
uniform vec3 uAnkle[2], uToe[2], uSole[2];
uniform vec3 uHead, uHeadUp, uHeadFront;
/** x fitness, 1 is fit and more is a dream, y closed hands, z how far the shirt has ridden up, w roundness of the back */
uniform vec4 uBuild;
/** A box around all of him: middle and half its size */
uniform vec3 uBoundAt, uBoundHalf;
/** x height, y half width, z 0 none, 1 on posts, 2 in a doorway, w the bed is there */
uniform vec4 uBar;
/** His place in the room: x, z, sine and cosine of his heading. The bar hangs over the origin of the room. */
uniform vec4 uRoom;
/** Middle of the bed in the room, cosine and sine of its turn */
uniform vec4 uBed;

const int SHIRT = 1, SLEEVE = 2, ARM = 3, HAND = 4, SEAT = 5, SHORTS = 6, LEG = 7, SHOE = 8, HEAD = 9, HAIR = 10, IRON = 11, BED = 12, GROUND = 15;
const float SLEEVE_END = 0.16;
const float SHORTS_END = 0.275;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r) {
  float k0 = length(p / r), k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}
/** Tapered capsule with a belly. */
float seg(vec3 p, vec3 a, vec3 b, float ra, float rb, float belly) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h) - belly * 4.0 * h * (1.0 - h);
}
/** The same, flattened to s along z. */
float slab(vec3 p, vec3 a, vec3 b, float ra, float rb, float s) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  vec3 q = pa - ba * h;
  q.z /= s;
  return (length(q) - mix(ra, rb, h)) * s;
}
float box(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float capsuleBound(vec3 p, vec3 o, vec3 dir, float len, float r) {
  vec3 v = p - o;
  return length(v - dir * clamp(dot(v, dir), 0.0, len)) - r;
}
vec3 bone(vec3 p, vec3 o, vec3 down, vec3 front, float out_) {
  vec3 v = p - o;
  return vec3(dot(v, cross(front, down)) * out_, dot(v, down), dot(v, front));
}
/** The rounded back is a bend of space, so everything on the torso follows it. */
vec3 torsoSpace(vec3 p) {
  vec3 v = p - uHip;
  vec3 q = vec3(dot(v, uTorsoSide), dot(v, uTorsoUp), dot(v, uTorsoFront));
  float over = max(q.y - 0.15, 0.0);
  q.z -= ${f(SPINE)} * uBuild.w * over * over;
  return q;
}
vec3 headSpace(vec3 p) {
  vec3 v = p - uHead;
  return vec3(dot(v, cross(uHeadUp, uHeadFront)), dot(v, uHeadUp), dot(v, uHeadFront));
}
float hemLine(float x) { return -0.085 + uBuild.z + 0.4 * x * x; }

float sdShirt(vec3 q) {
  float soft = 1.0 - uBuild.x, more = max(-soft, 0.0);
  // The belly carries the cloth, which then falls straight down from its widest point.
  vec3 b = vec3(q.x, q.y - clamp(q.y, -0.12, 0.07), q.z - 0.02 - 0.036 * soft);
  float d = ell(b, vec3(0.153 + 0.02 * soft, 0.18, 0.11 + 0.042 * soft));
  d = smin(d, ell(q - vec3(0.0, 0.285, -0.004), vec3(0.156 + 0.016 * more, 0.19, 0.114 + 0.012 * more)), 0.08);
  d = smin(d, ell(q - vec3(0.068, 0.315, 0.066), vec3(0.085, 0.075, 0.036)), 0.08);
  // Shoulders, and their slope up to the neck.
  d = smin(d, slab(q, vec3(0.0, 0.42, -0.012), vec3(0.13 + 0.022 * more, 0.41, -0.01), 0.08, 0.066, 0.95), 0.05);
  d = smin(d, seg(q, vec3(0.028, 0.485, -0.018), vec3(0.14, 0.44, -0.012), 0.048, 0.044, 0.0), 0.04);
  return smax(d, hemLine(q.x) - q.y, 0.008);
}
float sdSeat(vec3 q) {
  float d = ell(q - vec3(0.0, -0.035, -0.006), vec3(0.158, 0.118, 0.116));
  return smin(d, ell(q - vec3(0.068, -0.06, -0.052), vec3(0.082, 0.085, 0.072)), 0.04);
}
float sdSleeve(vec3 a) {
  float d = seg(a, vec3(-0.004, 0.0, 0.0), vec3(0.002, 0.2, 0.0), 0.066, 0.074, 0.0);
  return smax(d, a.y - SLEEVE_END, 0.006);
}
float sdArm(vec3 p, int i, float out_, vec3 a) {
  float fit = uBuild.x;
  float d = seg(a, vec3(0.0, 0.04, 0.0), vec3(0.0, ${f(UPPER_ARM)}, 0.0), 0.054, 0.043, 0.002 + 0.004 * fit);
  vec3 w = bone(p, uElbow[i], uFore[i], uForeFront[i], out_);
  float e = seg(w, vec3(0.002, 0.0, 0.0), vec3(0.0, ${f(FOREARM)}, 0.0), 0.042, 0.027, 0.004);
  e = smin(e, seg(w, vec3(0.008, 0.015, 0.0), vec3(0.002, 0.13, 0.0), 0.034, 0.026, 0.008), 0.02);
  return smin(d, e, 0.018);
}
/** Hand space: x along the knuckles, y towards the fingertips, z out of the back of the hand. */
vec3 handSpace(vec3 p, int i, float out_) {
  vec3 v = p - uHand[i];
  return vec3(dot(v, cross(uHandDir[i], uHandBack[i])) * out_, dot(v, uHandDir[i]), dot(v, uHandBack[i]));
}
float sdFist(vec3 h) {
  float d = box(h - vec3(0.0, -0.032, 0.022), vec3(0.04, 0.042, 0.017), 0.014);
  float x = h.x - (clamp(floor(h.x / 0.021 + 1.0), -1.0, 2.0) - 0.5) * 0.021;
  d = smin(d, length(vec2(length(h.yz) - 0.027, x)) - 0.0112, 0.006);
  return smin(d, seg(h, vec3(0.036, -0.045, 0.006), vec3(0.044, -0.01, -0.024), 0.014, 0.011, 0.0), 0.01);
}
float sdHand(vec3 h) {
  if (uBuild.y > 0.99) return sdFist(h);
  float d = slab(h, vec3(0.0, -0.05, 0.0), vec3(0.0, 0.018, 0.0), 0.03, 0.04, 0.42);
  d = smin(d, slab(h - vec3(0.0, 0.0, -0.004), vec3(0.0, 0.02, 0.0), vec3(0.0, 0.082, -0.006), 0.036, 0.025, 0.36), 0.012);
  d = smin(d, seg(h, vec3(0.026, -0.03, -0.004), vec3(0.05, 0.022, -0.012), 0.013, 0.01, 0.0), 0.012);
  return uBuild.y > 0.01 ? mix(d, sdFist(h), uBuild.y) : d;
}
float sdShorts(vec3 t) {
  float d = seg(t, vec3(0.0, 0.02, -0.006), vec3(0.0, 0.32, 0.0), 0.094, 0.097, 0.0);
  return smax(d, t.y - SHORTS_END, 0.006);
}
float sdLeg(vec3 p, int i, float out_, vec3 t) {
  float d = seg(t, vec3(0.0, 0.16, 0.0), vec3(0.0, ${f(THIGH)}, 0.0), 0.078, 0.055, 0.0);
  vec3 s = bone(p, uKnee[i], uShank[i], uShankFront[i], out_);
  d = smin(d, ell(s - vec3(0.0, 0.0, 0.022), vec3(0.04, 0.05, 0.036)), 0.02);
  float c = seg(s, vec3(0.0, 0.01, 0.0), vec3(0.0, ${f(SHANK)}, 0.0), 0.047, 0.031, 0.0);
  c = smin(c, seg(s, vec3(0.0, 0.05, -0.02), vec3(0.0, 0.2, -0.016), 0.044, 0.033, 0.01), 0.03);
  return smin(d, c, 0.02);
}
/** Foot space: x outwards, y up from the sole, z to the toes. */
vec3 shoeSpace(vec3 p, int i, float out_) {
  vec3 v = p - uAnkle[i];
  return vec3(dot(v, cross(uSole[i], uToe[i])) * out_, dot(v, uSole[i]) + 0.08, dot(v, uToe[i]));
}
float sdShoe(vec3 q) {
  float d = seg(q, vec3(0.0, 0.052, -0.03), vec3(0.002, 0.04, 0.095), 0.042, 0.038, 0.0);
  d = smin(d, ell(q - vec3(0.004, 0.03, 0.135), vec3(0.046, 0.034, 0.062)), 0.03);
  d = smin(d, seg(q, vec3(0.0, 0.05, -0.014), vec3(0.0, 0.112, -0.004), 0.041, 0.039, 0.0), 0.02);
  vec2 e = vec2(length(max(abs(q.xz - vec2(0.003, 0.054)) - vec2(0.01, 0.102), 0.0)) - 0.042, abs(q.y - 0.012) - 0.012);
  d = min(d, length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.003);
  return smax(d, -q.y, 0.004);
}

float sdHead(vec3 q) {
  float d = ell(q - vec3(0.0, 0.026, -0.012), vec3(0.075, 0.084, 0.092));
  d = smin(d, ell(q - vec3(0.0, -0.042, 0.024), vec3(0.06, 0.068, 0.062)), 0.03);
  d = smin(d, ell(q - vec3(0.034, -0.036, 0.052), vec3(0.03, 0.032, 0.03)), 0.03);
  d = smin(d, seg(q, vec3(0.044, -0.066, 0.004), vec3(0.012, -0.096, 0.054), 0.02, 0.022, 0.0), 0.025);
  d = smin(d, seg(q, vec3(0.0, 0.002, 0.08), vec3(0.0, -0.022, 0.092), 0.008, 0.014, 0.0), 0.014);
  return smin(d, ell(q - vec3(0.077, -0.006, -0.012), vec3(0.011, 0.029, 0.018)), 0.008);
}
/** Short hair with some height on top. */
float sdHair(vec3 q) {
  float d = ell(q - vec3(0.0, 0.034, -0.014), vec3(0.083, 0.092, 0.1));
  d = smin(d, ell(q - vec3(0.0, 0.096, 0.036), vec3(0.05, 0.026, 0.044)), 0.03);
  // Uneven at the forehead, longer in front of the ears; tufts break the outline.
  float line = 0.066 - max(0.072 - q.z, 0.0) * 0.78 - 0.04 * smoothstep(0.02, -0.05, q.z);
  line += 0.007 * sin(q.x * 150.0 + 1.0) * smoothstep(0.03, 0.07, q.z) - 0.03 * smoothstep(0.014, 0.0, abs(q.z - 0.02)) * step(0.05, q.x);
  d += 0.0022 * sin(q.x * 130.0 + q.z * 60.0) * sin(q.z * 110.0);
  return smax(d, (line - q.y) * 0.7, 0.004);
}
float sdNeck(vec3 p) {
  vec3 base = uHip + uTorsoUp * 0.47 + uTorsoFront * (${f(SPINE)} * uBuild.w * 0.1 - 0.018);
  return seg(p, base, uHead - uHeadUp * 0.05 - uHeadFront * 0.024, 0.065, 0.059, 0.0);
}

vec3 roomSpace(vec3 p) {
  return vec3(p.x * uRoom.w + p.z * uRoom.z + uRoom.x, p.y, p.z * uRoom.w - p.x * uRoom.z + uRoom.y);
}
/** Bed space: x to the foot end, y up from the floor, z to one long side. */
vec3 bedSpace(vec3 r) {
  vec2 v = r.xz - uBed.xy;
  return vec3(v.x * uBed.z - v.y * uBed.w, r.y, v.x * uBed.w + v.y * uBed.z);
}

float sdIron(vec3 p) {
  float x = abs(p.x);
  float d = max(length(vec2(p.y - uBar.x, p.z)) - 0.0165, x - uBar.y);
  // Between two door jambs it only has a rubber foot at each end.
  if (uBar.z > 1.5) return min(d, max(length(vec2(p.y - uBar.x, p.z)) - 0.03, abs(x - uBar.y + 0.02) - 0.02));
  float post = max(length(vec2(x - uBar.y, p.z)) - 0.027, max(p.y - uBar.x - 0.05, -p.y));
  return min(d, min(post, box(vec3(x - uBar.y, p.y - 0.01, p.z), vec3(0.09, 0.05, 0.09), 0.012)));
}
/** His phone, face down. */
float sdPhone(vec3 v) { return box(v - vec3(0.7, 0.425, 0.27), vec3(0.075, 0.007, 0.038), 0.006); }
float sdBlanket(vec3 v) {
  float fold = 0.008 * sin(v.x * 31.0 + 5.0 * v.z) + 0.006 * sin(v.x * 13.0 - 9.0 * v.z);
  float d = ell(v - vec3(-0.12, 0.425, 0.03), vec3(0.5, 0.075, 0.4));
  // It hangs down over the long sides.
  vec3 side = vec3(v.x + 0.14, v.y - 0.32, abs(v.z) - 0.437);
  return (smin(d, box(side, vec3(0.4 + 0.12 * (v.y - 0.3), 0.125, 0.012), 0.012), 0.05) - fold) * 0.8;
}
float sdPillow(vec3 v) {
  vec3 q = v - vec3(-0.69, 0.475, -0.02);
  return box(q, vec3(0.19, 0.05 - 0.5 * q.x * q.x - 0.12 * q.z * q.z, 0.31), 0.04) * 0.8;
}
float sdBed(vec3 v) {
  float near = box(v - vec3(0.0, 0.28, 0.0), vec3(1.0, 0.3, 0.5), 0.0);
  if (near > 0.12) return near;
  float d = box(v - vec3(0.0, 0.32, 0.0), vec3(0.95, 0.1, 0.43), 0.045);
  d = min(d, box(v - vec3(0.0, 0.18, 0.0), vec3(0.93, 0.035, 0.41), 0.008));
  d = min(d, box(vec3(abs(v.x) - 0.87, v.y - 0.075, abs(v.z) - 0.36), vec3(0.028, 0.08, 0.028), 0.006));
  return min(min(d, sdBlanket(v)), min(sdPillow(v), sdPhone(v)));
}
float sdThings(vec3 p) {
  vec3 r = roomSpace(p);
  float d = uBar.z > 0.5 ? sdIron(r) : 1e3;
  return uBar.w > 0.5 ? min(d, sdBed(bedSpace(r))) : d;
}

float map(vec3 p) {
  float d = sdThings(p);
  // Far from him the box is all a ray needs to know. Any closer, and the box itself would throw a soft shadow.
  float whole = length(max(abs(p - uBoundAt) - uBoundHalf, 0.0));
  if (whole > 0.34) return min(d, whole);
  vec3 q = torsoSpace(p);
  q.x = abs(q.x);
  float b = length(q - vec3(0.0, clamp(q.y, -0.04, 0.42), 0.0)) - 0.24;
  float torso = b > 0.1 ? b : min(sdShirt(q), sdSeat(q));
  for (int i = 0; i < 2; i++) {
    float out_ = i == 0 ? 1.0 : -1.0;
    b = min(capsuleBound(p, uShoulder[i], uUpper[i], ${f(UPPER_ARM)}, 0.085), capsuleBound(p, uElbow[i], uFore[i], ${f(FOREARM + PALM + 0.07)}, 0.066));
    if (b > 0.07) d = min(d, b);
    else {
      vec3 a = bone(p, uShoulder[i], uUpper[i], uUpperFront[i], out_);
      torso = smin(torso, sdSleeve(a), 0.05 * smoothstep(0.17, 0.07, a.y) + 0.001);
      d = min(d, smin(sdArm(p, i, out_, a), sdHand(handSpace(p, i, out_)), 0.012));
    }
    b = min(capsuleBound(p, uHipJoint[i], uThigh[i], ${f(THIGH)}, 0.1), capsuleBound(p, uKnee[i], uShank[i], ${f(SHANK)}, 0.062));
    if (b > 0.08) d = min(d, b);
    else {
      vec3 t = bone(p, uHipJoint[i], uThigh[i], uThighFront[i], out_);
      torso = smin(torso, sdShorts(t), 0.05 * smoothstep(0.18, 0.04, t.y) + 0.001);
      d = min(d, sdLeg(p, i, out_, t));
    }
    b = length(p - uAnkle[i] - uToe[i] * 0.05) - 0.17;
    d = min(d, b > 0.08 ? b : sdShoe(shoeSpace(p, i, out_)));
  }
  d = min(d, torso);
  b = length(p - uHead) - 0.15;
  if (b > 0.08) return min(d, b);
  vec3 h = headSpace(p);
  h.x = abs(h.x);
  return min(d, min(sdHair(h), smin(sdHead(h), sdNeck(p), 0.02)));
}

/** Which part it is, plus 16 for his right side. */
float identify(vec3 p) {
  vec3 q = torsoSpace(p);
  q.x = abs(q.x);
  vec2 best = vec2(sdShirt(q), float(SHIRT));
  float d = sdSeat(q);
  if (d < best.x) best = vec2(d, float(SEAT));
  vec3 h = headSpace(p);
  h.x = abs(h.x);
  d = min(sdHead(h), sdNeck(p));
  if (d < best.x) best = vec2(d, float(HEAD));
  d = sdHair(h);
  if (d < best.x) best = vec2(d, float(HAIR));
  for (int i = 0; i < 2; i++) {
    float out_ = i == 0 ? 1.0 : -1.0, side = float(i * 16);
    vec3 a = bone(p, uShoulder[i], uUpper[i], uUpperFront[i], out_);
    d = sdSleeve(a);
    if (d < best.x) best = vec2(d, side + float(SLEEVE));
    d = sdArm(p, i, out_, a);
    if (d < best.x) best = vec2(d, side + float(ARM));
    d = sdHand(handSpace(p, i, out_));
    if (d < best.x) best = vec2(d, side + float(HAND));
    vec3 t = bone(p, uHipJoint[i], uThigh[i], uThighFront[i], out_);
    d = sdShorts(t);
    if (d < best.x) best = vec2(d, side + float(SHORTS));
    d = sdLeg(p, i, out_, t);
    if (d < best.x) best = vec2(d, side + float(LEG));
    d = sdShoe(shoeSpace(p, i, out_));
    if (d < best.x) best = vec2(d, side + float(SHOE));
  }
  vec3 r = roomSpace(p);
  if (uBar.z > 0.5) { d = sdIron(r); if (d < best.x) best = vec2(d, float(IRON)); }
  if (uBar.w > 0.5) { d = sdBed(bedSpace(r)); if (d < best.x) best = vec2(d, float(BED)); }
  return best.y;
}
`;

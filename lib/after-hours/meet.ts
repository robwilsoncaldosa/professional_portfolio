/**
 * Where two scenes meet. One hands over to the next with a cut, and the cut is
 * hidden by a shape they share: the last frame of one is the first of the next.
 * Both scenes move toward these frames on their own (`leave` to 1, `enter` from
 * 0); around the cut the stage lays the exact frame over both, so they only
 * have to come close.
 *
 * Positions are in half screen heights from the centre, y up.
 */
export type Meeting =
  /** Opening to Code: the two dots of a clock, black on lit paper. In Code they are printed on a white key. */
  | 'dots'
  /** Code to Play: a screen fills the frame. The leaving scene shows `frame.next` on it for a while, edge to edge at the end. */
  | 'screen'
  /** Play to Ride: a flashlight's circle in the dark becomes the headlight. */
  | 'light'
  /** Ride to Lift: the crossbar of the handlebar becomes the pull-up bar. */
  | 'bar'
  /** Lift to the end: two dots again, white on black. A dog's eyes. */
  | 'eyes';

export const MEET = {
  dots: { gap: 0.17, radius: 0.075 },
  light: { radius: 0.3 },
  /** `half` is half the thickness. The bar runs across the whole width. */
  bar: { y: 0, half: 0.045 },
  eyes: { gap: 0.17, radius: 0.06 },
} as const;

const KIND: Record<Meeting, number> = { screen: 0, dots: 1, light: 2, bar: 3, eyes: 4 };
export const meetingNumber = (meeting: Meeting) => KIND[meeting];

const f = (n: number) => n.toFixed(4);

/** `vec3 meetFrame(int kind, vec2 p)`: the shared frame, display-encoded. */
export const MEET_GLSL = /* glsl */ `
vec3 litPaper(vec2 p) {
  float edge = smoothstep(0.35, 2.05, length(p * vec2(0.82, 1.12)));
  return mix(vec3(0.945, 0.922, 0.894), vec3(0.50, 0.50, 0.49), edge * edge);
}
float meetDisc(vec2 p, float r) { return 1.0 - smoothstep(r - 0.0025, r + 0.0025, length(p)); }
vec3 meetFrame(int kind, vec2 p) {
  if (kind == 1) {
    float ink = max(meetDisc(p - vec2(0.0, ${f(MEET.dots.gap)}), ${f(MEET.dots.radius)}), meetDisc(p + vec2(0.0, ${f(MEET.dots.gap)}), ${f(MEET.dots.radius)}));
    return mix(litPaper(p), vec3(0.035), ink);
  }
  if (kind == 2) {
    float d = length(p);
    float core = 1.0 - smoothstep(${f(MEET.light.radius * 0.82)}, ${f(MEET.light.radius)}, d);
    float halo = exp(-max(d - ${f(MEET.light.radius * 0.8)}, 0.0) * 5.5);
    return min(vec3(1.0), vec3(1.0, 0.965, 0.88) * core + vec3(1.0, 0.80, 0.52) * halo * 0.42);
  }
  if (kind == 3) {
    float y = (p.y - ${f(MEET.bar.y)}) / ${f(MEET.bar.half)};
    float body = 1.0 - smoothstep(0.94, 1.02, abs(y));
    float shade = 0.10 + 0.62 * pow(max(0.0, 1.0 - abs(y - 0.42) * 1.15), 2.0) + 0.10 * smoothstep(-0.4, -0.9, y);
    float along = 0.55 + 0.45 * exp(-p.x * p.x * 0.55);
    return mix(vec3(0.030, 0.032, 0.040), vec3(0.93, 0.95, 1.0) * shade * along, body);
  }
  if (kind == 4) {
    vec2 q = vec2(abs(p.x) - ${f(MEET.eyes.gap)}, p.y);
    return vec3(meetDisc(q, ${f(MEET.eyes.radius)}) * 0.96);
  }
  return vec3(0.0);
}
`;

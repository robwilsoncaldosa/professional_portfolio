import { REST, type Pose } from './dog';

// What goes on in him. The visitor gives him something to look at, a reason to
// bark, and now and then a letter to hold. Nothing here sets a joint directly:
// every wish pulls on a spring, so whatever interrupts what, he never jerks.

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Up and down again between two moments, without a corner at either end. */
const wave = (a: number, b: number, x: number) => (x <= a || x >= b ? 0 : 0.5 - 0.5 * Math.cos(((x - a) / (b - a)) * Math.PI * 2));

class Spring {
  value = 0;
  private speed = 0;
  /** `stiff` is how fast, in radians a second; below 1, `damp` lets it swing past a little. */
  constructor(private readonly stiff: number, private readonly damp: number) {}
  to(target: number, dt: number) {
    const steps = Math.ceil(dt * 240);
    for (let i = 0; i < steps; i++) {
      const step = dt / steps;
      this.speed += ((target - this.value) * this.stiff * this.stiff - this.speed * 2 * this.damp * this.stiff) * step;
      this.value += this.speed * step;
    }
    return this.value;
  }
}

/** Seconds: he crouches, barks, and hops twice, which takes him once around. */
const TRICK = { bark: 0.14, up: 0.46, middle: 0.90, down: 1.36, end: 1.56, happy: 5.2 };

export type Noise = 'bark' | 'tail' | 'land';

export class Mood {
  readonly pose: Pose = { ...REST };
  readonly gaze = { x: 0, y: 0 };
  lid = 0;
  smile = 0;
  /** 0 the letter lies on the floor, 1 he holds it. */
  letter = 0;
  /** How hard he is panting, also for the sound. */
  pant = 0;

  private readonly springs = {
    yaw: new Spring(8, 0.85), pitch: new Spring(9, 0.85), roll: new Spring(9, 0.7), ears: new Spring(16, 0.38), twitch: new Spring(38, 0.5),
    dip: new Spring(15, 0.9), letter: new Spring(17, 1), stretch: new Spring(26, 0.6), jaw: new Spring(34, 0.8), nod: new Spring(26, 0.7),
    joy: new Spring(6, 1), pant: new Spring(7, 1), smile: new Spring(9, 1), wag: new Spring(30, 0.8), gazeX: new Spring(14, 0.9), gazeY: new Spring(14, 0.9),
  };
  private time = 0;
  private trick = Infinity;
  private bark = Infinity;
  private wants = false;
  private asked = Infinity;
  private tilt = 0;
  private nextTilt = 1.2;
  private nextBlink = 1.5;
  private blink = Infinity;
  private twitch = Infinity;
  private nextTwitch = 2.4;
  private beat = 0;
  private breath = 0;
  private seed = 11;

  constructor(private readonly still: boolean, private readonly make: (noise: Noise, strength: number) => void) {}

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  press() {
    if (this.still) {
      this.trick = this.trick === Infinity ? 0 : Infinity;
      return;
    }
    this.bark = -TRICK.bark;
    if (this.trick > TRICK.end) this.trick = 0;
  }

  hold(on: boolean) {
    if (on === this.wants) return;
    this.wants = on;
    this.asked = 0;
  }

  private freeze() {
    const happy = this.trick === 0;
    this.letter = this.wants ? 1 : 0;
    this.smile = happy ? 1 : 0;
    Object.assign(this.pose, REST);
    this.pose.roll = happy ? -0.1 : 0.2;
    this.pose.jaw = this.pose.tongue = happy && !this.wants ? 0.9 : 0;
    this.pose.lift = happy ? 1 : 0.2;
    this.pose.paw = happy ? 1 : 0;
    this.pose.wag = 0.4;
  }

  /** `x`, `y`: where the visitor is, seen from his eyes. `light` is 0 while it is dark. */
  update(dt: number, x: number, y: number, light: number) {
    if (this.still) {
      this.freeze();
      return;
    }
    const { pose, springs } = this;
    this.time += dt;
    this.asked += dt;
    const was = this.trick;
    this.trick += dt;
    const { time, trick } = this;
    const quiet = this.bark < 0;
    this.bark += dt;
    if (quiet && this.bark >= 0) this.make('bark', 1);
    if (was < TRICK.middle && trick >= TRICK.middle) this.make('land', 0.6);
    if (was < TRICK.down && trick >= TRICK.down) this.make('land', 1);

    const busy = trick < TRICK.end;
    const glad = trick < TRICK.happy ? 1 : 0;
    const joy = springs.joy.to(glad || this.wants ? 1 : 0, dt);

    // The letter: down with the head, a snap, and up again. He puts it down the same way.
    const dip = springs.dip.to(this.asked < 0.2 ? 1.15 : 0, dt);
    this.letter = clamp(springs.letter.to(this.asked > 0.15 === this.wants ? 1 : 0, dt));

    // He tilts his head when he does not understand, which is often.
    if (time > this.nextTilt && !busy) {
      this.tilt = this.tilt ? 0 : (this.random() < 0.5 ? -1 : 1) * (0.24 + this.random() * 0.12);
      this.nextTilt = time + (this.tilt ? 1.3 + this.random() * 1.5 : 2 + this.random() * 3);
    }
    const nod = springs.nod.to(this.bark > -0.04 && this.bark < 0.11 ? 1.25 : 0, dt);
    // With the letter in his mouth he turns to whoever wants it.
    const yaw = springs.yaw.to(busy ? 0 : x * 0.62 * (1 - 0.75 * this.letter), dt);
    const pitch = springs.pitch.to(busy ? -0.1 : -y * 0.42 - glad * 0.08, dt);

    const first = wave(TRICK.up - 0.02, TRICK.middle + 0.03, trick);
    const second = wave(TRICK.middle - 0.03, TRICK.down + 0.02, trick);
    const crouch = trick < 0.13 || (trick > TRICK.up - 0.16 && trick < TRICK.up - 0.03) || (trick > TRICK.down - 0.05 && trick < TRICK.down + 0.07);
    const air = first + second;
    pose.hop = first * 0.30 + second * 0.38;
    pose.turn = busy ? smooth(TRICK.up - 0.05, TRICK.down, trick) * Math.PI * 2 : 0;
    pose.stretch = springs.stretch.to(crouch ? -0.17 : air * 0.09 + nod * 0.04, dt);
    pose.paw = Math.min(1, air) * 0.9;

    // Panting after the fun, slow breath otherwise.
    this.pant = clamp(springs.pant.to(glad && !busy && !this.wants ? 1 : 0, dt));
    this.breath += dt * (2.1 + 17 * this.pant);
    const breath = Math.sin(this.breath);
    pose.breath = breath * (1 - 0.25 * this.pant);
    pose.jaw = Math.max(0, springs.jaw.to((this.bark > -0.02 && this.bark < 0.12 ? 1.25 : this.pant * (0.74 + 0.12 * breath)) * (1 - this.letter), dt));
    pose.tongue = this.pant;
    pose.lean = dip * 0.30 - nod * 0.05;
    pose.yaw = yaw;
    pose.pitch = pitch + dip * 0.85 - nod * 0.24 - this.letter * 0.1;
    pose.roll = springs.roll.to(busy ? 0 : this.tilt * light, dt);
    pose.ears = springs.ears.to(-pose.pitch * 0.5 - air * 0.8 - nod * 0.4, dt);

    if (time > this.nextTwitch) {
      this.twitch = 0;
      this.nextTwitch = time + 1.6 + this.random() * 4;
    }
    this.twitch += dt;
    pose.twitch = springs.twitch.to(this.twitch < 0.05 ? 2.2 : 0, dt);

    // The tail beats the floor: a few lazy strokes and a rest, or as fast as it will go.
    const drive = Math.max(0.55 * smooth(-0.35, 0.05, Math.sin(time * 0.9)), joy);
    const strokes = Math.floor(this.beat);
    this.beat += dt * (1.9 + joy * 4.2);
    if (Math.floor(this.beat) !== strokes && !busy && drive > 0.25) this.make('tail', 0.35 + 0.65 * joy);
    pose.wag = springs.wag.to(Math.sin(this.beat * Math.PI) * (0.55 + 0.75 * joy) * drive, dt);
    const up = Math.cos(this.beat * Math.PI);
    pose.lift = up * up * drive * (0.5 + 0.5 * joy) + air * 1.4;

    if (time > this.nextBlink) {
      this.blink = 0;
      this.nextBlink = time + (this.random() < 0.25 ? 0.34 : 1.8 + this.random() * 3);
    }
    this.blink += dt;
    this.lid = clamp(Math.max(wave(0, 0.22, this.blink), nod * 0.6));
    this.smile = springs.smile.to(glad || this.wants ? 1 : 0, dt);
    this.gaze.x = springs.gazeX.to(Math.max(-1, Math.min(1, x * 1.1 - yaw * 0.9)), dt);
    this.gaze.y = springs.gazeY.to(Math.max(-1, Math.min(1, y + pitch * 0.9)), dt);
  }
}

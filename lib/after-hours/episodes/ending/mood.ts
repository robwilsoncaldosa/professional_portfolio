import { restingPose, type Pose } from './retriever';

// What goes on in him. The visitor gives him something to look at, a reason to
// bark, and now and then a letter to hold. His movements were made by hand and
// always run from start to end; everything around them pulls on a spring, so
// whatever interrupts what, he never jerks.

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const limit = (x: number, most: number) => Math.min(most, Math.max(-most, x));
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

/** In seconds, as long as the movements themselves. */
const LONG = { Breathe: 4.8, Wag: 1.6, Pant: 4.21, Bark: 0.58, DoubleBark: 1.109, GivePaw: 2.8, Hop: 1.25, HoldLetter: 4.6 } as const;
/** When his paws are back on the floor, in a hop and after giving one. */
const TOUCH = { Hop: 0.64, GivePaw: 2.42 } as const;
/** How far his mouth is open when nothing goes on. */
const SMILE = 0.42;
/** How long he is glad after a trick. */
const GLAD = 5;
/** Two clicks, two tricks: a bark and a hop, two barks and a paw. */
const TRICKS = [{ bark: 'Bark', then: 'Hop', after: 0.46 }, { bark: 'DoubleBark', then: 'GivePaw', after: 0.98 }] as const;

export type Noise = 'bark' | 'double' | 'land' | 'paw' | 'whine' | 'tail';

export class Mood {
  readonly pose: Pose = restingPose();
  lid = 0;
  glad = 0;
  /** 0 the letter lies on the floor, 1 he holds it. */
  letter = 0;
  /** How hard he is panting, also for the sound. */
  pant = 0;
  /** Where the sound of his panting is, in seconds, so that his mouth keeps time with it. */
  heard: number | null = null;

  private readonly springs = {
    yaw: new Spring(7, 0.9), pitch: new Spring(8, 0.9), roll: new Spring(8, 0.75), ears: new Spring(13, 0.35), twitch: new Spring(38, 0.5),
    dip: new Spring(13, 0.95), letter: new Spring(15, 1), hold: new Spring(14, 1), joy: new Spring(5, 1), pant: new Spring(6, 1), wag: new Spring(4, 1),
    gazeX: new Spring(18, 0.95), gazeY: new Spring(18, 0.95), glad: new Spring(8, 1),
  };
  private time = 0;
  private bark = { name: 'Bark' as 'Bark' | 'DoubleBark', at: Infinity };
  private trick = { name: 'Hop' as 'Hop' | 'GivePaw', at: Infinity };
  private turn = 0;
  private happy = 0;
  private wants = false;
  private asked = Infinity;
  private tilt = 0;
  private nextTilt = 1.6;
  private nextBlink = 1.5;
  private blink = Infinity;
  private twitch = Infinity;
  private nextTwitch = 2.4;
  private tail = 0;
  private thumps = 0;
  private lastPitch = 0;
  private seed = 11;
  private shown = false;

  constructor(private readonly still: boolean, private readonly make: (noise: Noise, strength: number) => void) {}

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  press() {
    if (this.still) {
      this.shown = !this.shown;
      return;
    }
    // With his mouth full he can only ask for a hand.
    if (this.wants) {
      if (this.happy < GLAD - 0.6) this.make('whine', 1);
      this.happy = GLAD;
      this.tilt = this.tilt > 0 ? -0.26 : 0.26;
      this.nextTilt = this.time + 1.6;
      return;
    }
    if (this.bark.at < LONG[this.bark.name]) return;
    const busy = this.trick.at < LONG[this.trick.name];
    const next = TRICKS[this.turn % TRICKS.length];
    this.bark = { name: busy ? 'Bark' : next.bark, at: 0 };
    this.make(this.bark.name === 'Bark' ? 'bark' : 'double', 1);
    if (busy) return;
    this.trick = { name: next.then, at: -next.after };
    this.happy = GLAD + next.after + LONG[next.then];
    this.thumps = 3;
    this.turn++;
  }

  hold(on: boolean) {
    if (on === this.wants) return;
    this.wants = on;
    this.asked = 0;
  }

  /** For visitors who asked for less movement: one picture for each thing he can do. */
  private freeze() {
    const { pose, shown } = this;
    const { moves } = pose;
    this.letter = this.wants ? 1 : 0;
    this.glad = shown ? 1 : 0;
    pose.roll = this.wants ? 0 : shown ? -0.06 : 0.16;
    moves.HoldLetter = { at: 0, weight: this.letter };
    moves.Pant = { at: 0, weight: this.wants ? 0 : shown ? 1 : SMILE };
    moves.GivePaw = { at: 1.4, weight: shown ? 1 : 0 };
  }

  /** `x`, `y`: where the visitor is, seen from his eyes. `light` is 0 while it is dark. */
  update(dt: number, x: number, y: number, light: number) {
    if (this.still) {
      this.freeze();
      return;
    }
    const { pose, springs, bark, trick } = this;
    const { moves } = pose;
    this.time += dt;
    this.asked += dt;
    this.happy = Math.max(0, this.happy - dt);
    const { time } = this;

    const was = trick.at;
    bark.at += dt;
    trick.at += dt;
    const touch = TOUCH[trick.name];
    if (was < touch && trick.at >= touch) this.make(trick.name === 'Hop' ? 'land' : 'paw', 1);

    const barking = bark.at < LONG[bark.name];
    const busy = trick.at < LONG[trick.name];
    const joy = springs.joy.to(this.happy > 0 || this.wants ? 1 : 0, dt);
    this.glad = clamp(springs.glad.to(this.happy > 0 || this.wants ? 1 : 0, dt));

    // The letter: down with the head, a snap, and up again. He puts it down the same way.
    const dip = springs.dip.to(this.asked < 0.26 ? 1 : 0, dt);
    this.letter = clamp(springs.letter.to(this.asked > 0.2 === this.wants ? 1 : 0, dt));
    const free = 1 - this.letter;

    moves.Breathe.at = (moves.Breathe.at + dt * (1 + 0.8 * joy)) % LONG.Breathe;
    moves.Breathe.weight = 1;
    moves.Bark = { at: bark.at, weight: barking && bark.name === 'Bark' ? free : 0 };
    moves.DoubleBark = { at: bark.at, weight: barking && bark.name === 'DoubleBark' ? free : 0 };
    moves.Hop = { at: Math.max(0, trick.at), weight: busy && trick.name === 'Hop' ? 1 : 0 };
    moves.GivePaw = { at: Math.max(0, trick.at), weight: busy && trick.name === 'GivePaw' ? 1 : 0 };
    moves.HoldLetter.at = (moves.HoldLetter.at + dt) % LONG.HoldLetter;
    moves.HoldLetter.weight = clamp(springs.hold.to(this.asked > 0.12 === this.wants ? 1 : 0, dt));

    // Panting after the fun. The mouth opens for it only when it is not busy barking.
    const pants = this.happy > 0 && !barking && !this.wants && (trick.at > 0.2 || trick.name === 'GivePaw') && trick.at > 0;
    this.pant = clamp(springs.pant.to(pants ? 1 : 0, dt));
    moves.Pant.at = this.heard ?? (moves.Pant.at + dt) % LONG.Pant;
    // Otherwise his mouth stands open a little: he smiles.
    moves.Pant.weight = Math.max(this.pant, SMILE * (1 - (barking ? wave(0, LONG[bark.name] * 2, bark.at + LONG[bark.name] * 0.5) : 0))) * free;

    // The tail: a few lazy sweeps and a rest, or as fast as it will go.
    const drive = Math.max(0.6 * smooth(-0.3, 0.15, Math.sin(time * 0.8)), joy);
    const before = this.tail;
    this.tail = (this.tail + (dt / LONG.Wag) * (0.75 + joy * 1.75)) % 1;
    moves.Wag = { at: this.tail * LONG.Wag, weight: clamp(springs.wag.to(drive, dt)) };
    if (this.tail < before && this.thumps > 0 && this.pant > 0.5) {
      this.thumps--;
      this.make('tail', 0.6 + 0.2 * this.thumps);
    }

    // He tilts his head when he does not understand, which is often.
    if (time > this.nextTilt && !busy) {
      this.tilt = this.tilt ? 0 : (this.random() < 0.5 ? -1 : 1) * (0.17 + this.random() * 0.11);
      this.nextTilt = time + (this.tilt ? 1.4 + this.random() * 1.6 : 2.4 + this.random() * 3);
    }
    pose.roll = springs.roll.to(busy || barking ? 0 : this.tilt * light, dt);
    // With the letter in his mouth he turns to whoever wants it.
    pose.yaw = springs.yaw.to(limit(x * 0.42, 0.46) * (busy ? 0.35 : 1 - 0.6 * this.letter), dt);
    pose.pitch = springs.pitch.to(limit(-y * 0.3, 0.26) * (busy ? 0.4 : 1), dt) + dip * 0.42;

    // The ears come after the head.
    const nod = dt > 0 ? (pose.pitch - this.lastPitch) / dt : 0;
    this.lastPitch = pose.pitch;
    pose.ears = springs.ears.to(limit(-nod * 0.12, 0.35), dt);
    if (time > this.nextTwitch) {
      this.twitch = 0;
      this.nextTwitch = time + 2 + this.random() * 5;
    }
    this.twitch += dt;
    pose.twitch = springs.twitch.to(this.twitch < 0.05 ? 0.5 : 0, dt);

    if (time > this.nextBlink) {
      this.blink = 0;
      this.nextBlink = time + (this.random() < 0.25 ? 0.36 : 2 + this.random() * 3.4);
    }
    this.blink += dt;
    this.lid = clamp(Math.max(wave(0, 0.2, this.blink), barking ? wave(0, 0.34, bark.at) * 0.42 : 0, this.pant * 0.16));
    pose.gazeX = springs.gazeX.to(limit(x * 1.4 - pose.yaw * 1.6, 1), dt);
    pose.gazeY = springs.gazeY.to(limit(y * 1.2 + pose.pitch, 1), dt);
  }
}

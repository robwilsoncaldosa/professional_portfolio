import { BANDS } from './paper';

// The machine: six reels, five faces on each. Time is counted in beats (120 a
// minute). A band eases away, glides and settles exactly on a beat, and the next
// one is on its way before it has: something is always moving, nothing jumps.

const ROB = 0, CODER = 1, WARRIOR = 2, RIDER = 3, LIFTER = 4;
const FACES = 5;
/** Length of the show in beats: the same sixteen seconds as the music. */
export const LOOP = 32;

interface Move {
  /** The beat on which it settles. */
  lands: number;
  band: number;
  face: number;
}

/** What lands when. Bands count from the top. */
const SHOW: Move[] = ([
  [3, CODER, [2]], [4, LIFTER, [4]], [6, RIDER, [0]], [6, CODER, [3]], [7, WARRIOR, [1]], [8, LIFTER, [5]],
  [10, RIDER, [2]], [11, WARRIOR, [4]], [12, CODER, [0, 1]], [13, RIDER, [5]], [14, LIFTER, [2]], [15, LIFTER, [0, 1]], [16, LIFTER, [3, 4, 5]],
  [19, WARRIOR, [2]], [20, WARRIOR, [1]], [21, WARRIOR, [3, 4]], [22, WARRIOR, [0, 5]],
  [24, CODER, [2]], [25, RIDER, [0, 1]], [26, RIDER, [3, 4]], [27, RIDER, [5]], [28, RIDER, [2]],
  [30, ROB, [0, 4]], [31, ROB, [1, 3, 5]], [32, ROB, [2]],
] as [number, number, number[]][]).flatMap(([lands, face, bands]) => bands.map((band) => ({ lands, band, face })));

/** The picture turns inside out between these beats. An edge runs down it for `SWEEP` beats, and later a second one. */
const NEGATIVE = [[8, 10], [16, 18], [28, 30]];
const SWEEP = 1.7;

/** Where the lamp stands from which beat on: x, y. It glides there, and the shadows with it. */
const LAMP = [[0, -0.85, 0.75], [8, 0.8, 0.8], [13, -0.9, 0.35], [18, 0.95, 0.45], [24, -0.7, 0.9]];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** From rest to rest without a jerk. */
const glide = (t: number) => t * t * t * (10 - 15 * t + 6 * t * t);

/** How far the two edges of the negative have run, top to bottom, 0..1. */
export function negativeAt(beat: number, into: { x: number; y: number }) {
  const at = beat % LOOP;
  into.x = into.y = 0;
  for (let i = 0; i < NEGATIVE.length; i++) {
    const start = NEGATIVE[i][0] - SWEEP;
    if (at < start || at > NEGATIVE[i][1]) continue;
    into.x = glide(clamp((at - start) / SWEEP));
    into.y = glide(clamp((at - NEGATIVE[i][1] + SWEEP) / SWEEP));
  }
}

export function lampAt(beat: number) {
  let found = LAMP[0];
  for (let i = 0; i < LAMP.length; i++) if (beat % LOOP >= LAMP[i][0]) found = LAMP[i];
  return found;
}

interface Reel {
  /** Rolled so far, in sides. A whole number shows that face. */
  turn: number;
  /** Sides per beat. */
  speed: number;
  from: number;
  push: number;
  to: number;
  start: number;
  end: number;
  rolling: boolean;
  /** Swells up to 1 right after it has landed, and dies away. */
  hit: number;
  age: number;
}

export type Tell = (event: 'roll' | 'lock', band: number, pressed: boolean) => void;

/** In beats. One side takes 0.7 seconds, two take 0.85. */
const rollTime = (sides: number) => 1.1 + sides * 0.3;

export class Reels {
  readonly reels: Reel[] = Array.from({ length: BANDS }, () => ({ turn: ROB, speed: 0, from: 0, push: 0, to: 0, start: -1, end: 0, rolling: false, hit: 0, age: 9 }));
  private last = 0;
  /** The show waits until this beat after somebody pressed. */
  private hold = -1;
  private presses = 0;
  private seed = 7;
  private readonly mix = Array<number>(BANDS).fill(ROB);

  constructor(private readonly tell: Tell) {}

  private random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** The face a band shows, or is on its way to. */
  face(band: number) {
    return ((Math.round(this.reels[band].to) % FACES) + FACES) % FACES;
  }

  /** Starts at the last frame, not at this one: a band that is already moving must not stand still for a frame. */
  private roll(band: number, to: number, end: number) {
    const reel = this.reels[band];
    reel.from = reel.turn;
    reel.push = reel.speed;
    reel.to = to;
    reel.start = this.last;
    reel.end = end;
    reel.rolling = true;
  }

  /** Whole number of sides to that face, the short way round. */
  private near(band: number, face: number) {
    const here = Math.round(this.reels[band].to);
    const ahead = (((face - here) % FACES) + FACES) % FACES;
    return here + (ahead > FACES / 2 ? ahead - FACES : ahead);
  }

  /** All of them roll at once and settle one after the other. Every fourth time it is Rob. */
  spin(beat: number, still: boolean) {
    this.presses++;
    const home = this.presses % 4 === 0;
    for (let tries = 0, kinds = 0; tries < 20 && kinds < 4; tries++) {
      for (let band = 0; band < BANDS; band++) this.mix[band] = home ? ROB : (this.face(band) + 1 + Math.floor(this.random() * (FACES - 1))) % FACES;
      kinds = home ? FACES : new Set(this.mix).size;
    }
    const first = Math.ceil((beat + 1.8) * 2) / 2;
    for (let band = 0; band < BANDS; band++) {
      const reel = this.reels[band];
      if (still) {
        reel.turn = reel.to = this.mix[band];
        continue;
      }
      // At least one side, all the same way, like something that was given a push.
      const base = Math.ceil(reel.turn + 1);
      this.roll(band, base + ((((this.mix[band] - base) % FACES) + FACES) % FACES), first + band * 0.5);
    }
    this.hold = first + BANDS * 0.5;
  }

  /** The music has just started, somewhere else in the count: all bands come home to Rob on its first beats. */
  gather(beat: number) {
    this.last = beat;
    const first = Math.ceil(beat + 1.3);
    for (let band = 0; band < BANDS; band++) this.roll(band, this.near(band, ROB), first + (band % 3) * 0.5);
    this.hold = first + 1.5;
  }

  /** `running` is false while the scene leaves: whatever rolls still settles, nothing new starts. */
  update(beat: number, dt: number, running: boolean) {
    if (running && beat > this.hold) {
      for (let i = 0; i < SHOW.length; i++) {
        const { lands, band, face } = SHOW[i];
        const to = this.near(band, face);
        // Neighbours that land together do not leave together.
        const start = lands - rollTime(Math.abs(to - Math.round(this.reels[band].to))) - (band % 3) * 0.12;
        const round = Math.floor((beat - start) / LOOP) * LOOP;
        if (start + round > this.last && start + round > this.hold && to !== this.reels[band].to) this.roll(band, to, lands + round);
      }
    }
    this.last = beat;
    for (let band = 0; band < BANDS; band++) {
      const reel = this.reels[band];
      reel.age += dt;
      const swell = reel.age / 0.06;
      reel.hit = swell * Math.exp(1 - swell);
      if (!reel.rolling) continue;
      const before = Math.floor(reel.turn * 2);
      const length = reel.end - reel.start;
      const t = clamp((beat - reel.start) / length);
      const { push } = reel;
      // Keeps the speed it had, however it was interrupted, and comes to rest at the end.
      reel.turn = reel.from + push * length * t * (1 - t * t * (6 - 8 * t + 3 * t * t)) + (reel.to - reel.from) * glide(t);
      reel.speed = push * (1 - t * t * (18 - 32 * t + 15 * t * t)) + ((reel.to - reel.from) / length) * 30 * t * t * (1 - t) * (1 - t);
      if (Math.floor(reel.turn * 2) !== before) this.tell('roll', band, beat < this.hold);
      if (t < 1) continue;
      reel.turn = reel.to = reel.to % FACES;
      reel.speed = 0;
      reel.rolling = false;
      reel.age = 0;
      this.tell('lock', band, beat < this.hold);
    }
  }
}

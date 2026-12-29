import { clamp, seeded } from './chapter';

// The fight on the reef: four lanes, the shore on the right, the landing party
// wading in from the left. Everything is measured in pixels of the painting.
// Nobody dies: whoever has had enough turns round and leaves.

export type Unit = 'kampilan' | 'spear' | 'chief' | 'pike' | 'sword';
export type Clip = 'idle' | 'run' | 'chop' | 'lunge' | 'strike' | 'block' | 'hurt';

export interface Fighter {
  unit: Unit;
  /** 1 walks right (the landing party), -1 walks left (Mactan). */
  side: 1 | -1;
  lane: number;
  x: number;
  /** Lane as a decimal while changing lanes. */
  row: number;
  clip: Clip;
  /** Seconds into the clip. */
  t: number;
  hp: number;
  full: number;
  rest: number;
  landed: boolean;
  leaving: boolean;
  push: number;
}

export interface Spark { x: number; row: number; age: number; blocked: boolean }

export const LANES = 4;
/** Where the shield line stands. */
export const LINE = 1500;
export const FPS = 13;
const HIT = 3 / FPS;
const LENGTH: Record<Clip, number> = { idle: 3, run: 10, chop: 8, lunge: 8, strike: 8, block: 4, hurt: 5 };
const HP: Record<Unit, number> = { kampilan: 4, spear: 3, chief: 9, pike: 2, sword: 3 };
const MAX_IN_LANE = 4;

export class ReefBattle {
  readonly fighters: Fighter[] = [];
  readonly sparks: Spark[] = [];
  held = 0;
  /** Set for the sound: how many blades met since it was last read. */
  clashes: { x: number; blocked: boolean }[] = [];
  private readonly random = seeded(1521);
  private wave = 0.4;
  private reserve = 1.5;
  private sent = 0;
  private chiefLane = 2;

  constructor() {
    for (let lane = 0; lane < LANES; lane++) {
      if (lane !== 2) this.add(lane % 2 ? 'spear' : 'kampilan', -1, lane, LINE + 30 * lane);
      this.add(lane % 2 ? 'pike' : 'sword', 1, lane, LINE - 330 - 90 * ((lane * 2) % 3));
    }
    this.add('chief', -1, 2, LINE);
  }

  get warriors() {
    return this.fighters.reduce((count, { side, leaving }) => count + (side < 0 && !leaving ? 1 : 0), 0);
  }

  private add(unit: Unit, side: 1 | -1, lane: number, x: number, row = lane) {
    const fighter: Fighter = { unit, side, lane, x, row, clip: 'run', t: this.random(), hp: HP[unit], full: HP[unit], rest: this.random() * 0.6, landed: true, leaving: false, push: 0 };
    this.fighters.push(fighter);
    return fighter;
  }

  /** Lapulapu goes where the pointer is. */
  lead(lane: number) {
    this.chiefLane = lane;
  }

  /** A fresh warrior runs in from the shore. Whoever has fought longest in a full lane goes back to rest. */
  send(lane: number, x: number, row = lane, unit?: Unit) {
    const mine = this.lane(lane, -1).filter((fighter) => fighter.unit !== 'chief');
    if (mine.length >= MAX_IN_LANE) this.leave(mine.reduce((a, b) => (b.hp < a.hp ? b : a)));
    this.sent++;
    // The rest of the lane takes heart and steps forward at once.
    for (const fighter of mine) if (fighter.clip === 'idle' || fighter.clip === 'run') { fighter.rest = 0; fighter.push -= 30; }
    return this.add(unit ?? (this.sent % 2 ? 'kampilan' : 'spear'), -1, lane, x, row);
  }

  private lane(lane: number, side: 1 | -1) {
    return this.fighters.filter((fighter) => fighter.lane === lane && fighter.side === side && !fighter.leaving);
  }

  private leave(fighter: Fighter) {
    fighter.leaving = true;
    fighter.clip = 'run';
    fighter.t = 0;
  }

  private play(fighter: Fighter, clip: Clip) {
    fighter.clip = clip;
    fighter.t = 0;
    fighter.landed = false;
  }

  /** `pressure` is 0..1: how fast new boats come in. */
  step(dt: number, pressure: number, left: number, right: number) {
    const { fighters, random } = this;
    this.wave -= dt;
    if (this.wave < 0) {
      const crowd = fighters.filter(({ side, leaving }) => side > 0 && !leaving).length;
      this.wave = 2.6 - pressure * 1.1 + random() * 0.8;
      if (crowd < 9) {
        // They come where the line is thin.
        const open = Array.from({ length: LANES }, (_, lane) => ({ lane, load: this.lane(lane, 1).length + random() * 1.5 }));
        const { lane } = open.reduce((a, b) => (b.load < a.load ? b : a));
        this.add(random() < 0.5 ? 'pike' : 'sword', 1, lane, left - 90 - random() * 60);
      }
    }

    // The village never leaves a lane empty for long, so the reef holds even if nobody touches the page.
    this.reserve -= dt;
    if (this.reserve < 0) {
      this.reserve = 1.7;
      for (let lane = 0; lane < LANES; lane++) {
        if (this.lane(lane, -1).length === 0 && this.lane(lane, 1).length > 0) { this.send(lane, right + 90, lane); break; }
      }
    }

    for (let lane = 0; lane < LANES; lane++) {
      const ours = this.lane(lane, -1).sort((a, b) => a.x - b.x);
      const theirs = this.lane(lane, 1).sort((a, b) => b.x - a.x);
      const step = 34 * Math.min(3, ours.length - 1);
      ours.forEach((fighter, i) => this.act(fighter, i, theirs[0], ours[0].x + (i ? i * 66 : clamp(LINE - step - ours[0].x, -400, 90)), dt));
      theirs.forEach((fighter, i) => this.act(fighter, i, ours[0], ours[0] ? Math.min(LINE + 40, ours[0].x - 96) - i * 74 : LINE + 40 - i * 74, dt));
    }

    for (let i = fighters.length - 1; i >= 0; i--) {
      const fighter = fighters[i];
      if (fighter.leaving) {
        fighter.t += dt;
        fighter.x -= fighter.side * (fighter.side > 0 ? 120 : 135) * dt;
        if (fighter.x < left - 160 || fighter.x > right + 160) fighters.splice(i, 1);
      }
      const want = fighter.unit === 'chief' ? this.chiefLane : fighter.lane;
      if (fighter.unit === 'chief' && fighter.lane !== want && fighter.clip !== 'hurt') fighter.lane = want;
      fighter.row += clamp(fighter.lane - fighter.row, -dt * 3.4, dt * 3.4);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) if ((this.sparks[i].age += dt) > 0.34) this.sparks.splice(i, 1);
  }

  private act(fighter: Fighter, rank: number, foe: Fighter | undefined, spot: number, dt: number) {
    fighter.t += dt;
    fighter.rest -= dt;
    // Being knocked back is a slide, not a jump.
    const slide = fighter.push * Math.min(1, dt * 9);
    fighter.push -= slide;
    fighter.x += slide;
    if (fighter.unit === 'chief' && fighter.hp < fighter.full) fighter.hp = Math.min(fighter.full, fighter.hp + dt * 0.5);

    const busy = fighter.clip !== 'idle' && fighter.clip !== 'run';
    if (busy) {
      const swing = fighter.clip === 'chop' || fighter.clip === 'lunge' || fighter.clip === 'strike';
      if (swing && !fighter.landed && fighter.t > HIT) {
        fighter.landed = true;
        if (foe && !foe.leaving && Math.abs(foe.x - fighter.x) < this.reach(fighter) + 26 && Math.abs(foe.row - fighter.row) < 0.5) this.hit(fighter, foe);
      }
      if (fighter.t < LENGTH[fighter.clip] / FPS) return;
      this.play(fighter, 'idle');
    }

    const gap = foe ? Math.abs(foe.x - fighter.x) : Infinity;
    const settled = Math.abs(fighter.row - fighter.lane) < 0.3;
    if (foe && settled && gap < this.reach(fighter) && rank < 2) {
      if (fighter.rest <= 0) {
        fighter.rest = (fighter.side < 0 ? 0.55 : 0.95) + this.random() * 0.6 - (fighter.unit === 'chief' ? 0.2 : 0);
        const long = fighter.unit === 'spear' || fighter.unit === 'pike';
        this.play(fighter, long ? 'strike' : fighter.unit !== 'sword' && this.random() < 0.45 ? 'lunge' : 'chop');
      } else if (fighter.clip === 'run') this.play(fighter, 'idle');
      return;
    }
    const away = spot - fighter.x;
    // Whoever fights keeps their ground. Those behind them make room.
    const slack = rank === 0 ? 90 : 24;
    if (Math.abs(away) < 10 || (away * fighter.side < 0 && Math.abs(away) < slack)) {
      if (fighter.clip === 'run') this.play(fighter, 'idle');
      return;
    }
    if (fighter.clip !== 'run') this.play(fighter, 'run');
    const speed = fighter.side < 0 ? 235 : 92;
    fighter.x += Math.sign(away) * Math.min(Math.abs(away), speed * (away * fighter.side < 0 ? 0.5 : 1) * dt);
  }

  private reach({ unit }: Fighter) {
    return unit === 'spear' ? 178 : unit === 'pike' ? 150 : 128;
  }

  private hit(from: Fighter, to: Fighter) {
    const shield = to.unit !== 'spear' && to.unit !== 'pike';
    const blocked = shield && to.clip !== 'hurt' && this.random() < 0.42;
    const x = to.x + (from.x - to.x) * (blocked ? 0.34 : 0.16);
    this.sparks.push({ x, row: to.row, age: 0, blocked });
    this.clashes.push({ x, blocked });
    to.push += from.side * (blocked ? 8 : 20);
    this.play(to, blocked ? 'block' : 'hurt');
    if (blocked) return;
    to.hp -= from.unit === 'chief' ? 1.6 : 1;
    if (to.hp > 0) return;
    if (to.unit === 'chief') { to.hp = 1; return; }
    this.leave(to);
    if (to.side > 0) this.held++;
  }
}

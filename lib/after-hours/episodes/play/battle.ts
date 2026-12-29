import type { Fx } from './fx';
import { groundAt, LANES } from './terrain';

export type Kind = 'blade' | 'spear' | 'champion' | 'sword' | 'pike';
type State = 'march' | 'guard' | 'strike' | 'combo' | 'block' | 'stagger' | 'launch' | 'cheer' | 'flee';
type Phase = 'battle' | 'rout' | 'cheer' | 'landing';
export type Cue = 'hit' | 'block' | 'fall' | 'send' | 'champion' | 'slam' | 'victory' | 'wave';

export interface Unit {
  index: number;
  active: boolean;
  side: 0 | 1;
  kind: Kind;
  state: State;
  lane: number;
  x: number; y: number; z: number;
  /** Where in the lane's width this unit likes to stand. */
  file: number;
  vy: number;
  push: number;
  face: number;
  tumble: number;
  hp: number;
  /** Seconds in the current state, alive, and as an animation clock. */
  t: number; age: number; clock: number;
  phase: number;
  stride: number;
  cool: number;
  /** Personal hit-stop and white flash, seconds. */
  hold: number;
  flash: number;
  /** Extra march distance still to be run at a sprint. */
  charge: number;
  seed: number;
  banner: boolean;
  sent: boolean;
  /** Running back from a lane that is already won to one that is not. */
  recalled: boolean;
  struck: number;
  combos: number;
}

interface Lane { morale: number; front: number; nextDefender: number; nextEnemy: number }

const HOME = 0;
/** The lines never meet in one straight row across the beach. */
const STAGGER = [8, -10, 9, -5];
const RALLY_X = -74;
const BOAT_X = 64;
const WIN_TIDE = 0.68;
const STRIKE = 0.6, STRIKE_HIT = 0.31;
const COMBO = 1.25;
const COMBO_HITS = [0.19, 0.6, 0.88];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class Battle {
  readonly units: Unit[] = [];
  readonly lanes: Lane[] = LANES.map(() => ({ morale: 0, front: HOME, nextDefender: 0, nextEnemy: 0 }));
  sent = 0;
  held = 0;
  wave = 1;
  phase: Phase = 'battle';
  /** 0 beached, 1 out at sea. */
  boats = 0;
  /** 0..1, how fierce the last few seconds were. Drives the music. */
  heat = 0;
  /** 0..1, how close the line is to the boats. */
  tide = 0;
  onCue: ((cue: Cue, x: number, power: number) => void) | null = null;
  private clock = 0;
  private freeze = 0;
  private seed: number;
  private readonly defenders: number;
  private readonly enemies: number;
  private readonly perLane: number;

  constructor(private readonly fx: Fx, private readonly onFall: (unit: Unit, push: number, lift: number) => void, capacity: number, seed = 1521) {
    this.seed = seed;
    this.defenders = Math.round(capacity * 0.56);
    this.enemies = capacity - this.defenders;
    this.perLane = capacity > 40 ? 4 : 2;
    for (let i = 0; i < capacity; i++) {
      this.units.push({
        index: i, active: false, side: 0, kind: 'blade', state: 'march', lane: 0, x: 0, y: 0, z: 0, file: 0, vy: 0, push: 0, face: 0, tumble: 0,
        hp: 1, t: 0, age: 0, clock: 0, phase: 0, stride: 0, cool: 0, hold: 0, flash: 0, charge: 0, seed: 0, banner: false, sent: false, recalled: false, struck: 0, combos: 0,
      });
    }
    for (let lane = 0; lane < LANES.length; lane++) for (let k = 0; k < this.perLane; k++) {
      this.add(0, k === 1 ? 'spear' : 'blade', lane, HOME + STAGGER[lane] - 12 - k * 13 - this.random() * 6);
      this.add(1, k === 1 ? 'pike' : 'sword', lane, HOME + STAGGER[lane] + 12 + k * 13 + this.random() * 6);
    }
  }

  private random() {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private count(side: 0 | 1, lane = -1) {
    let n = 0;
    for (const u of this.units) if (u.active && u.side === side && (lane < 0 || u.lane === lane) && u.state !== 'launch') n++;
    return n;
  }

  private add(side: 0 | 1, kind: Kind, lane: number, x: number) {
    if (this.count(side) >= (side === 0 ? this.defenders : this.enemies)) return null;
    const u = this.units.find((unit) => !unit.active);
    if (!u) return null;
    const file = kind === 'champion' ? 0 : (this.random() - 0.5) * 11;
    const seed = this.random();
    Object.assign(u, {
      active: true, side, kind, state: 'march', lane, x, file, z: LANES[lane] + file, y: Math.max(groundAt(x, LANES[lane]), -4),
      vy: 0, push: 0, face: side === 0 ? 0 : Math.PI, tumble: 0, hp: kind === 'champion' ? 14 : side === 0 ? 4 : 3 + Math.min(2, this.wave * 0.3),
      t: 0, age: 0, clock: seed * 10, phase: seed * 6, stride: 1, cool: this.random() * 0.6, hold: 0, flash: 0, charge: 0, seed, banner: false, sent: false, recalled: false, struck: 0, combos: 0,
    } satisfies Partial<Unit>);
    return u;
  }

  /** The player's squad. Every fifth is led by the champion. Returns true for a champion. */
  send(lane: number) {
    this.sent++;
    const champion = this.sent % 5 === 0;
    const home = this.lanes[lane];
    home.morale = Math.min(1, home.morale + (champion ? 0.6 : 0.36));
    for (const next of [lane - 1, lane + 1]) if (this.lanes[next]) this.lanes[next].morale = Math.min(1, this.lanes[next].morale + 0.1);
    const kinds: Kind[] = champion ? ['champion', 'blade', 'blade'] : ['blade', 'spear', 'blade'];
    kinds.forEach((kind, k) => {
      if (this.count(0) >= this.defenders) this.relieve();
      const u = this.add(0, kind, lane, RALLY_X - k * 7);
      if (!u) return;
      u.file = [0, -5, 5][k];
      u.z = LANES[lane] + u.file;
      u.sent = true;
      if (k === (champion ? 1 : 0)) this.raise(u);
      u.charge = 200;
      u.hp += 2;
    });
    const y = groundAt(RALLY_X, LANES[lane]);
    this.fx.puff(RALLY_X - 5, LANES[lane], champion ? 26 : 16, 20, 8);
    this.fx.light(RALLY_X, y + 9, LANES[lane], champion ? 2.4 : 1.5);
    if (champion) this.fx.kick(2, 1);
    this.onCue?.(champion ? 'champion' : 'send', RALLY_X, 1);
    return champion;
  }

  /** Makes room on a full beach: the rearmost defender steps out of frame. */
  private relieve() {
    let rear: Unit | null = null;
    for (const u of this.units) if (u.active && u.side === 0 && u.kind !== 'champion' && (!rear || u.x < rear.x)) rear = u;
    if (!rear) return;
    if (rear.x > -96) this.fx.puff(rear.x, rear.z, 10, 14);
    rear.active = false;
  }

  /** The newest squad carries the colours; the beach never holds more than five. */
  private raise(bearer: Unit) {
    const bearers = this.units.filter((u) => u.active && u.banner).sort((a, b) => b.age - a.age);
    if (bearers.length >= 5) bearers[0].banner = false;
    bearer.banner = true;
  }

  private stop(seconds: number) { this.freeze = Math.max(this.freeze, seconds); }

  private enter(u: Unit, state: State) { u.state = state; u.t = 0; u.struck = 0; }

  private hurt(from: Unit, to: Unit, damage: number, push: number, launch: boolean) {
    const ahead = from.side === 0 ? 1 : -1;
    // A launch always sends them back toward the sea, even from behind the champion.
    const way = launch ? ahead : Math.sign(to.x - from.x) || ahead;
    const y = to.y + 9;
    const canBlock = !launch && to.kind !== 'pike' && (to.state === 'march' || to.state === 'guard' || to.state === 'block');
    const bold = to.side === 0 ? 0.3 + this.lanes[to.lane].morale * 0.2 : 0.34 - this.lanes[to.lane].morale * 0.2;
    if (canBlock && this.random() < bold) {
      this.enter(to, 'block');
      to.push = way * push * 0.4;
      to.hold = from.hold = 0.05;
      this.fx.sparks(to.x - way * 4, y, to.z + 2, -way, 5);
      this.onCue?.('block', to.x, 0.6);
      return;
    }
    this.heat = Math.min(1, this.heat + 0.05);
    to.hp -= damage;
    to.flash = 0.075;
    to.hold = 0.07;
    from.hold = 0.05;
    to.push = way * push;
    this.fx.sparks(to.x, y, to.z + 2, way, 3);
    if (to.hp > 0 && !launch) {
      this.enter(to, 'stagger');
      this.onCue?.('hit', to.x, 0.6);
      return;
    }
    if (launch) {
      this.enter(to, 'launch');
      to.vy = 48 + this.random() * 26;
      to.push = way * (52 + this.random() * 40);
      return;
    }
    this.fall(to, way * 26, 30);
    if (from.side === 0) this.fx.kick(way * 1.2, 0);
  }

  private fall(u: Unit, push: number, lift: number) {
    u.active = false;
    if (u.side === 1) this.held++;
    this.heat = Math.min(1, this.heat + 0.1);
    this.onFall(u, push, lift);
    this.onCue?.('fall', u.x, u.side === 1 ? 1 : 0.6);
  }

  /** Nearest opponent ahead in the same lane, or null. */
  private foe(u: Unit) {
    const way = u.side === 0 ? 1 : -1;
    let best: Unit | null = null, gap = Infinity;
    for (const o of this.units) {
      if (!o.active || o.side === u.side || o.lane !== u.lane || o.state === 'launch' || o.state === 'flee') continue;
      const d = (o.x - u.x) * way;
      if (d > -5 && Math.abs(d) < gap) { gap = Math.abs(d); best = o; }
    }
    return best;
  }

  /** Is a comrade in the same file close in front? */
  private crowded(u: Unit) {
    const way = u.side === 0 ? 1 : -1;
    for (const o of this.units) {
      if (o === u || !o.active || o.side !== u.side || o.lane !== u.lane || o.state === 'launch') continue;
      const d = (o.x - u.x) * way;
      if (d > 0 && d < 11 && Math.abs(o.z - u.z) < 4.5) return true;
      if (d === 0 && o.index < u.index) return true;
    }
    return false;
  }

  /** Fixed step. Returns how fast time ran, 0..1, so effects can share the hit-stop. */
  step(dt: number) {
    this.clock += dt;
    this.heat *= Math.exp(-dt * 0.28);
    let slow = 1;
    if (this.freeze > 0) { this.freeze -= dt; slow = 0.06; }
    this.conduct(dt * slow);
    for (const u of this.units) if (u.active) this.think(u, dt * slow, dt);
    return slow;
  }

  /** Reinforcements, morale, the tide and the phases of a wave. */
  private conduct(dt: number) {
    let advance = 0;
    this.lanes.forEach((lane, i) => {
      lane.morale = Math.max(0, lane.morale - dt * 0.03);
      let ours = -80, theirs = BOAT_X, any = false;
      for (const u of this.units) {
        if (!u.active || u.lane !== i || u.state === 'launch') continue;
        if (u.side === 0) ours = Math.max(ours, u.x);
        else if (u.state !== 'flee') { theirs = Math.min(theirs, u.x); any = true; }
      }
      const front = any ? (ours + theirs) / 2 : Math.max(HOME, ours);
      lane.front += (front - lane.front) * Math.min(1, dt * 2);
      advance += clamp((lane.front - HOME) / (BOAT_X - 14 - HOME), 0, 1);
      if (this.phase !== 'battle') return;

      // A lane that is losing ground is reinforced sooner, on either side. That
      // keeps the untouched battle swaying around the middle of the beach.
      const lean = clamp((lane.front - HOME - STAGGER[i] - 7 * Math.sin(this.clock * 0.13 + i * 2.4) - lane.morale * 40) / 24, -1, 1);
      lane.nextDefender -= dt * (1 - lean * 0.8);
      lane.nextEnemy -= dt * (1 + lean * 0.8);
      if (lane.nextDefender <= 0 && this.reserves(i) < this.perLane) {
        if (this.count(0) >= this.defenders) { if (this.count(0, i) === 0) this.shift(i); }
        else this.add(0, this.random() < 0.4 ? 'spear' : 'blade', i, -112 + this.random() * 8);
        lane.nextDefender = 1.5 + this.random() * 1.6;
      }
      if (lane.nextEnemy <= 0 && this.count(1, i) < this.perLane + Math.min(2, Math.floor(this.wave / 2))) {
        const u = this.add(1, this.random() < 0.4 ? 'pike' : 'sword', i, BOAT_X + this.random() * 6);
        if (u) this.fx.puff(u.x, u.z, 7, 12);
        lane.nextEnemy = 1.3 + this.random() * 1.5;
      }
    });
    this.tide = advance / this.lanes.length;

    this.timer += dt;
    if (this.phase === 'battle') {
      const eager = this.lanes.reduce((sum, lane) => sum + lane.morale, 0);
      if (this.tide > WIN_TIDE && eager > 0.7 && this.timer > 8 + Math.min(8, this.wave * 1.5)) {
        this.go('rout');
        for (const u of this.units) {
          u.charge = 0;
          if (u.active && u.side === 1 && u.state !== 'launch') { this.enter(u, 'flee'); u.cool = this.random() * 0.4; }
        }
        this.fx.kick(-3, 1);
        this.onCue?.('victory', 40, 1);
      }
    } else if (this.phase === 'rout') {
      this.boats = clamp((this.timer - 1.4) / 2.6, 0, 1);
      if (this.timer > 1.1) for (const u of this.units) if (u.active && u.side === 0 && u.state !== 'cheer' && u.x > 6) { this.enter(u, 'cheer'); u.banner ||= u.seed > 0.68; }
      if (this.timer > 4.6) this.go('landing');
    } else if (this.phase === 'landing') {
      this.boats = 1 - clamp((this.timer - 0.4) / 2.6, 0, 1);
      for (const u of this.units) if (u.active && u.side === 0 && u.state === 'cheer' && this.timer > u.seed) this.enter(u, 'march');
      if (this.timer > 3) {
        this.wave++;
        for (const u of this.units) u.sent = false;
        this.go('battle');
        for (const lane of this.lanes) { lane.morale *= 0.25; lane.front = HOME; lane.nextEnemy = this.random() * 0.4; }
        this.onCue?.('wave', 60, 1);
      }
    }
  }
  private timer = 0;
  private go(phase: Phase) { this.phase = phase; this.timer = 0; }

  /** With every man on the beach, an empty lane borrows one from the most crowded. */
  private shift(lane: number) {
    const crowd = this.lanes.map((_, i) => this.count(0, i));
    const from = crowd.indexOf(Math.max(...crowd));
    let rear: Unit | null = null;
    for (const u of this.units) if (u.active && u.side === 0 && u.lane === from && !u.recalled && u.kind !== 'champion' && (!rear || u.x < rear.x)) rear = u;
    if (!rear || crowd[from] < 3) return;
    if (rear.x > this.lanes[lane].front - 12) rear.recalled = true;
    else rear.lane = lane;
    rear.charge = 0;
  }

  private neediest() {
    return this.lanes.reduce((worst, lane, i) => (lane.front < this.lanes[worst].front ? i : worst), 0);
  }

  private reserves(lane: number) {
    let n = 0;
    for (const u of this.units) if (u.active && u.side === 0 && u.lane === lane && !u.sent) n++;
    return n;
  }

  private think(u: Unit, dt: number, real: number) {
    u.flash -= real;
    if (u.hold > 0) { u.hold -= real; return; }
    const way = u.side === 0 ? 1 : -1;
    u.t += dt; u.age += dt; u.clock += dt; u.cool -= dt;
    u.x += u.push * dt;
    const ground = groundAt(u.x, u.z);

    if (u.state === 'launch') {
      u.vy -= 120 * dt;
      u.y += u.vy * dt;
      u.tumble += way * 9 * dt;
      if (u.vy < 0 && u.y < Math.max(ground, -2) + 3) this.fall(u, u.push * 0.8, 30);
      return;
    }
    u.push *= Math.exp(-dt * 9);
    u.y += (Math.max(ground, -5.5) - u.y) * Math.min(1, dt * 14);
    // Between waves the line runs back to hold the middle of the beach.
    if (u.recalled && (u.x < -46 || this.phase !== 'battle')) {
      u.recalled = false;
      if (this.phase === 'battle') u.lane = this.lanes.findIndex((_, i) => this.count(0, i) === 0);
      if (u.lane < 0) u.lane = this.neediest();
    }
    const regroup = u.recalled || (this.phase === 'landing' && u.side === 0 && u.charge <= 0 && u.x > HOME + STAGGER[u.lane] - 6 - u.seed * 34);
    const facing = u.state === 'flee' || (u.side === 0 && !(regroup && u.state === 'march')) ? 0 : Math.PI;
    u.face += (facing - u.face) * Math.min(1, dt * 9);
    let speed = 0;

    if (u.state === 'flee') {
      speed = u.t > u.cool + 0.1 ? 40 : 0;
      if (u.x > BOAT_X + 10) { u.active = false; this.fx.puff(u.x, u.z, 5, 10); return; }
    } else if (u.state === 'strike') {
      if (u.struck === 0 && u.t > STRIKE_HIT - 0.08) {
        u.struck = 1;
        if (u.kind === 'blade' || u.kind === 'sword') this.fx.arc(u.x + way * 2, u.y + 8, u.z + 1.5, u.kind === 'blade' ? 17 : 14, way, 0.35, 2.1, 0.2);
      }
      if (u.struck === 1 && u.t > STRIKE_HIT) {
        u.struck = 2;
        const target = this.foe(u);
        const reach = u.kind === 'spear' || u.kind === 'pike' ? 24 : 16;
        if (target && Math.abs(target.x - u.x) < reach) {
          const lane = this.lanes[u.lane];
          const lean = clamp((lane.front - HOME - STAGGER[u.lane]) / 36, -1, 1);
          const might = u.side === 0 ? 1 + lane.morale * 0.9 - lean * 0.35 * (1 - lane.morale) : 1 + lean * 0.4 * (1 - lane.morale) - lane.morale * 0.35;
          this.hurt(u, target, might * (u.sent ? 1.35 : 1), 34, false);
        }
      }
      if (u.t > STRIKE) { this.enter(u, 'guard'); u.cool = 0.25 + this.random() * 0.8; }
    } else if (u.state === 'combo') {
      this.combo(u);
      speed = u.t < 0.9 ? 16 : 0;
    } else if (u.state === 'block') {
      if (u.t > 0.32) { this.enter(u, 'guard'); u.cool = Math.min(u.cool, 0.12); }
    } else if (u.state === 'stagger') {
      if (u.t > 0.34) this.enter(u, 'guard');
    } else if (u.state === 'cheer') {
      if (u.kind === 'champion' && u.t > 2.2) this.leave(u);
    } else {
      const target = this.foe(u);
      const gap = target ? Math.abs(target.x - u.x) : Infinity;
      const reach = u.kind === 'champion' ? 19 : u.kind === 'spear' || u.kind === 'pike' ? 16 : 10.5;
      if (gap < reach) {
        u.charge = 0;
        if (u.cool <= 0) {
          this.enter(u, u.kind === 'champion' ? 'combo' : 'strike');
          if (target && u.kind !== 'champion') u.file += (target.z - LANES[u.lane] - u.file) * 0.35;
        } else if (u.state !== 'guard') this.enter(u, 'guard');
      } else if (!regroup && (this.crowded(u) || (u.side === 1 && u.x < RALLY_X + 6)) && u.kind !== 'champion') {
        if (u.state !== 'guard') this.enter(u, 'guard');
      } else if (!regroup && u.side === 0 && u.x > BOAT_X - 16) {
        if (u.kind === 'champion' && this.phase === 'battle' && u.t > 1.4) this.leave(u);
        else if (u.state !== 'guard') this.enter(u, 'guard');
        else if (u.t > 2 + u.seed * 4 && this.lanes[this.neediest()].front < HOME - 8) u.recalled = true;
      } else {
        if (u.state !== 'march') this.enter(u, 'march');
        const wade = ground < 0 ? 0.55 : 1;
        speed = (u.kind === 'champion' ? 36 : u.charge > 0 ? 44 : 15 + u.seed * 5) * wade;
        if (regroup) speed = -40;
      }
    }
    const goal = LANES[u.lane] + clamp(u.file, -6, 6);
    u.z += (goal - u.z) * Math.min(1, dt * 3);
    u.x += (u.state === 'flee' ? 1 : way) * speed * dt;
    u.charge = Math.max(0, u.charge - Math.abs(speed) * dt);
    u.stride += (Math.min(1, Math.abs(speed) / 14) - u.stride) * Math.min(1, dt * 12);
    const before = u.phase;
    u.phase += Math.abs(speed) * dt * (u.kind === 'champion' ? 0.24 : 0.34);
    if (Math.abs(speed) > 30 && Math.floor(before / Math.PI) !== Math.floor(u.phase / Math.PI)) this.fx.puff(u.x - way * 2, u.z, u.kind === 'champion' ? 3 : 2, 7, -way * 5);
    else if (ground < 0 && speed > 0 && Math.floor(before / Math.PI) !== Math.floor(u.phase / Math.PI)) this.fx.puff(u.x, u.z, 2, 8);
  }

  private combo(u: Unit) {
    if (u.struck < 3 && u.t > COMBO_HITS[u.struck] - 0.06 && u.combos % 2 === 0) {
      u.combos++;
      const n = u.struck;
      this.fx.arc(u.x + 2, u.y + (n === 1 ? 11 : 9), u.z + 1, n === 2 ? 34 : 28, 1, n === 1 ? 1.35 : n === 2 ? 0.25 : 0.7, n === 1 ? 1.9 : 2.2, 0.3);
    }
    if (u.struck < 3 && u.t > COMBO_HITS[u.struck]) {
      const n = u.struck++;
      u.combos++;
      let hits = 0;
      for (const o of this.units) {
        if (!o.active || o.side === 0 || o.state === 'launch') continue;
        const dx = o.x - u.x, dz = Math.abs(o.z - u.z);
        if (dx > -12 && dx < (n === 2 ? 34 : 26) && dz < (n === 0 ? 13 : 36)) { this.hurt(u, o, 4, 60, true); hits++; }
      }
      if (n === 2) {
        this.fx.puff(u.x + 14, u.z, 22, 34);
        this.fx.light(u.x + 14, u.y + 8, u.z, 2);
        this.fx.kick(1, -4);
        this.onCue?.('slam', u.x, 1);
      } else if (hits) { this.fx.kick(3, 0); this.onCue?.('hit', u.x, 1); }
      if (hits) this.stop(n === 2 ? 0.11 : 0.075);
    }
    if (u.t > COMBO) {
      this.enter(u, 'guard');
      u.cool = 0.3;
      u.hp -= 2.5;
      if (u.hp <= 0) this.leave(u);
    }
  }

  private leave(u: Unit) {
    this.fx.rise(u.x, u.y, u.z);
    this.fx.light(u.x, u.y + 10, u.z, 2);
    u.active = false;
  }
}

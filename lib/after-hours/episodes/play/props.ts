import { RAMP } from './palette';
import { groundAt, hash, noise } from './terrain';
import { MeshData, Voxels, type Triple } from './voxel';

const { wood, thatch, leaf, rock, red, cream, glow, hair, steel, gold, navy, skin, haze } = RAMP;

function palm(seed: number, tall: number, bend: number) {
  const v = new Voxels();
  const lean = (y: number) => Math.round(bend * (y / tall) ** 1.8);
  for (let y = 0; y < tall; y++) {
    const wide = y < 3 ? 3 : 2;
    v.box(lean(y), y, 0, wide, 1, wide, y % 4 === 0 ? hair : wood);
  }
  const cx = lean(tall) + 0.5, cz = 0.5;
  const fronds = 10;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + hash(seed, f) * 0.5;
    const length = 13 + hash(seed, f, 3) * 5;
    const lift = 0.35 + hash(seed, f, 7) * 0.5;
    for (let s = 0; s < length; s += 0.7) {
      const t = s / length;
      const y = tall + s * lift - s * s * 0.062;
      const x = cx + Math.cos(a) * s, z = cz + Math.sin(a) * s;
      v.set(x, y, z, t < 0.3 ? thatch : leaf);
      const blade = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 3.4 + 0.4;
      for (let k = 1; k <= blade; k++) for (const side of [-1, 1]) {
        v.set(x - Math.sin(a) * k * side, y - k * 0.75, z + Math.cos(a) * k * side, leaf);
      }
    }
  }
  v.box(Math.round(cx) - 1, tall - 2, -1, 3, 2, 3, wood);
  return { v, sway: (_x: number, y: number) => 100 * (Math.max(0, y) / tall) ** 2.2 };
}

function boulder(seed: number, rx: number, ry: number, rz: number) {
  const v = new Voxels();
  for (let x = -rx; x <= rx; x++) for (let y = 0; y <= ry; y++) for (let z = -rz; z <= rz; z++) {
    const d = (x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2;
    if (d < 0.72 + noise(x * 0.3 + seed, y * 0.35 + z * 0.3) * 0.5) v.set(x, y, z, rock);
  }
  return v;
}

function tuft(seed: number) {
  const v = new Voxels();
  for (let i = 0; i < 9; i++) {
    const x = Math.round((hash(seed, i) - 0.5) * 7), z = Math.round((hash(seed, i, 2) - 0.5) * 5);
    const h = 2 + Math.floor(hash(seed, i, 5) * 5);
    for (let y = 0; y < h; y++) v.set(x + (y > 2 ? Math.sign(x) : 0), y, z, leaf);
  }
  return v;
}

/** A nipa house on stilts with one lamp burning. */
function stiltHouse() {
  const v = new Voxels();
  const W = 24, D = 16, F = 11;
  for (const x of [1, 8, 15, 22]) for (const z of [1, D - 3]) v.box(x, -4, z, 1, F + 4, 1, wood);
  v.box(0, F, 0, W, 1, D + 4, wood);
  for (let x = 1; x < W - 1; x++) for (let y = 0; y < 8; y++) for (let z = 1; z < D - 1; z++) {
    const wall = x === 1 || x === W - 2 || z === 1 || z === D - 2;
    if (wall) v.set(x, F + 1 + y, z, (x + z) % 3 === 0 ? wood : thatch);
  }
  // Window and door facing the beach.
  for (let x = 5; x < 10; x++) for (let y = 3; y < 7; y++) v.set(x, F + 1 + y, D - 2, x === 7 ? wood : glow);
  for (let x = 14; x < 18; x++) for (let y = 0; y < 7; y++) v.set(x, F + 1 + y, D - 2, glow);
  for (let y = 3; y < 7; y++) for (let z = 6; z < 9; z++) v.set(1, F + 1 + y, z, glow);
  // Porch rail and ladder.
  for (let x = 0; x < W; x += 1) if (x < 13 || x > 18) v.set(x, F + 4, D + 3, wood);
  for (let x = 0; x < W; x += 4) if (x < 13 || x > 18) v.box(x, F + 1, D + 3, 1, 3, 1, wood);
  for (let y = 0; y < F; y++) { v.set(14, y, D + 9 - Math.round(y * 0.5), wood); v.set(17, y, D + 9 - Math.round(y * 0.5), wood); if (y % 2) v.box(14, y, D + 9 - Math.round(y * 0.5), 4, 1, 1, wood); }
  // Steep thatched hip roof with a deep eave.
  for (let k = 0; k < 11; k++) {
    const inset = Math.round(k * 0.95);
    for (let x = -3 + inset; x < W + 3 - inset; x++) for (let z = -3 + inset; z < D + 3 - inset; z++) {
      const edge = x < -1 + inset || x > W - inset || z < -1 + inset || z > D - inset;
      if (edge || k > 8) v.set(x, F + 8 + k, z, thatch);
      if (k === 0 && edge && hash(x, z) > 0.45) v.set(x, F + 7, z, thatch);
    }
  }
  return v;
}

/** Outrigger canoe, hull along x. */
function bangka(stripe: number) {
  const v = new Voxels();
  const half = 17;
  for (let x = -half; x <= half; x++) {
    const t = Math.abs(x) / half;
    const lift = Math.round(t ** 4 * 5);
    const wide = t > 0.86 ? 0 : 1;
    v.box(x, lift, -wide, 1, 1, wide * 2 + 1, wood);
    for (const side of [-1, 1]) {
      v.set(x, lift + 1, side * (wide + 1) * (t > 0.95 ? 0 : 1), cream);
      v.set(x, lift + 2, side * (wide + 1) * (t > 0.95 ? 0 : 1), stripe);
    }
  }
  for (const side of [-1, 1]) for (let x = -13; x <= 13; x++) v.set(x, Math.abs(x) > 11 ? 1 : 0, side * 9, thatch);
  for (const x of [-8, 7]) for (let z = -9; z <= 9; z++) v.set(x, Math.round(4 - (Math.abs(z) / 9) ** 2 * 3), z, thatch);
  v.box(-3, 3, -1, 1, 1, 3, wood).box(3, 3, -1, 1, 1, 3, wood);
  return v;
}

/** The landing boats, bow toward -x. */
export function longboat() {
  const v = new Voxels();
  for (let x = -20; x <= 20; x++) {
    const bow = Math.max(0, (-x - 8) / 12), stern = Math.max(0, (x - 14) / 6);
    const half = Math.round(5 * Math.sqrt(Math.max(0, 1 - bow ** 2.2)) * (1 - stern * 0.25));
    const rise = Math.round(bow ** 2 * 5 + stern * 2);
    for (let z = -half; z <= half; z++) {
      v.box(x, -3, z, 1, 3, 1, wood);
      if (Math.abs(z) === half || bow >= 0.99) v.box(x, 0, z, 1, 4 + rise, 1, wood).set(x, 4 + rise, z, thatch);
    }
    if (x % 7 === 0 && x > -14 && x < 16) v.box(x, 2, -half, 1, 1, half * 2 + 1, thatch);
  }
  for (let x = -9; x <= 12; x += 7) for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
    v.set(x + Math.round(k * 0.4), 4 - Math.round(k * 0.75), side * (5 + k), k > 6 ? cream : wood);
  }
  v.box(18, 4, 0, 1, 13, 1, wood).box(17, 16, -1, 3, 3, 3, glow).box(17, 19, -1, 3, 1, 3, hair);
  v.box(-20, 8, 0, 1, 4, 1, gold);
  return v;
}

/** A three-masted ship at anchor on the horizon, sails furled. */
function anchoredShip() {
  const v = new Voxels();
  for (let x = -24; x <= 24; x++) {
    const t = x / 24;
    const half = Math.round(6 * Math.sqrt(Math.max(0, 1 - Math.max(0, -t) ** 3)) * (t > 0.8 ? 0.8 : 1));
    const deck = 7 + (x > 9 ? 5 : 0) + (x > 17 ? 4 : 0) + (x < -14 ? 4 : 0);
    for (let z = -half; z <= half; z++) v.box(x, 0, z, 1, z === half || z === -half || x === -24 || x === 24 ? deck : deck - 2, 1, haze);
    v.set(x, 5, half, haze);
  }
  for (const [x, tall, yard] of [[-13, 32, 8], [2, 42, 11], [15, 28, 6]] as const) {
    v.box(x, 6, 0, 1, tall, 1, haze);
    for (const at of [0.55, 0.85]) {
      const reach = Math.round(yard * (at > 0.7 ? 0.65 : 1));
      const y = 6 + Math.round(tall * at);
      v.box(x - reach, y, 1, reach * 2 + 1, 1, 1, haze);
      for (let k = -reach + 1; k < reach; k++) v.set(x + k, y - 1 - (k & 1), 1, haze);
    }
    for (let k = 1; k < tall * 0.6; k++) { v.set(x + Math.round(k * 0.24), 6 + tall - Math.round(k * 1.5), 0, haze); v.set(x - Math.round(k * 0.24), 6 + tall - Math.round(k * 1.5), 0, haze); }
    v.box(x + 1, 4 + tall, 0, 5, 2, 1, haze);
  }
  for (let k = 0; k < 13; k++) v.set(-24 - k, 10 + Math.round(k * 0.6), 0, haze);
  v.box(22, 17, 0, 2, 3, 2, glow);
  for (const x of [11, 14, 19]) v.set(x, 9, 6, glow);
  return v;
}

export const SPIRE_HEIGHT = 40;
/** The rock the lone figure stands on, built around its own origin. */
export function buildSpire() {
  const v = new Voxels();
  for (let y = -6; y < SPIRE_HEIGHT; y++) {
    const t = Math.max(0, y) / SPIRE_HEIGHT;
    const r = 5.4 + 11 * (1 - t) ** 1.7 + (y > SPIRE_HEIGHT - 6 ? 0.8 : 0);
    const ox = Math.sin(y * 0.12) * 1.6 * (1 - t), oz = Math.cos(y * 0.16) * 1.3 * (1 - t);
    for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) {
      const a = Math.atan2(z - oz, x - ox);
      // Vertical flutes and ledges, so it reads as weathered limestone.
      const flute = noise(a * 2.6 + 20, y * 0.045) * 4.6 - 2.2 + (noise(x * 0.4, y * 0.32 + z * 0.4) - 0.5) * 2.4;
      if (Math.hypot(x - ox, (z - oz) * 1.15) < r + flute * (1 - t * 0.62)) {
        const mossy = v.has(x, y - 1, z) && noise(x * 0.2 + 4, z * 0.2 + y * 0.1) > 0.7 && y > 6;
        v.set(x, y, z, mossy ? RAMP.grass : rock);
      }
    }
  }
  return v.emit(new MeshData(), { id: 40, at: [-0.5, 0, -0.5] }).build();
}

/** The figure on the spire has voxels half as big as everyone else's. */
export function buildHero() {
  const v = new Voxels();
  // Planted stance, back three-quarters to us, looking out at the fleet.
  v.box(-7, 0, -2, 4, 6, 4, skin).box(-6, 6, -2, 4, 7, 4, skin).box(-7, 0, -4, 4, 1, 6, skin);
  v.box(4, 0, -1, 4, 6, 4, skin).box(2, 6, -1, 4, 7, 4, skin).box(4, 0, -3, 4, 1, 6, skin);
  v.box(-7, 3, -2, 4, 1, 4, gold).box(4, 3, -1, 4, 1, 4, gold);
  v.box(-5, 11, -3, 10, 4, 7, red).box(-2, 5, 3, 4, 7, 1, red).box(-5, 14, -3, 10, 1, 7, gold);
  v.box(-4, 15, -2, 8, 3, 5, skin).box(-5, 18, -2, 10, 3, 5, skin).box(-6, 20, -2, 12, 3, 5, skin);
  for (let k = 0; k < 8; k++) v.set(-4 + k, 15 + k, 3, red).set(-3 + k, 15 + k, 3, red);
  // Batok, the tattoos the Visayans were known for.
  for (const x of [-4, -2, 2, 4]) v.box(x, 17 + (Math.abs(x) >> 1), 2, 1, 4, 1, hair);
  v.box(-9, 17, -1, 3, 5, 3, skin).box(-10, 12, -1, 3, 6, 3, skin).box(-9, 18, -1, 3, 1, 3, gold);
  v.box(-2, 23, -1, 4, 1, 3, skin);
  v.box(-3, 24, -3, 6, 7, 6, hair).box(-3, 24, -3, 6, 4, 2, skin);
  // A cloth wound low round the brow, knotted at the side, hair showing on top.
  v.box(-4, 27, -4, 8, 2, 8, red).box(-3, 29, -4, 7, 1, 7, red).box(-6, 26, 1, 2, 3, 3, red).box(-1, 31, -1, 3, 1, 3, hair);
  return v.emit(new MeshData(), { size: 0.5, id: 42, allFaces: true }).build();
}
export function buildHeroArm() {
  const v = new Voxels();
  v.box(0, -1, -1, 9, 3, 3, skin).box(3, -1, -1, 1, 3, 3, gold).box(9, -1, -1, 5, 2, 2, wood).box(13, -2, -1, 1, 4, 2, gold);
  for (let x = 14; x < 38; x++) {
    const t = (x - 14) / 24;
    const tall = 2 + Math.floor(t * 2.6);
    v.box(x, -1 - (t > 0.55 ? 1 : 0), 0, 1, x > 35 ? Math.max(1, tall - (x - 35)) : tall, 1, RAMP.blade);
  }
  return v.part({ size: 0.5, id: 42 });
}

const ground = (x: number, z: number): Triple => [x, groundAt(x, z), z];

/** Everything on land that never moves (palms bend in the shader). Lights and lanterns come back as positions. */
export function buildScenery(tall: boolean) {
  const out = new MeshData();
  let id = 1;
  const add = (v: Voxels, x: number, z: number, lift = 0, sway?: (x: number, y: number, z: number) => number) => {
    const [gx, gy, gz] = ground(x, z);
    v.emit(out, { at: [gx, gy + lift, gz], id: id++, sway });
  };

  add(stiltHouse(), -78, -86, 0);
  const palms: readonly (readonly [number, number, number, number])[] = [
    [-108, -66, 30, 8], [-52, -82, 27, 10], [-42, -74, 20, -6], [-114, -90, 33, 11], [-130, -56, 28, 8], [-70, -97, 31, 6], [-20, -80, 18, 7],
    ...(tall ? [[-84, 66, 40, 12], [-70, 92, 32, -8], [34, 92, 30, -12]] as const : [[-124, 76, 42, 16], [-100, 96, 30, 12], [76, 102, 30, -12]] as const),
  ];
  palms.forEach(([x, z, h, bend], i) => { const p = palm(i + 1, h, bend); add(p.v, x, z, 0, p.sway); });

  add(bangka(red), -34, 70);
  add(bangka(navy).turned(1), 26, 70);
  add(bangka(red), tall ? -20 : -58, tall ? 90 : 88);
  add(boulder(1, 9, 8, 7), 34, -68, -2);
  add(boulder(2, 6, 5, 5), 46, -62, -2);
  add(boulder(3, 11, 7, 8), 0, tall ? 112 : 88, -2);
  add(boulder(4, 5, 4, 5), 14, tall ? 104 : 92, -1);
  add(boulder(5, 8, 10, 7), 80, 76, -2);
  add(boulder(6, 5, 5, 4), 70, 84, -2);
  for (let i = 0; i < 30; i++) {
    const behind = i % 2 === 0;
    add(tuft(i), -120 + hash(i, 1) * 126, behind ? -60 - hash(i, 2) * 30 : 62 + hash(i, 3) * 44);
  }

  // War gear by the rally point: a rack of shields and a drum.
  const rack = new Voxels();
  rack.box(0, 0, 0, 1, 9, 1, wood).box(0, 0, 16, 1, 9, 1, wood).box(0, 8, 0, 1, 1, 17, wood);
  for (const z of [2, 7, 12]) rack.box(1, 0, z, 1, 11, 3, thatch).box(1, 4, z, 1, 1, 3, red).box(1, 7, z, 1, 1, 3, cream);
  add(rack, -96, -8);
  const drum = new Voxels();
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.hypot(x, z) < 3.6) drum.box(x, 1, z, 1, 6, 1, Math.hypot(x, z) > 2.6 ? red : wood).set(x, 7, z, cream);
  add(drum, -92, 27);

  const torches: Triple[] = ([[-66, -58], [-26, -59], [16, -58], [-94, 0], [-76, 59], [-32, 61], [38, 59]] as const).map(([x, z]) => {
    const v = new Voxels();
    v.box(0, -2, 0, 1, 15, 1, wood).box(-1, 12, -1, 3, 2, 3, hair).box(-1, 13, -1, 3, 1, 3, steel);
    add(v, x, z);
    return [x + 0.5, groundAt(x, z) + 15, z + 0.5];
  });
  return { geometry: out.build(), torches };
}

export function buildAnchoredShip() {
  return anchoredShip().emit(new MeshData(), { id: 60 }).build();
}

import { Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CAP, clamp, ramp } from './plan';
import { DRAWING } from './sheets';
import { handle, pages, paperAt, turned, type Profile } from './solids';
import { LAMPS, both, joint, linear, workshop, type Toy } from './toy';

/** Studying at night: an open book under a lamp, and a pencil that works out how a key comes to rest. */

const WIDE = 2.2, DEEP = 2.95;
const PAPER = linear('#eadfc8'), BLACK = linear('#0a0a0b'), SILVER = linear('#b4b8bd'), GOLD = linear('#d99a2b'), LACQUER = linear('#b3260f'), GLAZE = linear('#1c5b46');
/** Seconds: he draws, looks at it, and starts on a clean page. */
const DRAW = 6.5, LOOK = 3, ROUND = DRAW + LOOK + 1;

const circle = (radius: number, from: number, to: number, steps: number): Profile =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / steps;
    return [Math.max(0, Math.cos(angle) * radius), Math.sin(angle) * radius] as const;
  });

export function buildStudy(): Toy {
  const root = new Object3D();
  const { pieces, add } = workshop();
  const table = joint(root);
  const book = joint(table, 0.3, 0.1, 0.55);
  const lay = joint(book, 0, 0, -DEEP / 2);
  lay.position.z = 0;

  // The cover, a ribbon, and notes that stick out where he has to look again.
  for (const s of both) add(book, GLAZE, [s * (WIDE / 2 + 0.03), -0.01, 0], [WIDE + 0.12, 0.06, DEEP + 0.14], { gloss: 0.6, radius: 0.026, order: 0.1 });
  add(book, GLAZE, [0, -0.012, 0], [0.24, 0.066, DEEP + 0.14], { gloss: 0.6, radius: 0.03, order: 0.05 });
  add(book, linear('#d4230f'), [0.05, 0.1, DEEP / 2 + 0.12], [0.085, 0.014, 0.42], { turn: [0.3, 0, 0], gloss: 0.4, radius: 0.004, order: 0.95 });
  [['#ff4f6d', -0.9], ['#ffc62e', -0.45], ['#2f9fe0', 0.05]].forEach(([hex, z], i) =>
    add(book, linear(hex as string), [WIDE + 0.05, 0.17 - i * 0.03, z as number], [0.26, 0.016, 0.28], { gloss: 0.2, radius: 0.004, order: 0.85 + i * 0.05 }));

  // The books he still has to read.
  const pile = joint(table, 3.35, 0, -0.35);
  let height = 0;
  ([['#7a2618', 1.9, 0.36, 0.05], ['#d9a42f', 1.62, 0.26, -0.13], ['#24507c', 1.7, 0.33, 0.12]] as const).forEach(([hex, wide, high, turn], i) => {
    const one = joint(pile, 0, height, 0), colour = linear(hex), order = 0.15 + i * 0.12;
    one.rotation.y = turn;
    for (const y of [0.028, high - 0.028]) add(one, colour, [0, y, 0], [wide, 0.056, 1.3], { gloss: 0.6, radius: 0.02, order });
    add(one, colour, [0, high / 2, 0.62], [wide, high, 0.075], { gloss: 0.6, radius: 0.034, order });
    add(one, PAPER, [0, high / 2, -0.02], [wide - 0.1, high - 0.1, 1.22], { gloss: 0.1, radius: 0.008, order });
    for (const x of [-0.32, 0.32]) add(one, GOLD, [wide * x, high / 2, 0.662], [0.035, high * 0.8, 0.012], { gloss: 1, radius: 0.004, order: order + 0.05 });
    add(one, GOLD, [0, high / 2, 0.662], [wide * 0.36, high * 0.2, 0.012], { gloss: 1, radius: 0.004, order: order + 0.05 });
    height += high;
  });

  // Coffee on top of them.
  const cup = joint(pile, 0.18, height, 0.12);
  cup.rotation.y = -0.5;
  const mug = mergeGeometries([
    turned([
      { profile: [[0, 0.012], [0.2, 0.012], [0.245, 0.03], [0.262, 0.09], [0.268, 0.3], [0.27, 0.48], [0.262, 0.495], [0.248, 0.485], [0.243, 0.4]], colour: linear('#e9e4d8'), gloss: 0.9 },
      { profile: [[0.244, 0.41], [0, 0.41]], colour: linear('#1d0d06'), gloss: 1 },
    ], 36),
    handle(0.13, 0.032, linear('#e9e4d8'), 0.9).rotateZ(-Math.PI / 2).translate(0.262, 0.255, 0),
  ]);

  // The lamp: a heavy foot, two arms, and a bell of red enamel with the bulb in it.
  const foot = joint(table, -3.0, 0, -0.75), low = joint(foot, 0, 0.13, 0), high = joint(low, 0, 1.72, 0), bell = joint(high, 0, 1.55, 0), neck = joint(bell);
  neck.rotation.z = -Math.PI / 2;
  const arm = (long: number) => turned([
    { profile: [[0.034, 0], [0.034, long]], colour: SILVER, gloss: 1 },
    { profile: circle(0.085, -Math.PI / 2, Math.PI / 2, 10), colour: BLACK, gloss: 0.8 },
  ], 18);
  const shade = turned([
    { profile: [[0, -0.16], [0.075, -0.155], [0.1, -0.12], [0.105, 0.02], [0.15, 0.075], [0.26, 0.15], [0.35, 0.26], [0.405, 0.4], [0.43, 0.55], [0.435, 0.57]], colour: LACQUER, gloss: 1 },
    { profile: [[0.435, 0.57], [0.42, 0.57], [0.39, 0.4], [0.335, 0.27], [0.245, 0.165], [0.1, 0.09], [0, 0.09]], colour: linear('#ffd79a').multiplyScalar(2.1), gloss: LAMPS },
    { profile: circle(0.15, -Math.PI / 2, Math.PI / 2, 12).map(([r, y]) => [r, y + 0.27] as const), colour: linear('#fff0d0').multiplyScalar(9), gloss: LAMPS },
  ], 40);
  const lamp = joint(bell, 0.42, 0, 0);

  const pencil = joint(book), lean = joint(pencil);
  lean.rotation.set(0.42, 0, -0.66);
  const YELLOW = linear('#eda00c'), RUBBER = linear('#d8656a'), WOOD = linear('#d3a36c');
  const wooden = turned([
    { profile: [[0, 0], [0.018, 0.05]], colour: BLACK, gloss: 0.6 },
    { profile: [[0.018, 0.05], [0.075, 0.24]], colour: WOOD, gloss: 0.2 },
    { profile: [[0.075, 0.24], [0.075, 1.72]], colour: YELLOW, gloss: 0.8 },
    { profile: [[0.078, 1.72], [0.082, 1.75], [0.078, 1.79], [0.082, 1.82], [0.078, 1.86]], colour: SILVER, gloss: 1 },
    { profile: [[0.07, 1.86], [0.072, 1.98], [0.05, 2.02], [0, 2.03]], colour: RUBBER, gloss: 0.2 },
  ], 6, true);

  const toy: Toy = {
    name: 'Studying',
    root,
    pieces,
    solids: [
      ...both.map((s) => ({ joint: book, geometry: pages(s, WIDE, DEEP), paper: true, order: 0.3 })),
      { joint: cup, geometry: mug, paper: false, order: 0.75 },
      { joint: foot, geometry: turned([{ profile: [[0, 0], [0.5, 0], [0.52, 0.03], [0.5, 0.075], [0.36, 0.11], [0.1, 0.135], [0, 0.14]], colour: LACQUER, gloss: 1 }], 40), paper: false, order: 0.2 },
      { joint: low, geometry: arm(1.72), paper: false, order: 0.4 },
      { joint: high, geometry: arm(1.55), paper: false, order: 0.6 },
      { joint: neck, geometry: shade, paper: false, order: 0.8 },
      { joint: lean, geometry: wooden, paper: false, order: 0.95 },
    ],
    tall: 0.74,
    level: 0.5 + CAP.height,
    lamp,
    done: 0,
    ground(x, z, _t, out) {
      // A desk of keys. The row behind the book stands up and holds it.
      const desk = ramp(4.8, 3.9, Math.abs(x)) * ramp(2.4, 1.6, Math.abs(z + 0.1));
      const rest = ramp(2.5, 2, Math.abs(x - 0.3)) * ramp(0.9, 0.5, Math.abs(z + 1.0));
      out.height = 0.05 + desk * 0.45 + rest * 1.0;
      out.hold = ramp(7.5, 5, Math.hypot(x, z > 0 ? z * 0.8 : z * 1.3));
    },
    pose(time, _wave, tall) {
      // On a phone the lamp comes closer and the pile goes behind the book.
      foot.position.x = tall ? -2.72 : -3.0;
      pile.position.set(tall ? 2.05 : 3.35, 0, tall ? -1.5 : -0.35);
      table.position.y = 0.5 + CAP.height - 0.02;
      book.position.y = 1.36;
      book.rotation.set(0.9, 0, 0);
      low.rotation.z = 0.24 + Math.sin(time * 0.5) * 0.005;
      high.rotation.z = -1.0;
      bell.rotation.set(0, -0.5, 0.1, 'YXZ');
      lamp.scale.setScalar(6);

      const round = Math.max(0, time - 1.5) % ROUND;
      const drawn = clamp(round / DRAW);
      // The page is clean again before he starts over.
      toy.done = round > ROUND - 0.5 ? 0 : drawn;
      const tip = DRAWING.at(drawn);
      const rest = Math.max(ramp(DRAW, DRAW + 0.6, round) * ramp(ROUND, ROUND - 0.6, round), tip.lifted, ramp(0.4, 0, round));
      const u = (tip.u - 0.5) * 2;
      pencil.position.set(u * WIDE, paperAt(u) + 0.012 + rest * 0.3, (tip.v - 0.5) * DEEP + rest * 0.12);
      lean.rotation.x = 0.42 + Math.sin(time * 9) * 0.02 * (1 - rest);
    },
  };
  return toy;
}

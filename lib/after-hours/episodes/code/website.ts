import { Object3D, type Color } from 'three';
import { CAP, clamp, hash, ramp } from './plan';
import { arrow } from './solids';
import { LAMPS, joint, linear, workshop, type Toy } from './toy';

/**
 * His own website, put together from keys: first the plan of it, then the
 * finished page, and the same page on a phone. The picture is the real front
 * page (public/after-hours/code/site.webp), cut into its parts.
 */

/** The picture holds a desktop page of 1280 by 800 and, right of it, a phone page of 390 by 800. */
const SHEET = { width: 1216, height: 632, page: 1000 / 1280, phone: 205 / 390, phoneX: 1010 } as const;
const WIDE = 4.9;
/** One pixel of the desktop page, and of the picture, in units. */
const PIXEL = WIDE / 1280, DOT = WIDE / 1000;
export const SITE = {
  file: '/after-hours/code/site.webp',
  /** How much of the picture one unit covers. */
  scale: [1 / DOT / SHEET.width, 1 / DOT / SHEET.height],
} as const;

type Box = readonly [x: number, y: number, wide: number, high: number];
/** The parts of the page, and what they are in the plan: words, a picture or a button. */
const PARTS: readonly (readonly [Box, 'words' | 'title' | 'button'])[] = [
  [[52, 10, 186, 44], 'words'], [[356, 10, 516, 44], 'words'], [[992, 10, 112, 44], 'words'], [[1110, 10, 108, 44], 'button'],
  [[52, 194, 320, 60], 'words'], [[52, 272, 612, 68], 'title'], [[52, 340, 350, 64], 'title'], [[52, 404, 540, 66], 'title'],
  [[52, 492, 546, 84], 'words'], [[62, 598, 124, 52], 'button'], [[194, 598, 185, 52], 'button'],
  [[52, 706, 262, 80], 'words'], [[350, 706, 262, 80], 'words'], [[648, 706, 262, 80], 'words'], [[946, 706, 262, 80], 'words'],
];
/** His portrait is a wall of pins, and here every pin is a key. */
const PORTRAIT = { x: 618, y: 90, wide: 624, high: 606 } as const;
const PINS = ['..###....', '.#####...', '.#####...', '.#####...', '.#####...', '..####...', '..######.', '#########', '#########'];

const PLAN = { words: linear('#c9d6cd'), title: linear('#93ab9c'), button: linear('#5f8a72'), pin: linear('#b4cfbe'), page: linear('#eef2ed') } satisfies Record<string, Color>;
const BLACK = linear('#08080a');
const FACE = [Math.PI / 2, 0, 0] as const; // the top of a block turned toward the visitor

/** Where the pointer goes once the page is done. */
const STOPS = [[1000, 330], [126, 632], [880, 520], [286, 632], [1165, 40]] as const;
const START = 1.75, READY = 3.7, STAY = 2.1;

export function buildWebsite(): Toy {
  const root = new Object3D();
  const { pieces, add } = workshop();
  const stand = joint(root);
  stand.scale.setScalar(0.9);
  const page = joint(stand, -0.55, 0.12, 0), phone = joint(stand, 2.78, 0.05, 0.85);
  const TOP = 800 * PIXEL;
  const across = (x: number) => (x - 640) * PIXEL, up = (y: number) => TOP - y * PIXEL;

  const part = (parent: Object3D, [x, y, wide, high]: Box, deep: number, colour: Color, at: readonly [number, number, number], order: number) =>
    add(parent, colour, at, [wide * PIXEL, deep, high * PIXEL], {
      turn: FACE, gloss: -0.5, radius: 0.022, order,
      art: { u: ((x + wide / 2) * SHEET.page) / SHEET.width, v: ((y + high / 2) * SHEET.page) / SHEET.height, down: SHEET.height / 625 },
    });

  // The window: a black case, its bar with three lamps and an address, and the empty sheet.
  add(page, BLACK, [0, TOP / 2 + 0.15, -0.09], [WIDE + 0.16, TOP + 0.48, 0.18], { gloss: 0.85, radius: 0.08, order: 0 });
  add(page, linear('#26302b'), [0, TOP + 0.155, 0.01], [WIDE, 0.27, 0.05], { gloss: -0.5, radius: 0.02, order: 0.12 });
  ['#ff5a52', '#ffbe2e', '#2fcb52'].forEach((hex, i) => add(page, linear(hex).multiplyScalar(1.3), [-WIDE / 2 + 0.17 + i * 0.17, TOP + 0.155, 0.05], [0.1, 0.1, 0.05], { gloss: -0.5, radius: 0.045, order: 0.5 + i * 0.05 }));
  add(page, linear('#4b5a53'), [0.1, TOP + 0.155, 0.045], [2.3, 0.15, 0.04], { gloss: -0.5, radius: 0.06, order: 0.45 });
  part(page, [0, 0, 1280, 800], 0.05, PLAN.page, [0, TOP / 2, 0.01], 0.1);
  for (const [box, kind] of PARTS) {
    const [x, y, wide, high] = box, deep = kind === 'button' ? 0.1 : kind === 'title' ? 0.075 : 0.05;
    part(page, box, deep, PLAN[kind], [across(x + wide / 2), up(y + high / 2), 0.03 + deep / 2], 0.25 + (1 - y / 800) * 0.45 + (x / 1280) * 0.15);
  }

  const pins: { pin: Object3D; x: number; y: number; rest: number }[] = [];
  PINS.forEach((row, r) => [...row].forEach((full, c) => {
    if (full !== '#') return;
    const wide = PORTRAIT.wide / 9, high = PORTRAIT.high / 9, x = PORTRAIT.x + c * wide, y = PORTRAIT.y + r * high;
    // Down at the shirt the pins have not settled yet, as on the page itself.
    const loose = r > 5 ? hash(r * 9.1 + c * 3.7) * (r - 5) * 0.045 : hash(r * 5.3 + c * 2.9) * 0.02;
    const pin = joint(page, across(x + wide / 2), up(y + high / 2), 0);
    pins.push({ pin, x: pin.position.x, y: pin.position.y, rest: 0.045 + loose });
    part(pin, [x, y, wide - 1.5, high - 1.5], 0.12, PLAN.pin, [0, 0, 0], 0.35 + (1 - r / 8) * 0.4 + hash(r * 3 + c * 7) * 0.25);
  }));

  // The phone shows the same page, stacked.
  const long = 420 * DOT, narrow = 205 * DOT;
  add(phone, BLACK, [0, long / 2, -0.05], [narrow + 0.12, long + 0.14, 0.15], { gloss: 0.95, radius: 0.075, order: 0.3 });
  add(phone, PLAN.page, [0, long / 2, 0.035], [narrow, 0.05, long], {
    turn: FACE, gloss: -0.5, radius: 0.03, order: 0.7,
    art: { u: (SHEET.phoneX + 102.5) / SHEET.width, v: 210 / SHEET.height, down: SHEET.height / 420 },
  });

  const pointer = joint(page, 0, 0, 0.42);
  pointer.scale.setScalar(0.72);
  const solids = [
    { joint: joint(pointer, 0, 0, -0.012), geometry: arrow(linear('#ffffff').multiplyScalar(1.5), LAMPS, 0.055, 0.03), paper: false, order: 0.9 },
    { joint: joint(pointer, 0, 0, 0.024), geometry: arrow(linear('#0a0f0c'), 0.4, 0, 0.02), paper: false, order: 0.9 },
  ];

  const at = { x: 0, y: 0 };
  const toy: Toy = {
    name: 'Website',
    root,
    pieces,
    solids,
    tall: 0.84,
    level: 0.34 + CAP.height,
    done: 0,
    ground(x, z, _t, out) {
      // The keys under it are its table, and the ones in front of it bow.
      const under = ramp(1.6, 0.8, Math.abs(z)) * ramp(4.4, 3.2, Math.abs(x));
      out.height = 0.05 + under * 0.29;
      out.hold = ramp(6.2, 4, Math.hypot(x * 0.9, z > 0 ? z * 0.75 : z * 1.6));
    },
    pose(time) {
      stand.position.y = 0.34 + CAP.height - 0.03;
      page.rotation.set(-0.04, 0.24 + Math.sin(time * 0.4) * 0.015, 0, 'YXZ');
      phone.rotation.set(-0.06, 0.4 + Math.sin(time * 0.4 + 0.6) * 0.02, 0, 'YXZ');

      // First the plan. Then the pointer pulls the finished page down over it.
      const pull = clamp((time - START) / (READY - START));
      toy.done = -0.04 + 1.1 * pull * pull * (3 - 2 * pull);
      const beat = Math.max(0, time - READY) / STAY, stop = Math.floor(beat);
      const [toX, toY] = STOPS[stop % STOPS.length], from = STOPS[(stop + STOPS.length - 1) % STOPS.length];
      const go = ramp(0, 0.42, beat % 1);
      const fromX = stop ? from[0] : 700, fromY = stop ? from[1] : 790;
      const pulling = time < READY;
      at.x = across(pulling ? 1000 - 300 * pull : fromX + (toX - fromX) * go);
      at.y = up(pulling ? clamp(toy.done) * 790 : fromY + (toY - fromY) * go);
      pointer.position.set(at.x, at.y, 0.42);

      // Pins come forward where it passes.
      for (const { pin, x, y, rest } of pins) {
        const far = (x - at.x) ** 2 + (y - at.y) ** 2;
        const push = Math.exp(-far * 3);
        pin.position.z = rest + push / 5;
      }
    },
  };
  return toy;
}

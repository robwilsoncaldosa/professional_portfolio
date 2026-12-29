import { Group, Mesh, type BufferGeometry } from 'three';
import { Builder, Kind, inlay, loft, sheet, surface, tube, wheelLathe, type P3, type Surface } from './mesh';
import { BAR, BAR_RADIUS } from './motion';
import { celMaterial, type Uniforms } from './shared';

/**
 * A royal bronze 125 cc maxi-scooter. The side profile is drafted on a sheet
 * with 474 units to the metre, front to the right, height counted down from
 * the top, ground at 605 and the middle of the wheelbase at 491.
 */
const at = (sheetX: number, sheetY: number, x: number): P3 => [x, (605 - sheetY) / 474, (sheetX - 491) / 474];
/** A line on the sheet: [sheetX, sheetY, distance from the middle]. */
type Line = readonly (readonly [number, number, number])[];
const line = (points: Line): P3[] => points.map(([a, b, x]) => at(a, b, x));
/** The same line from the left side of the machine across to the right. The first point is the middle. */
const across = (points: Line): P3[] => [...points.slice(1).reverse().map(([a, b, x]) => at(a, b, -x)), ...line(points)];

const FRONT_AXLE = at(797, 495, 0);
const REAR_AXLE = at(185, 495, 0);
/** Steering axis: a point on it and its rake in radians. */
const STEER_PIVOT = at(705, 300, 0);
const RAKE = 0.46;

const bronze: Surface = { color: '#4b362f', kind: Kind.paint, gloss: 1 };
const bronzeDeep: Surface = { color: '#3c2b27', kind: Kind.paint, gloss: 0.75 };
const hull: Surface = { color: '#37312d', kind: Kind.paint, gloss: 0.35 };
const silver: Surface = { color: '#9ea1a8', kind: Kind.paint, gloss: 0.9 };
const plastic: Surface = { color: '#1d1c21', kind: Kind.cloth, gloss: 0.7 };
const plasticDeep: Surface = { color: '#121116', kind: Kind.cloth, gloss: 0.4 };
const gloss: Surface = { color: '#0f0f14', kind: Kind.glass, gloss: 0.55 };
const rubber: Surface = { color: '#17161a', kind: Kind.cloth, gloss: 0.36 };
const leather: Surface = { color: '#402d29', kind: Kind.cloth, gloss: 0.8 };
const leatherSide: Surface = { color: '#29252a', kind: Kind.cloth, gloss: 0.6 };
const steel: Surface = { color: '#a9aeb8', kind: Kind.metal, gloss: 1 };
const darkSteel: Surface = { color: '#3f4049', kind: Kind.metal, gloss: 1 };
const alloy: Surface = { color: '#6e573f', kind: Kind.paint, gloss: 0.7 };
const smoke: Surface = { color: '#15141c', kind: Kind.glass, gloss: 0.8 };
const amber: Surface = { color: '#ff8a2a', kind: Kind.signal };

const DEPTH: P3 = [0, 0, 1];

function buildApron(b: Builder) {
  // The big shield: from the silver brow, over the crease, down to the floor.
  const shield = sheet([
    [[776, 191, 0.060], [742, 177, 0.108], [702, 162, 0.152], [660, 157, 0.182], [617, 161, 0.196]],
    [[784, 213, 0.112], [747, 200, 0.154], [706, 187, 0.186], [664, 181, 0.205], [617, 188, 0.207]],
    [[789, 238, 0.170], [757, 243, 0.198], [720, 231, 0.218], [682, 220, 0.230], [626, 222, 0.214]],
    [[812, 278, 0.140], [770, 272, 0.184], [726, 256, 0.206], [686, 250, 0.214], [641, 262, 0.217]],
    [[802, 312, 0.140], [770, 308, 0.176], [730, 300, 0.197], [690, 295, 0.207], [651, 290, 0.217]],
    [[774, 343, 0.148], [750, 341, 0.176], [718, 339, 0.197], [684, 338, 0.208], [646, 338, 0.215]],
    [[741, 371, 0.172], [722, 374, 0.187], [695, 378, 0.200], [665, 382, 0.207], [631, 384, 0.211]],
    [[709, 397, 0.187], [694, 402, 0.194], [672, 408, 0.201], [650, 412, 0.205], [624, 416, 0.207]],
    [[668, 429, 0.204], [659, 440, 0.206], [650, 456, 0.207], [636, 452, 0.206], [619, 451, 0.204]],
  ].map((row) => row.map(([a, h, x]) => at(a, h, x))), 44, 22);
  b.add(shield, bronze, { mirror: true, lip: 0.014 });
  // Light-catching blade under the crease, running out to the tip of the nose below the lamp.
  b.add(sheet([
    line([[676, 217, 0.233], [718, 232, 0.226], [762, 250, 0.204], [815, 276, 0.150], [848, 298, 0.050]]),
    line([[682, 226, 0.235], [726, 246, 0.227], [772, 266, 0.200], [818, 286, 0.146], [849, 303, 0.048]]),
    line([[688, 234, 0.222], [738, 261, 0.212], [782, 279, 0.184], [820, 294, 0.138], [846, 306, 0.046]]),
  ], 6, 26), bronze, { mirror: true, lip: 0.008 });
  // A long soft dent below the blade gives the flank its shadow.
  b.add(inlay(shield, (a, t) => [0.40 + a * 0.20 - 0.10 * t, 0.10 + t * 0.62], 0.0015, 8, 16), bronzeDeep, { mirror: true });

  // Silver brow, highest beside the screen.
  b.add(sheet([
    line([[617, 160, 0.194], [640, 148, 0.180], [662, 140, 0.166], [684, 139, 0.150], [704, 149, 0.130], [728, 165, 0.104], [774, 187, 0.058]]),
    line([[617, 160, 0.198], [646, 154, 0.189], [672, 150, 0.176], [696, 152, 0.160], [718, 162, 0.138], [742, 173, 0.110], [776, 190, 0.062]]),
    line([[616, 162, 0.196], [650, 158, 0.187], [682, 158, 0.170], [704, 163, 0.152], [728, 172, 0.126], [750, 181, 0.100], [777, 193, 0.060]]),
  ], 6, 26), silver, { mirror: true, lip: 0.006 });
  // Bronze cheek between the brow and the screen.
  b.add(sheet([
    across([[700, 106, 0], [702, 107, 0.050], [706, 112, 0.092]]),
    across([[690, 128, 0], [692, 129, 0.070], [696, 132, 0.120]]),
    across([[664, 139, 0], [665, 140, 0.090], [668, 142, 0.158]]),
  ], 8, 16), bronze);

  // Black mask from the screen down to the beak between the lamps.
  b.add(sheet([
    across([[760, 170, 0], [758, 172, 0.040], [748, 178, 0.084]]),
    across([[778, 187, 0], [776, 188, 0.040], [768, 192, 0.078]]),
    across([[808, 206, 0], [804, 207, 0.050], [784, 214, 0.108]]),
    across([[836, 236, 0], [828, 232, 0.066], [790, 236, 0.168]]),
    across([[850, 264, 0], [844, 256, 0.056], [812, 242, 0.140]]),
    across([[856, 292, 0], [854, 282, 0.016], [848, 266, 0.050]]),
  ], 20, 22), gloss, { lip: 0.008 });

  // Wide low headlight, one swept lens on each side of the beak.
  const lensTop = line([[856, 288, 0.012], [849, 266, 0.050], [832, 249, 0.104], [808, 239, 0.146], [787, 235, 0.172]]);
  const lensMid = line([[858, 297, 0.012], [854, 281, 0.056], [838, 268, 0.112], [812, 252, 0.156], [788, 238, 0.174]]);
  const lensLow = line([[855, 303, 0.012], [849, 299, 0.056], [833, 285, 0.112], [811, 265, 0.154], [788, 240, 0.173]]);
  b.add(sheet([lensTop, lensMid, lensLow], 8, 22), { color: '#0c0d13', kind: Kind.glass, gloss: 0.9 }, { mirror: true });
  const lamp = (sheetX: number, sheetY: number, x: number, w: number, h: number, turn: number, level: number) =>
    b.add(surface((a, t) => {
      const angle = t * Math.PI * 2;
      const e = 2 / 3.2;
      const px = Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** e * w * a;
      const py = Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** e * h * a;
      const [cx, cy, cu] = at(sheetX, sheetY, x);
      const dome = 0.010 * (1 - a * a);
      return [cx + px * Math.cos(turn) + dome * Math.sin(turn), cy + py + px * 0.50, cu - px * Math.sin(turn) + dome * Math.cos(turn) - py * 0.25];
    }, 4, 22), { color: '#ffffff', kind: Kind.head, level }, { mirror: true });
  lamp(853, 283, 0.046, 0.027, 0.016, 0.30, 1);
  lamp(839, 268, 0.103, 0.026, 0.015, 0.62, 0.85);
  b.add(tube(line([[858, 303, 0.010], [853, 300, 0.056], [836, 286, 0.114], [813, 266, 0.157], [790, 241, 0.175]]), [0.003, 0.0048, 0.0052, 0.0045, 0.002], 24, 6), { color: '#ffffff', kind: Kind.drl, level: 1 }, { mirror: true });

  // Dark throat behind the lens so no light leaks past its edge.
  b.add(sheet([
    line([[784, 214, 0.104], [786, 226, 0.140], [786, 238, 0.168]]),
    line([[800, 250, 0.090], [796, 256, 0.130], [792, 262, 0.160]]),
    line([[820, 300, 0.060], [806, 300, 0.110], [790, 300, 0.150]]),
    line([[800, 340, 0.060], [786, 340, 0.110], [772, 338, 0.146]]),
  ], 10, 6), plasticDeep, { mirror: true });

  // Chin: dark, with a silver whisker on each side.
  b.add(sheet([
    across([[857, 304, 0], [851, 303, 0.060], [820, 294, 0.136]]),
    across([[848, 322, 0], [842, 322, 0.066], [808, 314, 0.142]]),
    across([[822, 340, 0], [816, 341, 0.070], [782, 340, 0.146]]),
    across([[800, 352, 0], [796, 352, 0.070], [768, 350, 0.140]]),
  ], 12, 22), plastic, { lip: 0.008 });
  b.add(tube(line([[850, 308, 0.046], [838, 322, 0.092], [812, 334, 0.132], [779, 318, 0.166]]), [0.003, 0.0065, 0.0065, 0.002], 20, 6, 0.6), silver, { mirror: true });
  b.add(tube(line([[846, 318, 0.020], [834, 330, 0.070], [806, 341, 0.126]]), [0.002, 0.004, 0.002], 14, 6, 0.6), silver, { mirror: true });

  // Hollow for the front wheel.
  b.add(sheet([
    across([[800, 352, 0], [792, 352, 0.080], [768, 350, 0.145]]),
    across([[752, 380, 0], [748, 384, 0.080], [748, 396, 0.146]]),
    across([[708, 440, 0], [706, 442, 0.090], [706, 446, 0.168]]),
    across([[676, 500, 0], [678, 500, 0.090], [682, 494, 0.172]]),
  ], 12, 16), plasticDeep);

  // The rider's side of the shield, with a raised dash box that carries a grey edge.
  b.add(sheet([
    across([[622, 163, 0], [620, 162, 0.100], [617, 161, 0.194]]),
    across([[642, 222, 0], [638, 222, 0.110], [627, 222, 0.212]]),
    across([[660, 290, 0], [657, 290, 0.110], [651, 290, 0.215]]),
    across([[654, 340, 0], [651, 340, 0.110], [646, 338, 0.213]]),
    across([[633, 400, 0], [631, 400, 0.110], [627, 400, 0.207]]),
    across([[622, 452, 0], [621, 452, 0.110], [619, 451, 0.203]]),
  ], 24, 20), bronzeDeep);
  b.add(sheet([
    across([[606, 160, 0], [606, 160, 0.090], [612, 162, 0.150]]),
    across([[595, 172, 0], [596, 172, 0.095], [606, 174, 0.158]]),
    across([[603, 198, 0], [605, 198, 0.090], [616, 200, 0.150]]),
    across([[621, 228, 0], [623, 228, 0.080], [632, 228, 0.132]]),
    across([[641, 264, 0], [642, 264, 0.060], [647, 264, 0.100]]),
  ], 18, 18), bronzeDeep, { lip: 0.01 });
  b.add(tube(line([[612, 162, 0.151], [604, 174, 0.158], [614, 200, 0.151], [630, 228, 0.133], [645, 263, 0.102]]), 0.0042, 20, 6), silver, { mirror: true });
  b.add(tube(line([[610, 214, 0.012], [604, 226, 0.012], [612, 240, 0.012], [624, 238, 0.012]]), 0.005, 12, 6), plastic);
}

function buildFloor(b: Builder) {
  // Grey-bronze hull: one sweep from the lamp, under the feet, to the engine.
  b.add(sheet([
    line([[772, 345, 0.150], [741, 371, 0.174], [709, 397, 0.189], [667, 430, 0.204], [656, 453, 0.208], [642, 469, 0.210], [600, 466, 0.211], [560, 459, 0.211], [520, 453, 0.210], [480, 446, 0.206], [440, 440, 0.201], [405, 433, 0.196], [330, 420, 0.180], [280, 400, 0.163]]),
    line([[786, 353, 0.140], [758, 381, 0.166], [729, 407, 0.182], [692, 440, 0.197], [674, 468, 0.204], [650, 485, 0.207], [600, 488, 0.208], [560, 482, 0.208], [520, 474, 0.206], [480, 468, 0.202], [438, 464, 0.197], [392, 458, 0.191], [326, 432, 0.177], [280, 408, 0.162]]),
    line([[800, 351, 0.112], [780, 367, 0.128], [750, 395, 0.147], [725, 420, 0.160], [700, 455, 0.172], [680, 496, 0.178], [600, 508, 0.184], [560, 503, 0.186], [520, 493, 0.185], [480, 490, 0.183], [440, 486, 0.180], [380, 480, 0.174], [320, 443, 0.166], [280, 415, 0.158]]),
  ], 10, 64), hull, { mirror: true, lip: 0.010 });
  // Bronze sill along the feet.
  b.add(sheet([
    line([[652, 446, 0.206], [619, 450, 0.203], [600, 446, 0.202], [560, 442, 0.203], [512, 437, 0.201], [470, 434, 0.196]]),
    line([[656, 452, 0.209], [630, 459, 0.209], [604, 455, 0.210], [560, 450, 0.210], [512, 444, 0.208], [470, 439, 0.201]]),
    line([[655, 458, 0.209], [642, 470, 0.211], [606, 467, 0.212], [560, 459, 0.211], [512, 451, 0.209], [470, 444, 0.202]]),
  ], 6, 20), bronze, { mirror: true, lip: 0.006 });
  // Flat board from side to side, ribbed rubber on top.
  b.add(sheet([
    across([[622, 452, 0], [622, 452, 0.110], [620, 451, 0.200]]),
    across([[590, 446, 0], [590, 446, 0.110], [590, 445, 0.202]]),
    across([[550, 441, 0], [550, 441, 0.110], [550, 441, 0.203]]),
    across([[506, 437, 0], [506, 437, 0.110], [506, 436, 0.200]]),
  ], 6, 14), plasticDeep);
  for (let i = 0; i < 7; i++) {
    const a = 522 + i * 14;
    const h = 437.5 + ((a - 510) / 100) * 9;
    b.add(tube([at(a, h, -0.175), at(a, h, 0), at(a, h, 0.175)], 0.0045, 2, 5), { ...rubber, color: '#2a282d' });
  }
  // Belly.
  b.add(sheet([
    line([[682, 494, 0.172], [600, 508, 0.182], [520, 492, 0.183], [440, 486, 0.178], [380, 480, 0.170]]),
    line([[668, 508, 0.140], [604, 519, 0.150], [520, 521, 0.150], [440, 524, 0.140], [392, 512, 0.120]]),
    line([[664, 512, 0], [604, 522, 0], [520, 524, 0], [440, 527, 0], [392, 518, 0]]),
  ], 8, 18), plasticDeep, { mirror: true });
}

function buildRear(b: Builder) {
  // Below the seat nose.
  b.add(sheet([
    across([[490, 312, 0], [486, 313, 0.060], [464, 318, 0.104], [425, 312, 0.128], [384, 299, 0.142]]),
    across([[485, 345, 0], [482, 345, 0.070], [468, 346, 0.118], [442, 347, 0.144], [414, 338, 0.158]]),
    across([[490, 385, 0], [488, 385, 0.080], [479, 386, 0.132], [464, 386, 0.158], [447, 377, 0.171]]),
    across([[503, 412, 0], [501, 412, 0.090], [495, 412, 0.146], [484, 412, 0.171], [470, 406, 0.181]]),
    across([[514, 437, 0], [512, 437, 0.100], [508, 438, 0.162], [498, 440, 0.186], [480, 441, 0.194]]),
  ], 20, 34), bronzeDeep);

  // Side panel: falls from the seat over a shoulder to the silver blade.
  const flank = sheet([
    line([[108, 238, 0.070], [180, 247, 0.102], [240, 257, 0.122], [320, 277, 0.144], [380, 305, 0.153], [420, 340, 0.163], [450, 375, 0.174], [480, 425, 0.192]]),
    line([[96, 250, 0.080], [172, 262, 0.120], [236, 274, 0.148], [312, 297, 0.169], [366, 322, 0.176], [408, 352, 0.180], [442, 382, 0.184], [480, 426, 0.194]]),
    line([[90, 272, 0.083], [150, 286, 0.122], [214, 302, 0.154], [282, 319, 0.176], [340, 331, 0.186], [388, 345, 0.188], [434, 371, 0.189], [480, 427, 0.195]]),
    line([[105, 299, 0.070], [142, 311, 0.100], [186, 326, 0.130], [236, 342, 0.158], [292, 346, 0.178], [345, 341, 0.189], [402, 353, 0.191], [480, 428, 0.196]]),
  ], 18, 44);
  b.add(flank, bronze, { mirror: true, lip: 0.010 });
  // The shaded hollow that hooks round behind the shoulder.
  b.add(inlay(flank, (a, t) => [0.42 + a * 0.42 * (1 - t * 0.9) + 0.10 * t, 0.17 + t * 0.62], 0.0012, 8, 18), bronzeDeep, { mirror: true });

  b.add(sheet([
    line([[122, 200, 0.050], [180, 224, 0.112], [240, 246, 0.134], [320, 270, 0.146], [380, 292, 0.142], [440, 314, 0.130]]),
    line([[104, 242, 0.066], [180, 250, 0.104], [240, 260, 0.124], [320, 280, 0.146], [384, 310, 0.154], [436, 346, 0.156]]),
  ], 4, 24), plasticDeep, { mirror: true });

  // Silver blade from the tail down and forward, opening into a wide leaf.
  const blade = sheet([
    line([[104, 298, 0.074], [140, 310, 0.103], [180, 324, 0.131], [230, 340, 0.161], [262, 349, 0.174], [305, 345, 0.187], [345, 341, 0.194], [372, 342, 0.196], [402, 353, 0.196], [430, 367, 0.196], [456, 382, 0.196], [481, 427, 0.198]]),
    line([[106, 302, 0.076], [136, 314, 0.104], [180, 333, 0.132], [234, 357, 0.160], [265, 371, 0.172], [315, 365, 0.187], [358, 361, 0.196], [382, 364, 0.199], [412, 381, 0.200], [437, 394, 0.200], [458, 404, 0.199], [481, 427, 0.199]]),
    line([[112, 308, 0.072], [130, 319, 0.092], [180, 342, 0.121], [240, 375, 0.148], [268, 392, 0.158], [320, 382, 0.178], [365, 379, 0.190], [386, 385, 0.194], [425, 410, 0.198], [444, 416, 0.199], [460, 421, 0.199], [481, 428, 0.199]]),
  ], 8, 52);
  b.add(blade, silver, { mirror: true, lip: 0.008 });

  // Bronze knee under the blade, with a slotted silver vent.
  const knee = sheet([
    line([[268, 393, 0.158], [320, 383, 0.178], [365, 380, 0.190], [386, 386, 0.194], [425, 411, 0.198], [482, 429, 0.199]]),
    line([[272, 397, 0.162], [324, 402, 0.183], [366, 406, 0.193], [394, 412, 0.198], [430, 426, 0.201], [482, 438, 0.202]]),
    line([[280, 401, 0.162], [330, 420, 0.180], [370, 428, 0.189], [405, 434, 0.196], [440, 441, 0.200], [482, 447, 0.203]]),
  ], 8, 26);
  b.add(knee, bronze, { mirror: true, lip: 0.008 });
  const slot = (inset: number, out: number, look: Surface) =>
    b.add(inlay(knee, (a, t) => [0.42 + t * 0.34 + (a - 0.5) * (0.42 - inset), 0.17 + inset * 0.10 + t * (0.27 - inset * 0.2)], out, 4, 12), look, { mirror: true, lip: 0.003 });
  slot(0, 0.0025, plasticDeep);
  slot(0.22, 0.0050, silver);

  // Black inner tail between the panels and the wheel.
  b.add(sheet([
    line([[108, 306, 0.062], [180, 342, 0.112], [268, 392, 0.148], [330, 432, 0.150]]),
    line([[126, 330, 0.056], [184, 372, 0.090], [252, 408, 0.120], [316, 450, 0.130]]),
    line([[150, 344, 0.040], [196, 384, 0.070], [240, 420, 0.090], [300, 470, 0.100]]),
  ], 6, 14), plasticDeep, { mirror: true });

  // Long seat with one low step.
  const station = (u: number, top: number, bottom: number, w: number): Line =>
    [[u, top, 0], [u, top + 0.5, w * 0.50], [u, top + (bottom - top) * 0.12, w * 0.84], [u, top + (bottom - top) * 0.45, w], [u, bottom, w * 0.95]];
  const seat = sheet([
    station(119, 192, 198, 0.040), station(130, 181, 206, 0.086), station(180, 191, 227, 0.124), station(222, 197, 244, 0.140), station(264, 201, 256, 0.150),
    station(300, 214, 267, 0.156), station(350, 226, 281, 0.162), station(400, 230, 300, 0.160), station(438, 229, 313, 0.146), station(466, 230, 318, 0.124),
    station(484, 240, 315, 0.102), station(501, 262, 306, 0.072), station(511, 286, 292, 0.030),
  ].map(across), 60, 30);
  b.add(seat, leather);
  // Darker side cloth behind the rider's thigh.
  b.add(inlay(seat, (a, t) => [0.10 + t * 0.44, 0.875 + a * 0.115 - 0.055 * (1 - t) * (1 - a)], 0.0014, 4, 22), leatherSide);
  b.add(inlay(seat, (a, t) => [0.10 + t * 0.44, 0.125 - a * 0.115 + 0.055 * (1 - t) * (1 - a)], 0.0014, 4, 22), leatherSide);
  b.add(tube(line([[272, 206, 0.112], [300, 219, 0.120], [336, 229, 0.126], [372, 235, 0.128]]), 0.0022, 14, 5), { ...leather, color: '#7a5a4c' }, { mirror: true });

  // Grab rail: a flat black loop round the back of the seat.
  b.add(tube(line([[228, 240, 0.144], [204, 226, 0.154], [160, 212, 0.156], [116, 199, 0.142], [76, 189, 0.108], [54, 184, 0.058], [49, 183, 0]]), [0.008, 0.015, 0.018, 0.018, 0.017, 0.016, 0.016], 34, 9, 0.6), { ...darkSteel, color: '#2f3038' }, { mirror: true });
  b.add(tube(line([[98, 196, 0.090], [98, 214, 0.070]]), 0.011, 2, 7), plastic, { mirror: true });

  // Tail cap, wide lamp under the rail, amber lights on short stalks.
  b.add(sheet([
    across([[176, 240, 0], [178, 241, 0.060], [182, 247, 0.100]]),
    across([[120, 218, 0], [122, 220, 0.050], [128, 236, 0.084]]),
    across([[62, 211, 0], [66, 214, 0.040], [92, 232, 0.076]]),
    across([[60, 226, 0], [65, 228, 0.044], [92, 240, 0.080]]),
  ], 14, 18), plasticDeep);
  b.add(sheet([
    across([[61, 226, 0], [66, 228, 0.046], [84, 234, 0.076], [108, 240, 0.086]]),
    across([[66, 240, 0], [70, 241, 0.048], [84, 247, 0.080], [102, 247, 0.089]]),
    across([[74, 252, 0], [77, 252, 0.046], [84, 256, 0.076], [94, 254, 0.086]]),
  ], 8, 24), { color: '#5a0d10', kind: Kind.glass, gloss: 0.6 });
  b.add(tube(line([[63, 238, 0], [67, 239, 0.046], [81, 244, 0.079], [106, 243, 0.089]]), [0.013, 0.013, 0.011, 0.004], 20, 8, 1.1), { color: '#ff2a22', kind: Kind.tail, level: 1 }, { mirror: true });
  b.add(sheet([
    across([[74, 253, 0], [78, 254, 0.046], [90, 258, 0.080]]),
    across([[70, 268, 0], [76, 270, 0.044], [96, 282, 0.076]]),
    across([[86, 292, 0], [92, 294, 0.040], [108, 302, 0.066]]),
  ], 8, 14), plasticDeep);
  // Mudguard and plate holder. The plate stays blank.
  b.add(loft([
    { at: at(112, 286, 0), w: 0.060, h: 0.056, n: 3 }, { at: at(104, 322, 0), w: 0.060, h: 0.050, n: 3 }, { at: at(92, 352, 0), w: 0.062, h: 0.042, n: 3.4 },
    { at: at(76, 382, 0), w: 0.066, h: 0.026, n: 4 }, { at: at(56, 416, 0), w: 0.068, h: 0.015, n: 4 }, { at: at(38, 445, 0), w: 0.056, h: 0.007, n: 4 }, { at: at(31, 452, 0), w: 0.030, h: 0.002, n: 4 },
  ], 22, 18, DEPTH), plastic);
  b.add(sheet([
    [at(56, 366, -0.098), at(56, 366, 0), at(56, 366, 0.098)],
    [at(36, 414, -0.098), at(36, 414, 0), at(36, 414, 0.098)],
  ], 2, 4), { color: '#8f8d95', kind: Kind.cloth, gloss: 0.4 }, { lip: 0.004 });
  b.add(tube(line([[82, 334, 0.050], [66, 335, 0.105]]), 0.008, 2, 7), plastic, { mirror: true });
  b.add(loft([{ at: at(72, 335, 0.112), w: 0.010, h: 0.010 }, { at: at(60, 335, 0.112), w: 0.022, h: 0.013 }, { at: at(49, 335, 0.112), w: 0.012, h: 0.008 }], 8, 12), amber, { mirror: true });
}

function buildBody(): BufferGeometry {
  const b = new Builder();
  buildApron(b);
  buildFloor(b);
  buildRear(b);
  // Short smoked screen.
  b.add(sheet([
    across([[782, 176, 0], [776, 175, 0.050], [752, 175, 0.100], [716, 154, 0.134]]),
    across([[752, 138, 0], [747, 138, 0.054], [728, 139, 0.100], [706, 136, 0.128]]),
    across([[719, 99, 0], [716, 99, 0.050], [705, 102, 0.090], [694, 106, 0.112]]),
    across([[690, 63, 0], [689, 65, 0.040], [686, 72, 0.072], [684, 80, 0.090]]),
  ], 18, 24), smoke, { lip: 0.006 });
  b.add(tube(line([[784, 178, 0.004], [776, 177, 0.054], [752, 177, 0.103], [715, 155, 0.137]]), 0.006, 18, 6), plastic, { mirror: true });
  return b.build();
}

/** Everything that turns with the bars, in body space. */
function buildFront(): BufferGeometry {
  const b = new Builder();
  // Fork.
  b.add(tube(line([[801, 500, 0.076], [780, 456, 0.076], [758, 412, 0.074], [720, 336, 0.070]]), [0.020, 0.021, 0.019, 0.017], 10, 12), { ...darkSteel, color: '#26262d' }, { mirror: true });
  // Short beaked mudguard with an orange reflector on each side.
  const guard = (u: number, top: number, side: number, w: number): Line =>
    [[u, top, 0], [u, top + 2, w * 0.45], [u, top + (side - top) * 0.22, w * 0.82], [u, top + (side - top) * 0.6, w], [u, side, w * 0.98]];
  b.add(sheet([
    guard(752, 356, 398, 0.060), guard(776, 344, 410, 0.072), guard(802, 341, 415, 0.077), guard(826, 346, 407, 0.075), guard(850, 357, 401, 0.066), guard(876, 377, 403, 0.044), guard(899, 405, 407, 0.008),
  ].map(across), 26, 24), bronze, { lip: 0.007 });
  b.add(surface((a, t) => {
    const [cx, cy, cu] = at(801, 400, 0.0785);
    return [cx + 0.006 * (1 - a * a), cy + Math.sin(t * 6.2832) * 0.027 * a, cu + Math.cos(t * 6.2832) * 0.027 * a];
  }, 3, 22), { color: '#e0481a', kind: Kind.cloth, gloss: 0.9 }, { mirror: true });
  // Caliper on the left leg.
  b.add(loft([{ at: at(772, 462, -0.062), w: 0.016, h: 0.018, n: 4 }, { at: at(764, 478, -0.062), w: 0.019, h: 0.027, n: 4 }, { at: at(766, 500, -0.062), w: 0.015, h: 0.018, n: 4 }], 6, 12, [1, 0, 0]), darkSteel);

  // Bronze pod round the bar clamp, its neck, and bare bars.
  const pod = (x: number, w: number, h: number) => ({ at: at(620 - Math.abs(x) * 50, 119 - Math.abs(x) * 60, x), w, h, n: 2.3 });
  const half = [pod(0.060, 0.074, 0.070), pod(0.110, 0.056, 0.050), pod(0.140, 0.034, 0.030), pod(0.146, 0.001, 0.001)];
  b.add(loft([...half.map((ring) => ({ ...ring, at: [-ring.at[0], ring.at[1], ring.at[2]] as P3 })).reverse(), pod(0, 0.080, 0.078), ...half], 40, 26), bronze);
  b.add(loft([{ at: at(618, 140, 0), w: 0.074, h: 0.040, n: 3 }, { at: at(609, 162, 0), w: 0.070, h: 0.034, n: 3 }, { at: at(612, 184, 0), w: 0.072, h: 0.034, n: 3 }], 6, 20, DEPTH), bronzeDeep);
  const face = (x: number, along: number, out: number): P3 => {
    const [, y, u] = at(596 - along * 330, 96 + along * 330, x);
    return [x, y + out * 0.72, u - out * 0.70];
  };
  b.add(sheet([0, 0.030, 0.062].map((k) => [-0.074, -0.04, 0, 0.04, 0.074].map((x) => face(x * (1 - k * 3), k - 0.030, 0.016))), 6, 10), plasticDeep, { lip: 0.014 });
  b.add(sheet([-0.022, 0.020].map((k) => [-0.052, 0, 0.052].map((x) => face(x, k, 0.0195))), 2, 4), { color: '#5a6fc8', kind: Kind.dash, level: 0.55 });
  b.add(sheet([-0.012, -0.004].map((k) => [-0.040, 0, 0.016].map((x) => face(x, k, 0.0210))), 1, 3), { color: '#f1efe8', kind: Kind.dash, level: 1.1 });

  b.add(tube(line([[612, 106, 0.090], [604, 104, 0.180], [584, 105, 0.262], [563, 107, 0.330]]), [0.013, 0.0165, 0.0172, 0.0168], 18, 12), rubber, { mirror: true });
  b.add(tube(line([[566, 107, 0.322], [562, 107, 0.334], [557, 107.5, 0.350]]), [0.0175, 0.0200, 0.0120], 8, 14), { ...darkSteel, color: '#565862' }, { mirror: true });
  b.add(loft([{ at: at(606, 108, 0.120), w: 0.030, h: 0.030, n: 3 }, { at: at(594, 110, 0.165), w: 0.050, h: 0.046, n: 3 }, { at: at(590, 109, 0.196), w: 0.040, h: 0.036, n: 3 }, { at: at(590, 108, 0.202), w: 0.004, h: 0.004, n: 3 }], 10, 16), plasticDeep, { mirror: true });
  b.add(tube(line([[617, 112, 0.176], [616, 118, 0.220], [600, 120, 0.280], [584, 122, 0.330]]), [0.007, 0.0075, 0.0065, 0.008], 12, 7, 0.7), steel, { mirror: true });
  b.add(loft([{ at: at(616, 98, 0.136), w: 0.016, h: 0.014, n: 4 }, { at: at(614, 97, 0.176), w: 0.018, h: 0.016, n: 4 }], 2, 12), plastic);

  // Mirrors standing tall on their stalks.
  b.add(tube(line([[607, 92, 0.150], [607, 78, 0.158], [612, 62, 0.182], [618, 46, 0.214]]), [0.011, 0.009, 0.0065, 0.008], 16, 8), plasticDeep, { mirror: true });
  const mirrorHead = (depth: number, scale: number) => {
    const [cx, cy, cu] = at(622, 29, 0.258);
    return surface((a, t) => {
      const c = Math.cos(t * Math.PI * 2);
      const s = Math.sin(t * Math.PI * 2);
      const px = Math.sign(c) * Math.abs(c) ** 0.78 * a * 0.066 * scale;
      const py = Math.sign(s) * Math.abs(s) ** 0.82 * a * 0.046 * scale + px * 0.16;
      return [cx + px, cy + py, cu + depth * Math.sqrt(Math.max(0, 1 - a * a)) + py * 0.20 - px * 0.2];
    }, 8, 26);
  };
  b.add(mirrorHead(0.030, 1), plastic, { mirror: true });
  b.add(mirrorHead(-0.003, 0.92), { color: '#8a8fa0', kind: Kind.glass, gloss: 1.2 }, { mirror: true });
  return b.build();
}

/** The bar across the handlebar: a plain tube along x, centred on itself. */
function buildCrossbar(): BufferGeometry {
  const b = new Builder();
  b.add(tube([[-0.21, 0, 0], [0.21, 0, 0]], BAR_RADIUS, 1, 28), { color: '#b9bcc8', kind: Kind.bar });
  return b.build();
}

/** What holds it: two posts from the handlebar with a ring each, and rubber ends. */
function buildClamps(): BufferGeometry {
  const b = new Builder();
  b.add(tube([[0.112, -0.090, 0.030], [0.128, -0.045, 0.014], [0.130, -0.006, 0.001]], [0.011, 0.0095, 0.010], 8, 10), { ...darkSteel, color: '#2c2c34' }, { mirror: true });
  b.add(tube([[0.116, 0, 0], [0.144, 0, 0]], 0.0165, 1, 16), { ...darkSteel, color: '#3a3b45' }, { mirror: true });
  b.add(tube([[0.196, 0, 0], [0.214, 0, 0], [0.216, 0, 0]], [0.0135, 0.0135, 0.001], 3, 14), rubber, { mirror: true });
  return b.build();
}

/** Phone holder: ring on the bar, ball arm, back plate and four claws. The phone stands in the x-y plane, facing the rider. */
function buildHolder(): BufferGeometry {
  const b = new Builder();
  b.add(sheet([[[-0.024, 0.040, 0.014], [0.024, 0.040, 0.014]], [[-0.028, -0.030, 0.014], [0.028, -0.030, 0.014]]], 2, 4), plastic, { lip: -0.008 });
  for (const y of [-0.052, 0.050]) b.add(loft([[-0.046, 0.010], [-0.044, 0.013], [0, 0.015], [0.044, 0.013], [0.046, 0.010]].map(([x, h]) => ({ at: [x, y, 0.010] as P3, w: h, h: 0.006, n: 4 })), 6, 12), plastic);
  b.add(tube([[0.043, 0.050, 0.010], [0.0445, 0.050, -0.006], [0.036, 0.050, -0.0085]], [0.0075, 0.0070, 0.0060], 6, 8), { ...plastic, color: '#b3261f' }, { mirror: true });
  b.add(tube([[0.043, -0.052, 0.010], [0.0445, -0.052, -0.006], [0.036, -0.052, -0.0085]], [0.0075, 0.0070, 0.0060], 6, 8), { ...plastic, color: '#b3261f' }, { mirror: true });
  b.add(tube([[0, -0.010, 0.016], [0, -0.052, 0.024], [0, -0.092, 0.004]], [0.014, 0.010, 0.013], 6, 10), darkSteel);
  return b.build();
}

/** The phone itself: dark glass that shows the time. The shader draws the digits in this model's own x and y. */
function buildPhone(): BufferGeometry {
  const b = new Builder();
  const slab = (x: number, y: number, look: Surface, u: number, r: number, lip: number) =>
    b.add(surface((a, t) => {
      const c = Math.cos(t * 6.2832);
      const v = Math.sin(t * 6.2832);
      return [Math.sign(c) * Math.abs(c) ** r * x * a, Math.sign(v) * Math.abs(v) ** r * y * a, u];
    }, 4, 48), look, { lip });
  slab(0.0375, 0.0785, { color: '#0c0c11', kind: Kind.cloth, gloss: 0.8 }, 0.002, 0.22, 0);
  slab(0.0365, 0.0775, { color: '#1b1b22', kind: Kind.cloth, gloss: 0.8 }, 0.009, 0.22, 0);
  slab(0.0342, 0.0745, { color: '#ffffff', kind: Kind.phone }, 0.0008, 0.18, 0);
  return b.build();
}

/** Swing-arm engine, belt case, shocks and the stubby muffler. */
function buildEngine(): BufferGeometry {
  const b = new Builder();
  b.add(loft([
    { at: [0, 0.32, -0.12], w: 0.080, h: 0.070, n: 3 }, { at: [0, 0.32, -0.26], w: 0.112, h: 0.100, n: 3.4 },
    { at: [0, 0.32, -0.38], w: 0.100, h: 0.090, n: 3 }, { at: [0, 0.31, -0.46], w: 0.060, h: 0.060, n: 3 },
  ], 10, 18), { ...darkSteel, level: 0.7 });
  // Belt case on the left: one long rounded cover from crank to axle.
  b.add(loft([
    { at: [-0.125, 0.292, -0.185], w: 0.020, h: 0.040, n: 2.4 }, { at: [-0.140, 0.292, -0.230], w: 0.038, h: 0.080, n: 2.8 }, { at: [-0.142, 0.288, -0.330], w: 0.040, h: 0.084, n: 3 },
    { at: [-0.140, 0.268, -0.480], w: 0.036, h: 0.070, n: 3 }, { at: [-0.138, 0.240, -0.640], w: 0.036, h: 0.078, n: 2.8 }, { at: [-0.130, 0.235, -0.735], w: 0.018, h: 0.040, n: 2.2 },
  ], 22, 18), { color: '#33323a', kind: Kind.paint, gloss: 0.6 });
  const cover = (y: number, u: number, r: number) =>
    b.add(surface((a, t) => [-0.178 - 0.012 * (1 - a * a), y + Math.sin(t * Math.PI * 2) * r * a, u + Math.cos(t * Math.PI * 2) * r * a], 3, 22), { color: '#5a5b66', kind: Kind.metal, gloss: 1 });
  cover(0.292, -0.275, 0.060);
  cover(0.240, -0.640, 0.046);
  b.add(loft([
    { at: [-0.128, 0.385, -0.330], w: 0.030, h: 0.030, n: 3 }, { at: [-0.138, 0.392, -0.400], w: 0.040, h: 0.046, n: 3.4 },
    { at: [-0.138, 0.376, -0.560], w: 0.040, h: 0.048, n: 3.4 }, { at: [-0.128, 0.368, -0.620], w: 0.026, h: 0.030, n: 3 },
  ], 12, 16), plastic);
  for (const side of [-1, 1]) {
    b.add(tube([[side * 0.122, 0.270, -0.690], [side * 0.128, 0.410, -0.640], [side * 0.120, 0.560, -0.590]], [0.012, 0.012, 0.014], 6, 10), darkSteel);
    const coil: P3[] = Array.from({ length: 41 }, (_, i) => {
      const k = i / 40;
      const a = k * Math.PI * 12;
      return [side * (0.126 + 0.004 * k) + Math.cos(a) * 0.024, 0.32 + 0.20 * k, -0.674 + 0.066 * k + Math.sin(a) * 0.024];
    });
    b.add(tube(coil, 0.0048, 80, 5), { ...darkSteel, color: '#5b5c66' });
  }
  // Header pipe, black can with a kicked-up top line, silver heat shield at the end.
  b.add(tube(line([[404, 492, 0.060], [372, 503, 0.120], [336, 518, 0.158], [306, 512, 0.170], [280, 498, 0.176]]), [0.016, 0.017, 0.018, 0.018, 0.022], 16, 10), { ...darkSteel, color: '#2c2c33' });
  const ring = (u: number, top: number, bottom: number, w: number, n = 4.5, x = 0.186) => ({ at: at(u, (top + bottom) / 2, x), w, h: (bottom - top) / 948, n });
  b.add(loft([
    ring(298, 500, 508, 0.014, 3, 0.174), ring(280, 480, 510, 0.034, 3.4, 0.178), ring(256, 452, 512, 0.046), ring(236, 434, 512, 0.050), ring(200, 430, 512, 0.052),
    ring(160, 410, 512, 0.053), ring(128, 406, 512, 0.053), ring(98, 420, 511, 0.050), ring(88, 426, 500, 0.044),
  ], 34, 26), { color: '#232329', kind: Kind.paint, gloss: 0.7 });
  // Two pressed ribs run down the can.
  b.add(tube(line([[96, 446, 0.238], [150, 462, 0.241], [186, 474, 0.240], [200, 466, 0.239]]), 0.0030, 18, 5), { color: '#4a4a53', kind: Kind.paint, gloss: 0.8 });
  b.add(tube(line([[100, 434, 0.236], [150, 450, 0.240], [198, 466, 0.239]]), 0.0026, 14, 5), { color: '#4a4a53', kind: Kind.paint, gloss: 0.8 });
  b.add(loft([ring(96, 419, 486, 0.056, 4), ring(84, 426, 484, 0.056, 4), ring(74, 433, 474, 0.050, 4), ring(70, 438, 468, 0.040, 3.6)], 10, 24), { ...silver, color: '#8d9098' });
  b.add(sheet([
    [at(150, 405, 0.140), at(150, 403, 0.186), at(150, 405, 0.232)], [at(122, 405, 0.138), at(122, 403, 0.186), at(122, 408, 0.238)], [at(92, 420, 0.136), at(92, 418, 0.186), at(92, 424, 0.240)],
  ], 8, 10), { ...silver, color: '#a5a8af' }, { lip: 0.008 });
  b.add(surface((a, t) => {
    const [cx, cy, cu] = at(69.4, 453, 0.186);
    return [cx + Math.cos(t * 6.2832) * 0.019 * a, cy + Math.sin(t * 6.2832) * 0.019 * a, cu];
  }, 1, 14), { color: '#050508', kind: Kind.cloth, gloss: 0.36 });
  const bolt = (u: number, y: number) => b.add(surface((a, t) => {
    const [cx, cy, cu] = at(u, y, 0.242);
    return [cx + 0.004 * (1 - a), cy + Math.sin(t * 6.2832) * 0.013 * a, cu + Math.cos(t * 6.2832) * 0.013 * a];
  }, 2, 12), darkSteel);
  bolt(217, 465);
  bolt(130, 478);
  // Hugger over the rear tyre.
  b.add(surface((a, t) => {
    const angle = 0.55 + a * 1.75;
    const x = (t * 2 - 1) * 0.070;
    const r = 0.250 - Math.abs(t * 2 - 1) ** 3 * 0.03;
    return [x, REAR_AXLE[1] + Math.sin(angle) * r, REAR_AXLE[2] + Math.cos(angle) * r];
  }, 16, 8), plasticDeep, { lip: 0.006 });
  return b.build();
}

/** Centred on its axle so it can spin. */
function buildWheel(width: number, radius: number, disc: number): BufferGeometry {
  const b = new Builder();
  const o: P3 = [0, 0, 0];
  const rim = 0.160;
  const half: [number, number][] = [
    [width * 0.36, rim - 0.002], [width * 0.48, rim + 0.012], [width * 0.52, radius - 0.036], [width * 0.44, radius - 0.014], [width * 0.22, radius - 0.002], [0, radius],
  ];
  const tyre: [number, number][] = [...half, ...half.slice(0, -1).reverse().map(([x, r]): [number, number] => [-x, r])];
  b.add(wheelLathe(tyre, 26, 60, o), rubber, { closed: true });
  // Tread cuts read as short ink ticks around the crown.
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const on = (x: number, da: number, r: number): P3 => [side * x, Math.sin(a + da) * r, Math.cos(a + da) * r];
      b.add(tube([on(width * 0.10, 0, radius), on(width * 0.26, 0.10, radius - 0.003), on(width * 0.42, 0.13, radius - 0.013)], 0.0022, 4, 4), { color: '#08080b', kind: Kind.cloth, gloss: 0.36 });
    }
  }
  const lip: [number, number][] = [[width * 0.20, 0.127], [width * 0.33, 0.133], [width * 0.36, 0.146], [width * 0.40, 0.156], [width * 0.37, 0.162]];
  b.add(wheelLathe(lip, 10, 54, o), alloy, { closed: true, mirror: true });
  b.add(wheelLathe([[width * 0.21, 0.128], [width * 0.10, 0.124], [-width * 0.10, 0.124], [-width * 0.21, 0.128]], 6, 48, o), { ...alloy, color: '#4a3a2b' }, { closed: true });
  b.add(wheelLathe([[width * 0.44, 0.001], [width * 0.44, 0.018], [width * 0.36, 0.034], [0, 0.044], [-width * 0.36, 0.034], [-width * 0.44, 0.018], [-width * 0.44, 0.001]], 14, 24, o), { ...alloy, color: '#5d4935' }, { closed: true });
  // Five plain spokes that spread at the rim.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const on = (r: number): P3 => [0, Math.sin(a) * r, Math.cos(a) * r];
    b.add(loft([
      { at: on(0.026), w: 0.026, h: width * 0.24, n: 4 }, { at: on(0.056), w: 0.018, h: width * 0.22, n: 4 }, { at: on(0.100), w: 0.0165, h: width * 0.20, n: 4 }, { at: on(0.130), w: 0.024, h: width * 0.20, n: 4 },
    ], 10, 14, [1, 0, 0]), alloy);
  }
  if (disc > 0) {
    b.add(wheelLathe([[-width * 0.52, disc * 0.60], [-width * 0.56, disc * 0.68], [-width * 0.56, disc], [-width * 0.50, disc]], 5, 40, o), { ...steel, color: '#7b7f8a' }, { closed: true });
  }
  return b.build();
}

export async function createBike(shared: Uniforms, breathe: () => Promise<void>) {
  const material = celMaterial(shared, { hero: true, ink: 1, haze: 0.0009 });
  const root = new Group();
  const geometries: BufferGeometry[] = [];
  const mesh = (geometry: BufferGeometry, parent: Group) => {
    geometries.push(geometry);
    const m = new Mesh(geometry, material);
    m.frustumCulled = false;
    parent.add(m);
    return m;
  };
  /** Sprung mass: dips and squats on the suspension. */
  const chassis = new Group();
  root.add(chassis);
  mesh(buildBody(), chassis);
  await breathe();
  mesh(buildEngine(), root);
  await breathe();

  // Steering: rotate about the raked axis through the pivot.
  const rake = new Group();
  rake.position.set(0, STEER_PIVOT[1], -STEER_PIVOT[2]);
  rake.rotation.x = RAKE;
  const steer = new Group();
  rake.add(steer);
  const unrake = new Group();
  unrake.rotation.x = -RAKE;
  steer.add(unrake);
  const front = new Group();
  front.position.set(0, -STEER_PIVOT[1], STEER_PIVOT[2]);
  unrake.add(front);
  root.add(rake);
  mesh(buildFront(), front);
  await breathe();
  const frontWheel = mesh(buildWheel(0.092, 0.232, 0.094), front);
  frontWheel.position.set(0, FRONT_AXLE[1], -FRONT_AXLE[2]);
  const crossbar = mesh(buildCrossbar(), front);
  crossbar.position.copy(BAR);
  await breathe();
  const clamps = mesh(buildClamps(), front);
  clamps.position.copy(BAR);
  const phone = new Group();
  phone.rotation.x = -0.52;
  front.add(phone);
  mesh(buildHolder(), phone);
  await breathe();
  mesh(buildPhone(), phone);
  const rearWheel = mesh(buildWheel(0.104, 0.232, 0), root);
  rearWheel.position.set(0, REAR_AXLE[1], -REAR_AXLE[2]);

  return {
    root,
    chassis,
    steer,
    front,
    frontWheel,
    rearWheel,
    material,
    /** 0 as he rides, 1 when only the bar is left: it reaches from edge to edge, the rest gets out of its way. */
    clear(k: number, aspect: number) {
      crossbar.scale.x = 1 + k * (1.4 + aspect * 0.9);
      // What holds it slides off along it.
      clamps.scale.x = 1 + k * (3 + aspect * 2.6);
      const up = k * k;
      phone.position.set(BAR.x, BAR.y + 0.098 + up * 0.52, BAR.z - 0.034 - up * 0.10);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      material.dispose();
    },
  };
}

export type Bike = Awaited<ReturnType<typeof createBike>>;

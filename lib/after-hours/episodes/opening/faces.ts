import { ROB } from './rob';

// Five faces, cut from paper. They share one ruler: a hundred units from eye to
// eye, both pupils on the line y = 0, so any band of one fits any band of another.
// Every sheet lies `z` above the board; brighter ones usually lie higher.

export type Tone = 'ink' | 'coal' | 'shade' | 'paper' | 'glow';

export interface Sheet {
  tone: Tone;
  z: number;
  /** Outline, "x y x y …". A point followed by `!` stays a sharp corner while the others are rounded. */
  path: string;
  round?: boolean;
  /** `half`: the right half of a symmetrical shape. `pair`: the shape and its mirror image. */
  mirror?: 'half' | 'pair';
  holes?: string[];
  /** This is the piece that may turn red. */
  red?: boolean;
}

export interface Face {
  name: 'rob' | 'coder' | 'warrior' | 'rider' | 'lifter';
  board: Tone;
  sheets: Sheet[];
}

const box = (x0: number, y0: number, x1: number, y1: number) => `${x0} ${y0} ${x1} ${y0} ${x1} ${y1} ${x0} ${y1}`;

/** What the screen shows, mirrored in both lenses. Kept clear of the pupils. */
const CODE_LINES: [number, number, number][] = [[20, 26, 34], [40, 26, 66], [24, 18, 44], [50, 18, 58], [64, 18, 84], [24, 10, 34], [22, -12, 32], [70, -12, 82], [22, -20, 52], [58, -20, 72], [28, -28, 46], [52, -28, 74]];

const teeth = (from: number, to: number, count: number, top: number, bottom: number) =>
  Array.from({ length: count }, (_, i) => {
    const step = (to - from) / count;
    return box(from + step * i + 0.9, bottom, from + step * (i + 1) - 0.9, top);
  });

export const FACES: Face[] = [
  { name: 'rob', board: 'paper', sheets: ROB },

  {
    name: 'coder',
    board: 'ink',
    sheets: [
      { tone: 'coal', z: 2, path: '-104 20 -116 74 -106 122 -90 116 -88 152 -58 142 -44 176 -12 158 14 184 34 158 66 168 76 138 104 134 102 106 118 82 106 20 60 -20 -60 -20' },
      { tone: 'coal', z: 2, mirror: 'half', path: '0 -140 48 -146 54 -186 0 -190' },
      { tone: 'coal', z: 7, mirror: 'pair', path: '40 -178 70 -164 128 -190 190 -230 20 -230 34 -204' },
      { tone: 'shade', z: 4, mirror: 'pair', round: true, path: '94 20 110 26 118 4 112 -30 98 -46 92 -40' },
      { tone: 'shade', z: 6, mirror: 'half', round: true, path: '0 122! 60 114 94 84 101 30 99 -34 90 -92 66 -140 34 -168 0 -174!' },
      { tone: 'ink', z: 9, path: '-104 34 -98 60 -86 84 -78 64 -62 96 -46 72 -28 104 -8 76 14 108 30 78 52 98 66 70 84 88 92 58 104 34 116 90 98 130 60 150 0 158 -60 148 -100 128 -118 84' },
      { tone: 'coal', z: 13, path: '-92 96 -70 128 -30 146 -46 128 -66 108 -78 86' },
      { tone: 'coal', z: 13, path: '-18 118 14 150 58 142 90 116 56 126 24 128 0 100' },
      { tone: 'paper', z: 10, mirror: 'pair', path: '26 -40 86 -42 94 -34 88 -62 66 -84 42 -76 28 -58' },
      { tone: 'paper', z: 12, path: '-7 30 7 30 8 -28 17 -54 9 -66 -9 -66 -17 -54 -8 -28' },
      { tone: 'ink', z: 13, mirror: 'pair', path: '6 -62 18 -56 20 -62 9 -69' },
      { tone: 'paper', z: 10, path: '-54 62 0 70 56 64 40 50 -38 50' },
      { tone: 'ink', z: 13, path: '-90 50 -58 60 -20 52 -20 44 -58 50 -90 41' },
      { tone: 'ink', z: 13, path: '20 56 58 70 92 56 91 48 58 60 21 47' },
      { tone: 'glow', z: 13, mirror: 'pair', path: '15 32 89 34 92 24 88 -28 78 -35 24 -33 15 -24' },
      ...CODE_LINES.map(([x0, y, x1], i): Sheet => ({ tone: i % 5 === 2 ? 'ink' : 'shade', z: 14, mirror: 'pair', path: box(x0, y, x1, y - 3.4), red: i === 4 })),
      { tone: 'ink', z: 19, mirror: 'pair', path: '7 38 90 41 100 30 96 -32 82 -43 20 -41 7 -28', holes: ['17 29 87 31 90 23 86 -26 77 -33 26 -31 17 -23'] },
      { tone: 'ink', z: 18, path: box(-10, 8, 10, 18) },
      { tone: 'ink', z: 18, mirror: 'pair', path: '97 26 112 22 112 12 97 14' },
      { tone: 'ink', z: 10, path: '-30 -101 -4 -107 26 -101 46 -86 49 -92 32 -110 0 -118 -26 -111' },
      { tone: 'paper', z: 10, path: '-18 -122 16 -123 8 -132 -10 -131' },
      { tone: 'paper', z: 9, mirror: 'half', path: '0 -146 22 -146 14 -164 0 -168' },
    ],
  },

  {
    name: 'warrior',
    board: 'paper',
    sheets: [
      { tone: 'ink', z: 4, path: '-60 168 0 182 58 170 98 138 118 86 152 66 126 52 124 10 168 -18 130 -28 134 -80 190 -120 146 -124 156 -168 214 -224 -160 -224 -128 -150 -168 -138 -132 -104 -126 -30 -152 -12 -122 10 -118 84 -98 136' },
      { tone: 'shade', z: 7, mirror: 'half', path: '0 -140 56 -138 78 -200 120 -230 0 -230' },
      { tone: 'ink', z: 9, mirror: 'pair', path: '16 -168 30 -166 50 -230 36 -230' },
      { tone: 'paper', z: 9, mirror: 'half', round: true, path: '0 116! 60 110 90 78 98 20 95 -38 84 -94 60 -140 28 -168 0 -172!' },
      { tone: 'shade', z: 11, mirror: 'pair', path: '98 40 96 -38 84 -94 60 -140 26 -168 44 -132 66 -98 76 -48 86 -4' },
      { tone: 'ink', z: 13, path: '-98 118 -60 138 0 144 60 138 98 118 100 92 60 104 0 108 -60 104 -100 92' },
      { tone: 'coal', z: 16, path: '-80 124 -40 140 -8 142 -44 128 -70 112' },
      { tone: 'coal', z: 16, path: '10 120 44 136 84 118 50 124 22 112' },
      { tone: 'ink', z: 18, red: true, path: '-103 100 0 110 103 100 106 62 0 70 -106 62' },
      { tone: 'ink', z: 12, red: true, path: '96 98 148 112 214 92 300 112 262 86 296 74 214 66 150 80 98 64' },
      ...[-78, -52, -26, 0, 26, 52, 78].map((x): Sheet => ({ tone: 'paper', z: 21, path: `${x} ${98 - Math.abs(x) * 0.09} ${x + 9} ${87 - Math.abs(x) * 0.09} ${x} ${76 - Math.abs(x) * 0.09} ${x - 9} ${87 - Math.abs(x) * 0.09}` })),
      { tone: 'shade', z: 11, mirror: 'pair', path: '10 20 30 30 64 40 92 34 90 4 78 -14 50 -20 22 -12' },
      { tone: 'glow', z: 12, mirror: 'pair', path: '20 -1 36 8 62 10 86 0 72 -10 48 -13 30 -9' },
      { tone: 'ink', z: 15, mirror: 'pair', path: '8 14 24 31 60 47 98 42 92 32 62 33 32 17 14 2' },
      { tone: 'ink', z: 14, mirror: 'pair', path: '14 -4 34 13 62 16 92 3 86 -2 62 9 36 6' },
      { tone: 'ink', z: 13, mirror: 'pair', path: '26 -9 48 -14 76 -10 74 -14 48 -19 28 -13' },
      { tone: 'ink', z: 11, mirror: 'pair', path: '32 -40 41 -26 50 -40 59 -26 68 -40 77 -26 86 -40 85 -48 34 -48' },
      { tone: 'ink', z: 11, mirror: 'pair', path: '37 -53 84 -53 83 -58 39 -58' },
      { tone: 'ink', z: 11, mirror: 'pair', path: '41 -63 48 -72 55 -63 62 -72 69 -63 76 -72 81 -63' },
      { tone: 'shade', z: 12, path: '2 24 9 6 12 -30 26 -54 22 -66 4 -70' },
      { tone: 'glow', z: 13, path: '-5 22 3 22 5 -40 2 -60 -7 -60 -4 -30' },
      { tone: 'ink', z: 13, mirror: 'pair', path: '5 -64 20 -57 24 -63 9 -71' },
      { tone: 'ink', z: 12, mirror: 'half', path: '0 -80 28 -78 46 -92 44 -118 28 -132 0 -134' },
      ...teeth(-36, 36, 6, -84, -98).map((path): Sheet => ({ tone: 'glow', z: 14, path })),
      ...teeth(-30, 30, 6, -112, -126).map((path): Sheet => ({ tone: 'glow', z: 14, path })),
      { tone: 'glow', z: 24, path: '-128 -91 120 -91 200 -84 262 -100 210 -110 120 -106 -128 -106' },
      { tone: 'shade', z: 25, path: '-128 -99 120 -99 262 -100 210 -110 120 -106 -128 -106' },
      { tone: 'ink', z: 28, path: '-128 -84 -120 -84 -120 -114 -128 -114' },
      { tone: 'coal', z: 27, path: '-214 -92 -128 -91 -128 -106 -214 -107 -236 -90 -228 -114' },
      { tone: 'ink', z: 12, mirror: 'half', path: '0 -142 14 -144 10 -166 0 -186' },
    ],
  },

  {
    name: 'rider',
    board: 'paper',
    sheets: [
      { tone: 'ink', z: 3, mirror: 'half', path: '0 -150 70 -150 96 -186 190 -226 0 -226' },
      { tone: 'coal', z: 4, mirror: 'half', round: true, path: '0 80! 80 76 112 40 112 -40 80 -70 0 -74!' },
      { tone: 'paper', z: 7, mirror: 'half', round: true, path: '0 26! 30 34 66 34 94 20 96 2 82 -18 46 -26 18 -22 0 -16!' },
      { tone: 'shade', z: 8, mirror: 'pair', path: '100 26 78 34 88 10 82 -18 100 -10' },
      { tone: 'glow', z: 9, mirror: 'pair', path: '18 -2 36 9 62 10 84 0 68 -10 44 -12 28 -9' },
      { tone: 'ink', z: 11, mirror: 'pair', path: '12 -4 34 13 64 14 92 1 84 -2 62 8 38 7' },
      { tone: 'ink', z: 11, mirror: 'pair', path: '14 22 34 32 66 36 92 26 90 19 64 28 36 24 16 14' },
      { tone: 'shade', z: 9, path: '-4 24 6 24 9 -16 -7 -16' },
      {
        tone: 'ink', z: 12, mirror: 'half', round: true, path: '0 178! 52 172 94 150 120 112 131 60 133 0 129 -62 116 -120 90 -162 52 -186 0 -192!',
        holes: ['-60 54 -96 44 -108 18 -106 -20 -90 -42 -50 -52 0 -54 50 -52 90 -42 106 -20 108 18 96 44 60 54 0 57'],
      },
      { tone: 'coal', z: 22, mirror: 'half', round: true, path: '0 -50! 52 -48 98 -38 128 -14! 126 -66 112 -122 86 -160 50 -182 0 -188!' },
      { tone: 'ink', z: 26, mirror: 'half', path: '0 -62 46 -60 88 -50 82 -74 44 -86 0 -88' },
      { tone: 'shade', z: 28, mirror: 'half', path: '0 -68 40 -66 72 -58 70 -63 40 -71 0 -73' },
      { tone: 'ink', z: 26, mirror: 'half', path: '0 -104 26 -104 20 -122 0 -122' },
      { tone: 'ink', z: 26, mirror: 'pair', path: '42 -100 86 -88 82 -102 48 -116' },
      { tone: 'ink', z: 26, mirror: 'half', path: '0 -146 24 -146 16 -158 0 -160' },
      { tone: 'paper', z: 26, path: '-120 -34 -112 -32 -106 -84 -90 -132 -98 -132 -114 -88' },
      { tone: 'coal', z: 24, mirror: 'half', round: true, path: '0 108! 66 104 112 84 134 34! 120 40 100 60 60 70 0 73!' },
      { tone: 'glow', z: 28, path: '-104 82 -62 98 -20 101 -28 92 -64 88 -98 72' },
      { tone: 'shade', z: 28, red: true, path: '16 100 74 94 108 74 104 68 70 84 14 90' },
      { tone: 'shade', z: 26, mirror: 'pair', round: true, path: '118 22 130 22 134 10 130 -2 118 -2 114 10' },
      { tone: 'coal', z: 15, mirror: 'half', path: '0 172 12 171 16 122 0 122' },
      { tone: 'paper', z: 15, path: '-96 122 -78 146 -44 162 -52 154 -76 136 -88 116' },
      { tone: 'shade', z: 15, path: '-36 165 -22 168 -26 161' },
    ],
  },

  {
    name: 'lifter',
    board: 'ink',
    sheets: [
      { tone: 'shade', z: 2, mirror: 'pair', path: '118 134 166 134 186 60 214 -20 246 -90 270 -230 132 -230 150 -150 146 -80 130 -10 120 60' },
      { tone: 'paper', z: 4, mirror: 'pair', path: '124 118 150 118 164 60 178 0 196 -60 176 -70 156 -20 136 40' },
      { tone: 'ink', z: 6, mirror: 'pair', path: '166 40 172 38 184 -20 206 -76 200 -80 176 -24' },
      { tone: 'shade', z: 3, mirror: 'half', path: '0 -130 66 -130 84 -180 130 -230 0 -230' },
      { tone: 'paper', z: 5, path: '-52 -150 -20 -168 -22 -230 -76 -230 -62 -190' },
      { tone: 'ink', z: 6, mirror: 'pair', path: '10 -170 22 -166 40 -230 26 -230' },
      { tone: 'ink', z: 6, mirror: 'pair', path: '50 -150 58 -152 76 -230 66 -230' },
      { tone: 'shade', z: 4, mirror: 'pair', round: true, path: '98 18 116 24 124 0 116 -34 102 -48 94 -40' },
      { tone: 'paper', z: 8, mirror: 'half', round: true, path: '0 120! 58 114 94 86 107 30 109 -34 103 -88 82 -138 44 -168 0 -174!' },
      { tone: 'shade', z: 10, mirror: 'pair', path: '107 40 109 -34 103 -88 82 -138 40 -169 62 -134 86 -96 92 -40 96 10' },
      { tone: 'ink', z: 11, path: '-106 54 -100 74 -90 62 -78 92 -64 74 -44 100 -26 82 -4 104 18 84 38 102 56 78 74 94 86 66 98 78 106 54 112 96 92 134 48 154 0 160 -48 154 -92 134 -112 96' },
      { tone: 'coal', z: 14, path: '-90 112 -56 140 -10 150 -40 134 -64 114 -74 98' },
      { tone: 'coal', z: 14, path: '6 116 34 144 78 126 50 128 24 108' },
      { tone: 'ink', z: 10, path: '-50 62 -20 57 0 60 20 57 50 62 20 53 0 56 -20 53' },
      { tone: 'ink', z: 10, path: '-40 49 -16 45 0 47 16 45 40 49 16 41 0 43 -16 41' },
      { tone: 'shade', z: 11, path: '62 70 70 62 66 56 78 44 72 42 60 56 63 62 56 68' },
      { tone: 'shade', z: 10, mirror: 'pair', path: '8 14 26 22 60 26 92 18 96 -4 78 -20 46 -22 18 -14' },
      { tone: 'glow', z: 11, mirror: 'pair', path: '24 -1 40 7 60 8 80 0 64 -8 44 -9' },
      { tone: 'ink', z: 14, mirror: 'pair', path: '5 2 18 24 54 34 94 24 92 14 58 21 28 12 12 -4' },
      { tone: 'ink', z: 13, mirror: 'pair', path: '16 -4 38 10 62 12 88 1 100 6 90 -5 62 6 40 4' },
      { tone: 'ink', z: 12, mirror: 'pair', path: '24 -8 46 -12 72 -10 90 -16 72 -17 46 -18 26 -14' },
      { tone: 'ink', z: 11, mirror: 'pair', path: '36 -26 58 -28 78 -34 58 -33 38 -31' },
      { tone: 'ink', z: 11, path: '-3 18 -1 6 -5 6' },
      { tone: 'ink', z: 11, path: '3 18 5 6 1 6' },
      { tone: 'shade', z: 12, path: '4 6 12 -28 32 -52 28 -66 4 -70' },
      { tone: 'ink', z: 13, mirror: 'pair', path: '6 -62 20 -54 30 -62 24 -68 10 -70' },
      { tone: 'ink', z: 11, mirror: 'pair', path: '32 -58 60 -76 78 -106 78 -134 72 -112 56 -84 34 -66' },
      { tone: 'ink', z: 12, mirror: 'half', path: '0 -84 44 -80 63 -92 62 -122 44 -138 0 -141' },
      ...teeth(-54, 54, 8, -88, -110).map((path): Sheet => ({ tone: 'glow', z: 15, path })),
      ...teeth(-48, 48, 7, -113, -133).map((path): Sheet => ({ tone: 'glow', z: 15, path })),
      { tone: 'ink', z: 11, path: '-20 -150 0 -147 20 -150 0 -154' },
      { tone: 'glow', z: 16, round: true, path: '-86 40! -80 24 -84 16 -92 18 -93 26' },
      { tone: 'glow', z: 16, round: true, path: '92 -44! 98 -58 94 -67 86 -65 86 -56' },
      { tone: 'glow', z: 16, round: true, path: '-74 -104! -69 -117 -73 -124 -80 -122 -80 -114' },
      { tone: 'shade', z: 18, red: true, path: '-340 170 340 170 340 146 -340 146' },
      { tone: 'glow', z: 20, path: '-340 165 340 165 340 160 -340 160' },
      ...[116, 131, 146, 161].map((x, i): Sheet => ({ tone: i % 2 ? 'paper' : 'glow', z: 26, mirror: 'pair', round: true, path: `${x - 7} 176! ${x + 7} 176! ${x + 7.5} 150 ${x + 5} 128 ${x - 5} 128 ${x - 7.5} 150` })),
      { tone: 'paper', z: 30, mirror: 'pair', round: true, path: '108 138 128 142 146 134 144 122 124 120 108 126' },
    ],
  },
];

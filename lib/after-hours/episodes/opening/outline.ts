import type { Sheet } from './faces';

export type Point = [number, number];

/** Cuts corners, except the ones marked with `!`. */
function soften(points: Point[], fixed: boolean[], times: number): Point[] {
  let line = points.map((at, i) => ({ at, fixed: fixed[i] }));
  for (let pass = 0; pass < times; pass++) {
    line = line.flatMap((point, i) => {
      if (point.fixed) return [point];
      const near = (other: Point): Point => [point.at[0] * 0.75 + other[0] * 0.25, point.at[1] * 0.75 + other[1] * 0.25];
      const [before, after] = [line[(i + line.length - 1) % line.length], line[(i + 1) % line.length]];
      return [{ at: near(before.at), fixed: false }, { at: near(after.at), fixed: false }];
    });
  }
  return line.map(({ at }) => at);
}

function read(path: string) {
  const numbers = path.split(' ');
  const points: Point[] = [];
  const fixed: boolean[] = [];
  for (let i = 0; i < numbers.length; i += 2) {
    points.push([parseFloat(numbers[i]), parseFloat(numbers[i + 1])]);
    fixed.push(numbers[i + 1].endsWith('!'));
  }
  return { points, fixed };
}

const flip = (points: Point[]) => points.map(([x, y]): Point => [-x, y]).reverse();

/** The finished outlines of a sheet: one, or two when it comes as a pair. */
export function outlines({ path, round, mirror, holes = [] }: Sheet): { outer: Point[]; holes: Point[][] }[] {
  let { points, fixed } = read(path);
  if (mirror === 'half') {
    const other = points.map((point, i) => ({ point, fixed: fixed[i] })).filter(({ point }) => point[0] !== 0).reverse();
    points = [...points, ...other.map(({ point: [x, y] }): Point => [-x, y])];
    fixed = [...fixed, ...other.map((entry) => entry.fixed)];
  }
  const outer = round ? soften(points, fixed, 3) : points;
  const inner = holes.map((hole) => {
    const cut = read(hole);
    return round ? soften(cut.points, cut.fixed, 3) : cut.points;
  });
  const one = { outer, holes: inner };
  return mirror === 'pair' ? [one, { outer: flip(outer), holes: inner.map(flip) }] : [one];
}

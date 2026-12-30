import { Builder, Kind, tube, type P3, type Surface } from './mesh';
import { COAST, LANDFILL, TERRACES } from './route';
import { cloth, shine } from './town';

const pearl = cloth('#ebe8de', 0.2, 1.4);
const blue = shine('#53baff', 1.1);
const warm = shine('#ffcd89', 1.8);
const glass = { color: '#1c4068', kind: Kind.glass, gloss: 0.8 };

/** A big round building by the water: terraces, a tower and a tilted cube of light. No name on it. */
export function buildTerraces() {
  const b = new Builder();
  // Reclaimed land. Only the land follows the bend. The building has a rigid footprint.
  b.along(COAST, () => {
    const rows = Array.from({ length: 71 }, (_, i) => LANDFILL - 70 + i * 14);
    b.add(rows.map((u) => [[-44, -0.25, u], [420, -0.25, u]]), cloth('#45495b'));
    b.add(rows.map((u) => [[-44, -3, u], [-44, -0.25, u]]), pearl);
    for (let i = 0; i < 65; i++) {
      const s = LANDFILL + i * 12;
      for (const x of [-15, 16]) {
        if (x > 0 && Math.abs(s - TERRACES) < 60) continue;
        b.box(x, x + 0.12, -0.25, 4, s, s + 0.12, cloth('#364555'));
        b.box(x - 0.15, x + 0.27, 4, 4.2, s - 0.3, s + 0.3, warm);
      }
    }
  });

  const [x, , z] = COAST.spot(TERRACES, 196);
  b.place([x, 0, -z], COAST.heading(TERRACES), () => {
    const ring = (r: number, y: number, h: number, look: Surface, lip = 0) => {
      b.add(Array.from({ length: 97 }, (_, i) => {
        const a = i * Math.PI / 48;
        return [[-r * Math.cos(a), y, r * Math.sin(a)], [-(r + lip) * Math.cos(a), y + h, (r + lip) * Math.sin(a)]];
      }), look);
    };
    for (let floor = 0; floor < 4; floor++) {
      const y = floor * 6;
      const r = 116 + floor * 2;
      ring(r, y - 0.3, 6.3, glass);
      ring(r + 0.2, y + 3.5, 2.5, pearl, 2);
      ring(r + 0.4, y + 3.35, 0.32, floor === 0 ? warm : blue);
      for (let i = -28; i <= 28; i++) {
        b.place([0, 0, 0], i * Math.PI / 48, () => {
          b.box(-r - 0.3, -r + 0.5, y, y + 3.5, -0.18, 0.18, pearl);
          if ((i + floor) % 3) b.box(-r - 0.05, -r + 0.2, y + 0.4, y + 2.8, 0.35, 4.4, shine('#ffd195', 0.66));
        });
      }
    }
    ring(124, 24, 0.6, blue);
    ring(124, 24.6, 0.1, pearl, -124);
    b.place([-125, 17, 0], 0, () => {
      b.box(-0.3, 2, -0.75, 4.25, -16, 16, cloth('#0a2350'));
      // Three lines of light like a swell, where a name would hang.
      for (let i = 0; i < 3; i++) {
        b.add(tube(Array.from({ length: 25 }, (_, k): P3 => [-0.7, 0.4 + i * 1.3 + 0.36 * Math.sin(k * 0.78 + i), -11 + k * 0.92]), 0.13, 1, 5), blue);
      }
    });

    ring(12, 24, 65, glass);
    for (let i = 0; i < 24; i++) b.place([0, 0, 0], i * Math.PI / 12, () => {
      b.box(11.8, 12.5, 24, 88, -0.25, 0.25, pearl);
    });
    for (let i = 0; i < 15; i++) ring(12.2, 26 + i * 4, 0.32, blue);
    ring(12, 85, 4, pearl, 3);
    ring(15, 89, 5, blue);
    ring(15, 94, 1, pearl, -15);
    ring(15, 93, 1, warm);

    // Project all eight corners onto a basis with one body diagonal vertical.
    b.place([-142, 12.3, -26], 0.26, () => {
      const vertex = (i: number): P3 => {
        const [a, c, d] = [1, 2, 4].map((bit) => i & bit ? 7 : -7);
        return [(a - c) / Math.sqrt(2), (a + c + d) / Math.sqrt(3), (a + c - 2 * d) / Math.sqrt(6)];
      };
      for (let i = 0; i < 8; i++) for (const edge of [1, 2, 4]) {
        if (i & edge) continue;
        const a = vertex(i), c = vertex(i | edge);
        b.add(tube([a, c], 0.48, 1, 6), shine('#fff0cf', 1.15));
        for (const side of [1, 2, 4]) {
          if (side === edge || (i & side)) continue;
          const end = vertex(i | side);
          for (let k = 1; k < 9; k++) {
            const shift = (p: P3): P3 => [0, 1, 2].map((j) => p[j] + (end[j] - a[j]) * k / 9) as [number, number, number];
            b.add(tube([shift(a), shift(c)], 0.09, 1, 4), blue);
          }
        }
      }
    });
  });
  return b.build();
}

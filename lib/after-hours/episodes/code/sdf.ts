import { BufferAttribute, BufferGeometry } from 'three';

/**
 * Bodies are modelled as smooth unions of round cones and ellipsoids and
 * turned into a mesh once at load (naive surface nets), which gives soft
 * organic silhouettes that primitives glued together never have.
 */

export type V3 = readonly [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;

/** Capsule whose radius changes from `ra` at `a` to `rb` at `b`. */
export function limb(a: V3, b: V3, ra: number, rb = ra): Sdf {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const inverse = 1 / (dx * dx + dy * dy + dz * dz);
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) * inverse));
    const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t;
    return Math.sqrt(qx * qx + qy * qy + qz * qz) - (ra + (rb - ra) * t);
  };
}

/** Ellipsoid, optionally turned around z then y (radians). */
export function blob(c: V3, r: V3, turnZ = 0, turnY = 0): Sdf {
  const cz = Math.cos(turnZ), sz = Math.sin(turnZ), cy = Math.cos(turnY), sy = Math.sin(turnY);
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const ax = cy * px - sy * pz, az = sy * px + cy * pz;
    const bx = (cz * ax + sz * py) / r[0], by = (cz * py - sz * ax) / r[1], bz = az / r[2];
    const k0 = Math.sqrt(bx * bx + by * by + bz * bz);
    const gx = bx / r[0], gy = by / r[1], gz = bz / r[2];
    const k1 = Math.sqrt(gx * gx + gy * gy + gz * gz);
    return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
  };
}

export function blend(k: number, ...parts: Sdf[]): Sdf {
  return (x, y, z) => {
    let d = parts[0](x, y, z);
    for (let i = 1; i < parts.length; i++) {
      const e = parts[i](x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
}

/** Roughens a surface: folds in cloth, clumps in fur. */
export function rough(sdf: Sdf, amount: number, scale: number): Sdf {
  return (x, y, z) =>
    sdf(x, y, z) +
    amount *
      (Math.sin(x * scale + 1.3 * Math.sin(y * scale * 0.7)) * Math.sin(y * scale * 1.1 + z * scale * 0.6) +
        0.5 * Math.sin(z * scale * 1.9 + x * scale * 1.3) * Math.sin(y * scale * 2.1));
}

export function polygonise(sdf: Sdf, min: V3, max: V3, step: number): BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1;
  const ny = Math.ceil((max[1] - min[1]) / step) + 1;
  const nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const field = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let h = 0; h < nx; h++, i++) field[i] = sdf(min[0] + h * step, min[1] + j * step, min[2] + k * step);
    }
  }
  const sx = 1, sy = nx, sz = nx * ny;
  const corners = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const edges = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7];
  const vertexOf = new Int32Array(field.length).fill(-1);
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const e = step * 0.5;
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let h = 0; h < nx - 1; h++) {
        const at = h + j * sy + k * sz;
        let mask = 0;
        for (let c = 0; c < 8; c++) if (field[at + corners[c]] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let x = 0, y = 0, z = 0, n = 0;
        for (let i = 0; i < 24; i += 2) {
          const a = edges[i], b = edges[i + 1];
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
          const fa = field[at + corners[a]], fb = field[at + corners[b]];
          const t = fa / (fa - fb);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          n++;
        }
        x = min[0] + (h + x / n) * step;
        y = min[1] + (j + y / n) * step;
        z = min[2] + (k + z / n) * step;
        vertexOf[at] = positions.length / 3;
        positions.push(x, y, z);
        const gx = sdf(x + e, y, z) - sdf(x - e, y, z);
        const gy = sdf(x, y + e, z) - sdf(x, y - e, z);
        const gz = sdf(x, y, z + e) - sdf(x, y, z - e);
        const length = Math.hypot(gx, gy, gz) || 1;
        normals.push(gx / length, gy / length, gz / length);
        // Every edge leaving this corner that crosses the surface closes one quad.
        const inside = (mask & 1) === 1;
        const quad = (other: number, u: number, v: number) => {
          if (field[at + other] < 0 === inside) return;
          const a = vertexOf[at], b = vertexOf[at - u], c = vertexOf[at - u - v], d = vertexOf[at - v];
          if (b < 0 || c < 0 || d < 0) return;
          if (inside) indices.push(a, b, c, a, c, d);
          else indices.push(a, c, b, a, d, c);
        };
        if (j > 0 && k > 0) quad(sx, sy, sz);
        if (h > 0 && k > 0) quad(sy, sz, sx);
        if (h > 0 && j > 0) quad(sz, sx, sy);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setIndex(indices);
  return geometry;
}

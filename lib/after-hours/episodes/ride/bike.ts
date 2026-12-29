import { Group, Mesh, type BufferGeometry } from 'three';
import { Builder, Kind, curve, inlay, loft, sheet, surface, tube, wheelLathe, type P3, type Surface } from './mesh';
import { celMaterial, type Uniforms } from './shared';

/**
 * A grey 125 cc maxi-style scooter, built from sculpted panels.
 * Units are metres; u is forward from the middle of the wheelbase.
 */
export const FRONT_AXLE: P3 = [0, 0.235, 0.645];
export const REAR_AXLE: P3 = [0, 0.232, -0.645];
/** Steering axis: a point on it and its rake in radians. */
export const STEER_PIVOT: P3 = [0, 0.62, 0.45];
export const RAKE = 0.46;

const PAINT = '#8f949c';
const PAINT_DEEP = '#6d727b';
const paint: Surface = { color: PAINT, kind: Kind.paint, gloss: 0.8 };
const paintDeep: Surface = { color: PAINT_DEEP, kind: Kind.paint, gloss: 0.7 };
const plastic: Surface = { color: '#292a35', kind: Kind.cloth, gloss: 0.7 };
const plasticDeep: Surface = { color: '#15161d', kind: Kind.cloth, gloss: 0.4 };
const rubber: Surface = { color: '#17171c', kind: Kind.cloth, gloss: 0.36 };
const leather: Surface = { color: '#26242d', kind: Kind.cloth, gloss: 0.9 };
const steel: Surface = { color: '#a9aeb8', kind: Kind.metal, gloss: 1 };
const darkSteel: Surface = { color: '#4c4f5a', kind: Kind.metal, gloss: 1 };
const bronze: Surface = { color: '#8a6038', kind: Kind.metal, gloss: 1 };
const smoke: Surface = { color: '#1b1a26', kind: Kind.glass, gloss: 0.75 };

const mirrored = (half: readonly P3[]): P3[] => [
  ...[...half].reverse().map(([x, y, u]): P3 => [-x, y, u]),
  ...half.filter(([x]) => x > 0.0001).length === half.length ? half : half.slice(1),
];

function buildBody(): BufferGeometry {
  const b = new Builder();

  // Nose cowl: from the flyscreen base down to the beak between the lamps.
  const cowl: P3[][] = [
    [[0, 0.95, 0.47], [0.07, 0.945, 0.46], [0.14, 0.92, 0.43], [0.188, 0.875, 0.385]],
    [[0, 0.915, 0.59], [0.07, 0.905, 0.575], [0.145, 0.878, 0.53], [0.204, 0.868, 0.462]],
    [[0, 0.835, 0.70], [0.066, 0.835, 0.685], [0.142, 0.832, 0.625], [0.214, 0.852, 0.505]],
    [[0, 0.722, 0.802], [0.06, 0.742, 0.782], [0.135, 0.785, 0.712], [0.218, 0.846, 0.548]],
  ];
  b.add(sheet(cowl.map(mirrored), 14, 24), paint, { lip: 0.012 });
  // Raised centre spine so the nose has a crease to catch light.
  b.add(
    sheet([
      [[-0.034, 0.93, 0.545], [0, 0.938, 0.552], [0.034, 0.93, 0.545]],
      [[-0.03, 0.875, 0.655], [0, 0.885, 0.663], [0.03, 0.875, 0.655]],
      [[-0.022, 0.80, 0.744], [0, 0.81, 0.754], [0.022, 0.80, 0.744]],
      [[-0.008, 0.728, 0.804], [0, 0.735, 0.812], [0.008, 0.728, 0.804]],
    ], 10, 4),
    plastic
  );

  // Twin headlight: two swept lenses meeting in a V under the beak.
  const lensTop: P3[] = [[0.012, 0.718, 0.800], [0.06, 0.737, 0.782], [0.135, 0.780, 0.712], [0.216, 0.840, 0.550]];
  const lensMid: P3[] = [[0.012, 0.682, 0.812], [0.066, 0.690, 0.797], [0.148, 0.725, 0.727], [0.230, 0.808, 0.556]];
  const lensLow: P3[] = [[0.012, 0.645, 0.804], [0.072, 0.640, 0.786], [0.154, 0.668, 0.720], [0.236, 0.776, 0.566]];
  b.add(sheet([lensTop, lensMid, lensLow], 8, 18), { color: '#0c0d13', kind: Kind.glass, gloss: 0.9 }, { mirror: true });
  // Projector bowls sit just proud of the lens.
  const bowl = (cx: number, cy: number, cu: number, r: number, tilt: number, level: number) => {
    b.add(
      surface((a, t) => {
        const angle = t * Math.PI * 2;
        const rr = r * a;
        const dome = 0.014 * (1 - a * a);
        const x = Math.cos(angle) * rr;
        const y = Math.sin(angle) * rr * 0.86;
        return [cx + x * Math.cos(tilt) + dome * Math.sin(tilt), cy + y + x * 0.28, cu - x * Math.sin(tilt) + dome - y * 0.1];
      }, 4, 20),
      { color: '#ffffff', kind: Kind.head, level },
      { mirror: true }
    );
    const ring = curve(Array.from({ length: 13 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2;
      const x = Math.cos(angle) * r * 1.12;
      const y = Math.sin(angle) * r * 0.98;
      return [cx + x * Math.cos(tilt), cy + y + x * 0.28, cu - x * Math.sin(tilt) + 0.004 - y * 0.1];
    }), 24) as unknown as P3[];
    b.add(tube(ring, 0.0035, 24, 5), darkSteel, { mirror: true });
  };
  bowl(0.062, 0.690, 0.800, 0.031, 0.42, 1.0);
  bowl(0.136, 0.722, 0.746, 0.026, 0.78, 0.72);
  // Running lights: a thin blade under each lens and up its outer edge.
  b.add(
    tube([[0.016, 0.642, 0.808], [0.072, 0.636, 0.790], [0.154, 0.663, 0.724], [0.208, 0.722, 0.642], [0.239, 0.778, 0.566]], [0.003, 0.0055, 0.006, 0.005, 0.002], 22, 6),
    { color: '#ffffff', kind: Kind.drl, level: 1 },
    { mirror: true }
  );

  // Black chin and the hollow behind the front wheel.
  const chin: P3[][] = [
    [[0, 0.640, 0.800], [0.072, 0.632, 0.783], [0.154, 0.660, 0.718], [0.238, 0.768, 0.574]],
    [[0, 0.596, 0.775], [0.074, 0.588, 0.757], [0.157, 0.604, 0.702], [0.240, 0.690, 0.602]],
    [[0, 0.560, 0.705], [0.070, 0.552, 0.695], [0.156, 0.548, 0.655], [0.240, 0.620, 0.592]],
  ];
  b.add(sheet(chin.map(mirrored), 8, 22), plastic, { lip: 0.01 });
  const hollow: P3[][] = [
    [[0, 0.558, 0.70], [0.12, 0.548, 0.66], [0.236, 0.612, 0.590]],
    [[0, 0.520, 0.50], [0.12, 0.510, 0.50], [0.236, 0.510, 0.540]],
    [[0, 0.360, 0.36], [0.12, 0.360, 0.37], [0.228, 0.380, 0.452]],
    [[0, 0.205, 0.33], [0.12, 0.205, 0.33], [0.202, 0.232, 0.360]],
  ];
  b.add(sheet(hollow.map(mirrored), 10, 14), plasticDeep);

  // Side wings: the big grey shields that run from the lamps to the floorboard.
  const wing: P3[][] = [
    [[0.186, 0.892, 0.440], [0.196, 0.900, 0.405], [0.203, 0.900, 0.370], [0.202, 0.890, 0.330]],
    [[0.220, 0.846, 0.545], [0.236, 0.846, 0.485], [0.246, 0.836, 0.410], [0.238, 0.812, 0.325]],
    [[0.239, 0.762, 0.580], [0.257, 0.752, 0.510], [0.270, 0.742, 0.425], [0.260, 0.715, 0.305]],
    [[0.242, 0.660, 0.608], [0.268, 0.650, 0.510], [0.285, 0.632, 0.395], [0.270, 0.596, 0.272]],
    [[0.242, 0.540, 0.560], [0.270, 0.528, 0.460], [0.286, 0.510, 0.345], [0.270, 0.468, 0.230]],
    [[0.234, 0.400, 0.470], [0.260, 0.388, 0.385], [0.274, 0.378, 0.285], [0.264, 0.385, 0.160]],
    [[0.204, 0.228, 0.368], [0.236, 0.214, 0.290], [0.254, 0.220, 0.190], [0.256, 0.330, 0.060]],
  ];
  const wingGrid = sheet(wing, 30, 14);
  b.add(wingGrid, paint, { mirror: true, lip: 0.016 });
  // A darker dagger that sweeps from the lamp down to the floor and gives the panel its speed line.
  b.add(inlay(wingGrid, (a, t) => {
    const width = 0.62 * Math.sin(Math.min(1, a * 1.02 + 0.06) * Math.PI) ** 0.7;
    return [0.30 + a * 0.62 - t * 0.10, 0.16 + a * 0.34 + t * width];
  }, 0.004, 20, 8), paintDeep, { mirror: true, lip: 0.004 });
  b.add(inlay(wingGrid, (a, t) => [0.285 + a * 0.60 - t * 0.012, 0.13 + a * 0.33 + t * 0.045], 0.005, 20, 2), bronze, { mirror: true });
  // Turn signals set into the leading edge.
  b.add(
    tube([[0.243, 0.722, 0.596], [0.248, 0.670, 0.608], [0.250, 0.610, 0.592], [0.247, 0.560, 0.568]], [0.003, 0.009, 0.008, 0.002], 12, 6),
    { color: '#ff8a2a', kind: Kind.signal },
    { mirror: true }
  );

  // Leg shield, seen by the rider.
  const shield: P3[][] = [
    [[0, 0.935, 0.350], [0.09, 0.93, 0.360], [0.196, 0.886, 0.330]],
    [[0, 0.800, 0.300], [0.10, 0.790, 0.330], [0.255, 0.735, 0.310]],
    [[0, 0.600, 0.235], [0.10, 0.595, 0.275], [0.268, 0.560, 0.258]],
    [[0, 0.440, 0.165], [0.10, 0.420, 0.225], [0.264, 0.400, 0.180]],
    [[0, 0.395, 0.110], [0.10, 0.345, 0.170], [0.254, 0.335, 0.070]],
  ];
  b.add(sheet(shield.map(mirrored), 14, 18), plastic);
  // Glovebox lid and front pocket.
  b.add(sheet([
    [[0.115, 0.765, 0.318], [0.165, 0.760, 0.321], [0.215, 0.745, 0.312]],
    [[0.115, 0.690, 0.296], [0.165, 0.686, 0.302], [0.222, 0.675, 0.294]],
    [[0.120, 0.610, 0.270], [0.165, 0.606, 0.277], [0.222, 0.600, 0.268]],
  ], 6, 6), plasticDeep, { mirror: true, lip: 0.008 });

  // Flat floorboard with the low tunnel down the middle.
  const floor: P3[][] = [0.19, 0.08, -0.06, -0.20].map((u, i): P3[] => {
    const lift = [0.012, 0, 0, 0.025][i];
    return mirrored([[0, 0.405 + lift, u], [0.055, 0.396 + lift, u], [0.092, 0.340 + lift, u], [0.170, 0.336 + lift, u], [0.256, 0.340 + lift, u]]);
  });
  b.add(sheet(floor, 6, 30), plasticDeep, { lip: 0.02 });
  for (let i = 0; i < 4; i++) {
    const x = 0.125 + i * 0.030;
    b.add(tube([[x, 0.346, 0.14], [x, 0.342, 0.03], [x, 0.342, -0.10]], 0.0045, 4, 5), { color: '#34353f', kind: Kind.cloth, gloss: 0.5 }, { mirror: true });
  }
  // Lower skirt, grey above and black belly below.
  const skirt: P3[][] = [
    [[0.257, 0.356, 0.100], [0.260, 0.350, 0.010], [0.256, 0.350, -0.080], [0.244, 0.366, -0.190], [0.214, 0.392, -0.318]],
    [[0.270, 0.292, 0.125], [0.276, 0.276, 0.020], [0.272, 0.280, -0.075], [0.254, 0.308, -0.195], [0.218, 0.370, -0.325]],
    [[0.240, 0.205, 0.215], [0.246, 0.186, 0.050], [0.242, 0.190, -0.070], [0.226, 0.232, -0.205], [0.206, 0.340, -0.325]],
  ];
  b.add(sheet(skirt, 8, 20), paint, { mirror: true, lip: 0.012 });
  const belly: P3[][] = [
    [[0.236, 0.206, 0.240], [0.244, 0.188, 0.050], [0.240, 0.192, -0.070], [0.215, 0.240, -0.230]],
    [[0.170, 0.172, 0.310], [0.180, 0.158, 0.060], [0.175, 0.160, -0.070], [0.150, 0.200, -0.240]],
    [[0, 0.165, 0.330], [0, 0.150, 0.060], [0, 0.155, -0.070], [0, 0.195, -0.250]],
  ];
  b.add(sheet(belly, 6, 14), plasticDeep, { mirror: true });

  // Under the seat nose.
  const throat: P3[][] = [
    [[0, 0.735, 0.030], [0.075, 0.725, 0.022], [0.138, 0.685, -0.015]],
    [[0, 0.640, 0.010], [0.085, 0.630, -0.005], [0.150, 0.590, -0.045]],
    [[0, 0.500, -0.040], [0.095, 0.490, -0.055], [0.168, 0.465, -0.095]],
    [[0, 0.400, -0.095], [0.105, 0.365, -0.110], [0.215, 0.360, -0.150]],
  ];
  b.add(sheet(throat.map(mirrored), 10, 16), plastic);

  // Rear body: two grey skins divided by a crease that climbs to the tail.
  const crease: P3[] = [[0.166, 0.612, -0.022], [0.216, 0.618, -0.180], [0.240, 0.642, -0.360], [0.231, 0.704, -0.560], [0.187, 0.772, -0.760], [0.103, 0.828, -0.968]];
  const upper: P3[][] = [
    [[0.128, 0.705, 0.010], [0.158, 0.712, -0.160], [0.172, 0.728, -0.340], [0.170, 0.782, -0.540], [0.142, 0.832, -0.740], [0.082, 0.868, -0.930]],
    [[0.154, 0.662, -0.006], [0.197, 0.668, -0.170], [0.217, 0.690, -0.350], [0.211, 0.748, -0.550], [0.174, 0.808, -0.750], [0.099, 0.850, -0.954]],
    crease,
  ];
  b.add(sheet(upper, 10, 30), paint, { mirror: true, lip: 0.01 });
  const lower: P3[][] = [
    crease,
    [[0.168, 0.530, -0.062], [0.214, 0.524, -0.205], [0.236, 0.544, -0.378], [0.224, 0.612, -0.570], [0.177, 0.704, -0.765], [0.091, 0.788, -0.962]],
    [[0.152, 0.446, -0.118], [0.194, 0.430, -0.245], [0.211, 0.450, -0.398], [0.200, 0.532, -0.575], [0.155, 0.640, -0.748], [0.074, 0.750, -0.930]],
  ];
  const lowerGrid = sheet(lower, 10, 30);
  b.add(lowerGrid, paintDeep, { mirror: true, lip: 0.014 });
  // Black air intake cut into the lower skin.
  b.add(inlay(lowerGrid, (a, t) => [0.26 + a * 0.50 * (1 - t * 0.75), 0.10 + t * 0.34 + a * 0.05], 0.003, 6, 14), plasticDeep, { mirror: true, lip: 0.003 });
  // Bronze strake along the crease.
  b.add(tube([[0.202, 0.614, -0.120], [0.238, 0.632, -0.300], [0.240, 0.676, -0.480], [0.214, 0.736, -0.650]], [0.0015, 0.0045, 0.004, 0.001], 16, 6), bronze, { mirror: true });
  // Black lower side behind the footboard.
  b.add(sheet([
    [[0.150, 0.450, -0.115], [0.192, 0.434, -0.245], [0.206, 0.454, -0.398], [0.190, 0.530, -0.565]],
    [[0.205, 0.400, -0.140], [0.202, 0.390, -0.250], [0.180, 0.405, -0.370], [0.150, 0.480, -0.490]],
    [[0.222, 0.330, -0.180], [0.202, 0.320, -0.280], [0.160, 0.345, -0.360], [0.120, 0.410, -0.440]],
  ], 8, 14), plastic, { mirror: true });

  // Two-level seat.
  const station = (u: number, w: number, top: number, bottom: number): P3[] =>
    mirrored([[0, top, u], [w * 0.55, top - 0.002, u], [w * 0.90, top - 0.018, u], [w * 1.0, (top + bottom) / 2, u], [w * 0.94, bottom, u]]);
  b.add(sheet([
    station(0.052, 0.040, 0.728, 0.705),
    station(0.030, 0.088, 0.762, 0.700),
    station(-0.060, 0.120, 0.779, 0.698),
    station(-0.200, 0.158, 0.780, 0.702),
    station(-0.320, 0.175, 0.782, 0.712),
    station(-0.385, 0.177, 0.800, 0.728),
  ], 24, 26), leather);
  b.add(sheet([
    station(-0.372, 0.166, 0.792, 0.735),
    station(-0.398, 0.172, 0.846, 0.740),
    station(-0.470, 0.170, 0.872, 0.755),
    station(-0.640, 0.154, 0.882, 0.795),
    station(-0.790, 0.126, 0.886, 0.830),
    station(-0.880, 0.090, 0.876, 0.848),
    station(-0.905, 0.040, 0.862, 0.855),
  ], 26, 26), leather);
  // Piping.
  b.add(tube([[0.062, 0.756, 0.020], [0.118, 0.766, -0.06], [0.156, 0.766, -0.20], [0.172, 0.770, -0.32]], 0.0026, 16, 5), { ...steel, color: '#7d808a' }, { mirror: true });
  b.add(tube([[0.168, 0.850, -0.42], [0.166, 0.860, -0.50], [0.150, 0.868, -0.64], [0.120, 0.872, -0.79]], 0.0026, 16, 5), { ...steel, color: '#7d808a' }, { mirror: true });

  // Grab rail.
  b.add(tube([[0.168, 0.800, -0.600], [0.184, 0.842, -0.680], [0.174, 0.876, -0.785], [0.136, 0.900, -0.900], [0.072, 0.911, -0.972], [0, 0.913, -0.990]], [0.012, 0.015, 0.016, 0.016, 0.015, 0.015], 26, 9, 0.75), { ...darkSteel, color: '#7c808b' }, { mirror: true });

  // Tail: black surround, wide red blade, signals, plate hanger.
  b.add(sheet([
    mirrored([[0, 0.880, -0.935], [0.045, 0.876, -0.930], [0.092, 0.858, -0.935]]),
    mirrored([[0, 0.830, -0.985], [0.055, 0.832, -0.980], [0.100, 0.835, -0.962]]),
    mirrored([[0, 0.760, -0.960], [0.045, 0.762, -0.955], [0.078, 0.775, -0.930]]),
  ], 10, 14), plasticDeep);
  b.add(tube([[0, 0.812, -0.990], [0.045, 0.820, -0.988], [0.088, 0.842, -0.972], [0.128, 0.846, -0.905], [0.150, 0.836, -0.830]], [0.013, 0.013, 0.012, 0.009, 0.003], 20, 8, 1.1), { color: '#ff2a22', kind: Kind.tail, level: 1 }, { mirror: true });
  b.add(tube([[0.030, 0.780, -0.972], [0.070, 0.788, -0.966], [0.108, 0.806, -0.930]], [0.004, 0.008, 0.003], 8, 6), { color: '#ff8a2a', kind: Kind.signal }, { mirror: true });
  b.add(sheet([
    mirrored([[0, 0.770, -0.900], [0.050, 0.765, -0.900]]),
    mirrored([[0, 0.660, -0.985], [0.052, 0.658, -0.982]]),
    mirrored([[0, 0.560, -1.030], [0.060, 0.558, -1.026]]),
    mirrored([[0, 0.470, -1.040], [0.050, 0.470, -1.036]]),
  ], 10, 4), plasticDeep, { lip: 0.012 });
  b.add(sheet([
    [[-0.085, 0.640, -1.012], [0, 0.640, -1.014], [0.085, 0.640, -1.012]],
    [[-0.085, 0.545, -1.050], [0, 0.545, -1.052], [0.085, 0.545, -1.050]],
  ], 2, 4), { color: '#96949c', kind: Kind.cloth, gloss: 0.4 }, { lip: 0.004 });

  // Flyscreen: short, smoked, leaning back.
  b.add(sheet([
    mirrored([[0, 0.915, 0.592], [0.080, 0.908, 0.572], [0.150, 0.892, 0.515], [0.192, 0.880, 0.430]]),
    mirrored([[0, 1.015, 0.505], [0.084, 1.008, 0.488], [0.150, 0.988, 0.436], [0.184, 0.960, 0.362]]),
    mirrored([[0, 1.115, 0.410], [0.076, 1.106, 0.396], [0.133, 1.076, 0.356], [0.160, 1.036, 0.306]]),
    mirrored([[0, 1.172, 0.348], [0.050, 1.164, 0.340], [0.096, 1.132, 0.318], [0.122, 1.084, 0.290]]),
  ], 16, 22), smoke, { lip: 0.006 });

  return b.build();
}

/** Everything that turns with the bars, in body space. */
function buildFront(): BufferGeometry {
  const b = new Builder();
  const [, ay, au] = FRONT_AXLE;
  // Fork.
  b.add(tube([[0.078, ay - 0.01, au + 0.012], [0.078, 0.42, 0.556], [0.078, 0.64, 0.450]], [0.026, 0.023, 0.021], 8, 12), darkSteel, { mirror: true });
  b.add(tube([[0.078, 0.44, 0.547], [0.078, 0.62, 0.459]], 0.017, 4, 12), bronze, { mirror: true });
  // Mudguard hugging the tyre, with a pointed leading tip.
  b.add(
    surface((a, t) => {
      const angle = -0.10 + a * 2.55;
      const tip = Math.min(1, 0.28 + a * 3.2) * (1 - Math.max(0, a - 0.82) * 1.6);
      const x = (t * 2 - 1) * 0.072 * tip;
      const drop = Math.abs(t * 2 - 1) ** 2.6 * 0.040;
      const r = 0.272 - drop + 0.006 * Math.sin(a * Math.PI);
      return [x, ay + Math.sin(angle + 0.42) * r, au + Math.cos(angle + 0.42) * r];
    }, 24, 12),
    paint,
    { lip: 0.008 }
  );
  b.add(tube([[0.066, 0.43, 0.70], [0.082, 0.38, 0.645], [0.084, 0.30, 0.620]], [0.010, 0.016, 0.012], 8, 8), plastic, { mirror: true });
  // Brake caliper on the left leg.
  b.add(loft([{ at: [-0.062, 0.300, 0.545], w: 0.016, h: 0.018, n: 4 }, { at: [-0.062, 0.265, 0.530], w: 0.019, h: 0.027, n: 4 }, { at: [-0.062, 0.215, 0.532], w: 0.015, h: 0.018, n: 4 }], 6, 12, [1, 0, 0]), bronze);

  // Bar cover and instrument pod.
  b.add(loft([
    { at: [-0.215, 0.985, 0.262], w: 0.020, h: 0.020 },
    { at: [-0.150, 1.000, 0.285], w: 0.042, h: 0.034, n: 2.6 },
    { at: [-0.070, 1.022, 0.310], w: 0.062, h: 0.050, n: 2.8 },
    { at: [0, 1.030, 0.315], w: 0.066, h: 0.055, n: 3 },
    { at: [0.070, 1.022, 0.310], w: 0.062, h: 0.050, n: 2.8 },
    { at: [0.150, 1.000, 0.285], w: 0.042, h: 0.034, n: 2.6 },
    { at: [0.215, 0.985, 0.262], w: 0.020, h: 0.020 },
  ], 24, 18), plastic);
  const dashPoint = (x: number, y: number, out: number): P3 => [x, 1.062 + y * 0.78 + out * 0.6, 0.268 + y * 0.62 - out * 0.8];
  b.add(sheet([0.042, 0, -0.040].map((y) => [-0.088, -0.045, 0, 0.045, 0.088].map((x) => dashPoint(x * (1 - Math.max(0, -y) * 3), y, 0.010))), 6, 10), plasticDeep, { lip: 0.018 });
  b.add(sheet([0.030, -0.026].map((y) => [-0.066, 0, 0.066].map((x) => dashPoint(x, y, 0.0135))), 2, 4), { color: '#7ec8ff', kind: Kind.dash, level: 1 });
  b.add(sheet([0.018, 0.010].map((y) => [-0.050, 0, 0.022].map((x) => dashPoint(x, y, 0.0150))), 1, 3), { color: '#f4fbff', kind: Kind.dash, level: 1.5 });

  // Grips, bar ends, levers, switch pods.
  b.add(tube([[0.200, 0.985, 0.258], [0.280, 0.990, 0.235], [0.345, 0.990, 0.212]], [0.0175, 0.019, 0.0185], 8, 12), rubber, { mirror: true });
  b.add(tube([[0.343, 0.990, 0.2125], [0.350, 0.990, 0.210], [0.366, 0.990, 0.204]], [0.013, 0.0185, 0.015], 5, 12), steel, { mirror: true });
  b.add(loft([{ at: [0.185, 0.992, 0.268], w: 0.026, h: 0.026, n: 3 }, { at: [0.228, 0.990, 0.254], w: 0.024, h: 0.025, n: 3 }], 3, 14), plasticDeep, { mirror: true });
  b.add(tube([[0.205, 0.984, 0.292], [0.250, 0.982, 0.296], [0.300, 0.980, 0.276], [0.345, 0.980, 0.262]], [0.007, 0.0075, 0.0065, 0.008], 12, 7, 0.7), steel, { mirror: true });

  // Mirrors on their stalks.
  b.add(tube([[0.180, 1.000, 0.280], [0.222, 1.058, 0.312], [0.280, 1.108, 0.316], [0.330, 1.132, 0.302]], [0.0095, 0.008, 0.0075, 0.0095], 14, 8), plasticDeep, { mirror: true });
  const mirrorHead = (depth: number, scale: number) =>
    surface((a, t) => {
      const angle = t * Math.PI * 2;
      const cx = Math.cos(angle);
      const cy = Math.sin(angle);
      const px = Math.sign(cx) * Math.abs(cx) ** 0.75 * a * 0.070 * scale;
      const py = Math.sign(cy) * Math.abs(cy) ** 0.80 * a * 0.043 * scale + px * 0.22;
      return [0.362 + px, 1.146 + py, 0.292 + depth * Math.sqrt(Math.max(0, 1 - a * a)) - px * 0.25];
    }, 8, 24);
  b.add(mirrorHead(0.034, 1), plastic, { mirror: true });
  b.add(mirrorHead(-0.003, 0.93), { color: '#8a8fa0', kind: Kind.glass, gloss: 1.2 }, { mirror: true });
  return b.build();
}

/** Swing-arm engine, belt case, shock and muffler. */
function buildEngine(): BufferGeometry {
  const b = new Builder();
  b.add(loft([
    { at: [0, 0.36, -0.14], w: 0.080, h: 0.080, n: 3 },
    { at: [0, 0.34, -0.28], w: 0.110, h: 0.100, n: 3.4 },
    { at: [0, 0.33, -0.40], w: 0.090, h: 0.090, n: 3 },
    { at: [0, 0.32, -0.46], w: 0.060, h: 0.060, n: 3 },
  ], 10, 18), { ...darkSteel, level: 0.7 });
  // Belt case on the left: one long rounded cover from crank to axle.
  b.add(loft([
    { at: [-0.125, 0.300, -0.185], w: 0.020, h: 0.040, n: 2.4 },
    { at: [-0.140, 0.300, -0.230], w: 0.038, h: 0.082, n: 2.8 },
    { at: [-0.142, 0.295, -0.330], w: 0.040, h: 0.086, n: 3 },
    { at: [-0.140, 0.275, -0.480], w: 0.036, h: 0.070, n: 3 },
    { at: [-0.138, 0.245, -0.640], w: 0.036, h: 0.078, n: 2.8 },
    { at: [-0.130, 0.238, -0.735], w: 0.018, h: 0.040, n: 2.2 },
  ], 22, 18), { color: '#4a4d57', kind: Kind.paint, gloss: 0.8 });
  const cover = (y: number, u: number, r: number, look: Surface) =>
    b.add(surface((a, t) => [-0.178 - 0.012 * (1 - a * a), y + Math.sin(t * Math.PI * 2) * r * a, u + Math.cos(t * Math.PI * 2) * r * a], 3, 22), look);
  cover(0.300, -0.275, 0.060, { color: '#6a6e79', kind: Kind.metal, gloss: 1 });
  cover(0.244, -0.640, 0.046, { color: '#6a6e79', kind: Kind.metal, gloss: 1 });
  // Air box above the case.
  b.add(loft([
    { at: [-0.130, 0.405, -0.330], w: 0.030, h: 0.030, n: 3 },
    { at: [-0.140, 0.410, -0.400], w: 0.042, h: 0.050, n: 3.4 },
    { at: [-0.140, 0.390, -0.560], w: 0.042, h: 0.052, n: 3.4 },
    { at: [-0.130, 0.380, -0.620], w: 0.026, h: 0.030, n: 3 },
  ], 12, 16), plastic);
  // Shock with its spring.
  for (const side of [-1, 1]) {
    b.add(tube([[side * 0.128, 0.285, -0.690], [side * 0.150, 0.450, -0.660], [side * 0.158, 0.640, -0.625]], [0.012, 0.012, 0.014], 6, 10), darkSteel);
    const coil: P3[] = Array.from({ length: 49 }, (_, i) => {
      const k = i / 48;
      const a = k * Math.PI * 14;
      return [side * (0.134 + 0.022 * k) + Math.cos(a) * 0.024, 0.33 + 0.24 * k, -0.682 + 0.046 * k + Math.sin(a) * 0.024];
    });
    b.add(tube(coil, 0.0048, 96, 5), { ...bronze, color: '#8c5a34' });
  }
  // Exhaust: header, boxy can, silver heat shield, dark tip.
  b.add(tube([[0.060, 0.255, -0.180], [0.135, 0.215, -0.260], [0.168, 0.235, -0.380], [0.170, 0.290, -0.470]], [0.016, 0.017, 0.018, 0.024], 12, 10), darkSteel);
  b.add(loft([
    { at: [0.172, 0.288, -0.440], w: 0.024, h: 0.030, n: 2.6 },
    { at: [0.176, 0.302, -0.480], w: 0.046, h: 0.064, n: 3.2 },
    { at: [0.180, 0.334, -0.640], w: 0.052, h: 0.076, n: 3.8 },
    { at: [0.184, 0.380, -0.860], w: 0.048, h: 0.070, n: 3.8 },
    { at: [0.185, 0.392, -0.915], w: 0.040, h: 0.058, n: 3.2 },
  ], 18, 22), { color: '#2a2b33', kind: Kind.paint, gloss: 0.9 });
  b.add(sheet([
    [[0.214, 0.372, -0.500], [0.222, 0.410, -0.640], [0.224, 0.442, -0.820]],
    [[0.232, 0.322, -0.505], [0.243, 0.345, -0.645], [0.242, 0.388, -0.830]],
    [[0.220, 0.272, -0.520], [0.230, 0.285, -0.650], [0.228, 0.332, -0.830]],
  ], 6, 12), { ...steel, color: '#8d929c' }, { lip: 0.01 });
  b.add(loft([
    { at: [0.185, 0.393, -0.912], w: 0.034, h: 0.050, n: 3 },
    { at: [0.186, 0.399, -0.945], w: 0.030, h: 0.044, n: 3 },
    { at: [0.186, 0.400, -0.948], w: 0.004, h: 0.004, n: 2 },
  ], 5, 18), darkSteel);
  b.add(surface((a, t) => [0.186 + Math.cos(t * Math.PI * 2) * 0.017 * a, 0.398 + Math.sin(t * Math.PI * 2) * 0.024 * a, -0.951], 1, 14), { color: '#050508', kind: Kind.cloth, gloss: 0.36 });
  // Inner rear mudguard.
  b.add(surface((a, t) => {
    const angle = 0.35 + a * 2.1;
    const x = (t * 2 - 1) * 0.075;
    const r = 0.268 - Math.abs(t * 2 - 1) ** 3 * 0.03;
    return [x, REAR_AXLE[1] + Math.sin(angle) * r, REAR_AXLE[2] + Math.cos(angle) * r];
  }, 16, 8), plasticDeep, { lip: 0.006 });
  return b.build();
}

/** Centred on its axle so it can spin. */
function buildWheel(width: number, radius: number, disc: number): BufferGeometry {
  const b = new Builder();
  const o: P3 = [0, 0, 0];
  const half: [number, number][] = [
    [width * 0.34, radius - 0.082], [width * 0.47, radius - 0.066], [width * 0.52, radius - 0.042],
    [width * 0.42, radius - 0.015], [width * 0.20, radius - 0.002], [0, radius],
  ];
  const tyre: [number, number][] = [...half, ...half.slice(0, -1).reverse().map(([x, r]): [number, number] => [-x, r])];
  b.add(wheelLathe(tyre, 26, 56, o), rubber, { closed: true });
  // Tread cuts read as short ink ticks around the crown.
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const at = (x: number, da: number, r: number): P3 => [side * x, Math.sin(a + da) * r, Math.cos(a + da) * r];
      b.add(tube([at(width * 0.10, 0, radius), at(width * 0.26, 0.10, radius - 0.003), at(width * 0.42, 0.13, radius - 0.013)], 0.0022, 4, 4), { color: '#08080b', kind: Kind.cloth, gloss: 0.36 });
    }
  }
  const rim = radius - 0.078;
  const lip: [number, number][] = [
    [width * 0.30, rim - 0.014], [width * 0.36, rim - 0.006], [width * 0.38, rim + 0.004], [width * 0.34, rim + 0.006],
  ];
  b.add(wheelLathe(lip, 6, 48, o), { color: '#7c5a3a', kind: Kind.paint, gloss: 0.8 }, { closed: true, mirror: true });
  b.add(wheelLathe([[width * 0.30, rim - 0.012], [width * 0.12, rim - 0.024], [-width * 0.12, rim - 0.024], [-width * 0.30, rim - 0.012]], 8, 48, o), { color: '#2b2c34', kind: Kind.paint, gloss: 0.6 }, { closed: true });
  b.add(wheelLathe([[width * 0.42, 0.001], [width * 0.42, 0.020], [width * 0.34, 0.034], [0, 0.040], [-width * 0.34, 0.034], [-width * 0.42, 0.020], [-width * 0.42, 0.001]], 14, 24, o), darkSteel, { closed: true });
  // Five split spokes.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const at = (r: number, da: number): P3 => [0, Math.sin(a + da) * r, Math.cos(a + da) * r];
    const spoke = (points: P3[], w: number[]) =>
      loft(points.map((p, k) => ({ at: p, w: w[k], h: width * (0.17 - k * 0.012), n: 3.4 })), 8, 12, [1, 0, 0]);
    b.add(spoke([at(0.030, 0), at(0.060, 0), at(0.082, 0)], [0.016, 0.013, 0.013]), { color: '#8a8d96', kind: Kind.metal, gloss: 1 });
    for (const da of [-1, 1]) {
      b.add(spoke([at(0.072, 0), at(0.104, da * 0.12), at(rim - 0.014, da * 0.27)], [0.011, 0.008, 0.010]), { color: '#8a8d96', kind: Kind.metal, gloss: 1 });
    }
  }
  if (disc > 0) {
    b.add(wheelLathe([[-width * 0.50, disc * 0.62], [-width * 0.54, disc * 0.70], [-width * 0.54, disc], [-width * 0.48, disc]], 5, 40, o), { ...steel, color: '#8b8f99' }, { closed: true });
  }
  return b.build();
}

export function createBike(shared: Uniforms) {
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
  mesh(buildEngine(), root);

  // Steering: rotate about the raked axis through the pivot.
  const rake = new Group();
  rake.position.set(0, STEER_PIVOT[1], -STEER_PIVOT[2]);
  rake.rotation.x = RAKE;
  const steer = new Group();
  rake.add(steer);
  const unrake = new Group();
  unrake.rotation.x = -RAKE;
  unrake.position.set(0, 0, 0);
  steer.add(unrake);
  const front = new Group();
  front.position.set(0, -STEER_PIVOT[1], STEER_PIVOT[2]);
  unrake.add(front);
  root.add(rake);
  mesh(buildFront(), front);
  const frontWheel = mesh(buildWheel(0.090, 0.2355, 0.105), front);
  frontWheel.position.set(0, FRONT_AXLE[1], -FRONT_AXLE[2]);
  const rearWheel = mesh(buildWheel(0.102, 0.232, 0), root);
  rearWheel.position.set(0, REAR_AXLE[1], -REAR_AXLE[2]);

  return {
    root,
    chassis,
    steer,
    front,
    frontWheel,
    rearWheel,
    material,
    dispose() {
      geometries.forEach((g) => g.dispose());
      material.dispose();
    },
  };
}

export type Bike = ReturnType<typeof createBike>;

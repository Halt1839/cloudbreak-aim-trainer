// The arena as data, measured from the reference screenshots.
//
// Units are floor tiles (one grid square). x runs across the short side (0-18),
// z along the long side (0-26) and y is up. The layout has 180° symmetry, so only
// one half is listed and the other half is generated.

export const TILE = 1.5; // metres per tile
export const W = 18;
export const D = 26;
export const WALL_H = 6;

const box = (x0, x1, z0, z1, y0, y1, turn = 0) => ({ kind: 'box', x0, x1, z0, z1, y0, y1, turn });

// A 4x1x3 wall with a 2x1 window through the middle tile row.
// `turn` spins the whole wall about its own centre.
function windowWall(cx, cz, turn) {
  const parts = [
    [-2, 2, 0, 1],
    [-2, 2, 2, 3],
    [-2, -1, 1, 2],
    [1, 2, 1, 2],
  ];
  return parts.map(([a, b, y0, y1]) => ({
    kind: 'box', x0: cx + a, x1: cx + b, z0: cz - 0.5, z1: cz + 0.5, y0, y1, turn, px: cx, pz: cz,
  }));
}

const DIAG = 6 * Math.sin(Math.PI / 3); // diagonals sit 6 tiles out, 60° off the x axis
const A30 = Math.PI / 6;

const half = [
  // Ramp up to a 3-high ledge, against the left wall
  { kind: 'ramp', x0: 0, x1: 4, zLow: 2, zHigh: 5, h: 3 },
  box(0, 4, 5, 6, 0, 3),
  // Tall slab
  box(7, 11, 3, 4, 0, 4),
  // Window wall against the right wall
  ...windowWall(16, 4.5, 0),
  // Diagonal window wall and diagonal tall slab
  ...windowWall(6, 13 - DIAG, A30),
  box(10, 14, 13 - DIAG - 0.5, 13 - DIAG + 0.5, 0, 4, -A30),
  // Block beside the centre
  box(2, 5, 12, 14, 0, 4),
];

const flip = (p) => p.kind === 'ramp'
  ? { ...p, x0: W - p.x1, x1: W - p.x0, zLow: D - p.zLow, zHigh: D - p.zHigh }
  : {
      ...p, x0: W - p.x1, x1: W - p.x0, z0: D - p.z1, z1: D - p.z0,
      ...(p.px !== undefined && { px: W - p.px, pz: D - p.pz }),
    };

const centre = [
  // Open pavilion: four pillars and a roof
  box(7, 8, 11, 12, 0, 3), box(10, 11, 11, 12, 0, 3),
  box(7, 8, 14, 15, 0, 3), box(10, 11, 14, 15, 0, 3),
  box(7, 11, 11, 15, 3, 4),
];

export const COVER = [...half, ...half.map(flip), ...centre];

export const SHELL = [
  { ...box(-1, W + 1, -1, D + 1, -1, 0), floor: true },
  box(-1, 0, -1, D + 1, 0, WALL_H),
  box(W, W + 1, -1, D + 1, 0, WALL_H),
  box(0, W, -1, 0, 0, WALL_H),
  box(0, W, D, D + 1, 0, WALL_H),
];

// Turn a piece into a convex polyhedron: polygons wound counter-clockwise from outside.
// Output is in metres, centred on the arena, with grid UVs in tiles.
export function polygons(p) {
  let v; let faces;
  const plain = p.y1 === WALL_H; // the tops of the outer walls have no grid
  const u0 = p.px ?? p.x0; // keeps the grid lined up with each piece, even turned ones
  const w0 = p.kind === 'ramp' ? 0 : p.z0;
  let flat;
  if (p.kind === 'ramp') {
    const { x0, x1, zLow: a, zHigh: b, h } = p;
    v = [[x0, 0, a], [x1, 0, a], [x0, 0, b], [x1, 0, b], [x0, h, b], [x1, h, b]];
    faces = [[0, 1, 3, 2], [2, 3, 5, 4], [0, 4, 5, 1], [0, 2, 4], [1, 5, 3]];
  } else {
    const { x0, x1, y0, y1, z0, z1 } = p;
    v = [
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
    ];
    faces = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
    flat = v;
    if (p.turn) {
      const cx = p.px ?? (x0 + x1) / 2; const cz = p.pz ?? (z0 + z1) / 2;
      const c = Math.cos(p.turn); const s = Math.sin(p.turn);
      v = v.map(([x, y, z]) => [
        cx + (x - cx) * c + (z - cz) * s, y, cz - (x - cx) * s + (z - cz) * c,
      ]);
    }
  }
  const m = v.map(([x, y, z]) => [(x - W / 2) * TILE, y * TILE, (z - D / 2) * TILE]);
  const mid = [0, 1, 2].map((i) => m.reduce((t, q) => t + q[i], 0) / m.length);
  flat ??= v;
  return faces.map((face) => {
    let f = face;
    const n = normal(f.map((i) => m[i]));
    const p0 = m[f[0]];
    const out = (p0[0] - mid[0]) * n[0] + (p0[1] - mid[1]) * n[1] + (p0[2] - mid[2]) * n[2];
    if (out < 0) f = [...f].reverse();
    const fn = normal(f.map((i) => flat[i])).map(Math.abs);
    const uvs = f.map((i) => {
      const [x, y, z] = flat[i];
      if (fn[1] > 0.5) return plain ? [0.5, 0.5] : [x - u0, z - w0];
      return fn[0] > fn[2] ? [z - w0, y] : [x - u0, y];
    });
    return { pts: f.map((i) => m[i]), uvs };
  });
}

export function normal([a, b, c]) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...n);
  return n.map((k) => k / l);
}

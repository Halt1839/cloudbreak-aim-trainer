// Builds the arena from layout.js: visuals, collision and ray tests.
import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { COVER, SHELL, TILE, W, D, polygons, normal } from './layout.js';

const PIECES = [...SHELL, ...COVER].map((p) => {
  const faces = polygons(p);
  return {
    p,
    faces,
    planes: faces.map(({ pts }) => {
      const n = normal(pts);
      return [n[0], n[1], n[2], n[0] * pts[0][0] + n[1] * pts[0][1] + n[2] * pts[0][2]];
    }),
  };
});

export const CLIMBABLE = PIECES.slice(SHELL.length); // everything except the floor and outer walls

// Nearest hit of a ray against the arena. Returns { t, n } or null.
export function castRay(ox, oy, oz, dx, dy, dz, max = Infinity, pieces = PIECES) {
  let best = max; let bn = null;
  for (const { planes } of pieces) {
    let t0 = 0; let t1 = best; let hit = null;
    for (const pl of planes) {
      const vd = pl[0] * dx + pl[1] * dy + pl[2] * dz;
      const dist = pl[3] - (pl[0] * ox + pl[1] * oy + pl[2] * oz);
      if (Math.abs(vd) < 1e-9) { if (dist < 0) { t0 = Infinity; break; } continue; }
      const t = dist / vd;
      if (vd < 0) { if (t > t0) { t0 = t; hit = pl; } } else if (t < t1) t1 = t;
      if (t0 > t1) break;
    }
    if (hit && t0 <= t1 && t0 < best) { best = t0; bn = hit; }
  }
  return bn && { t: best, n: bn };
}

export function canSee(a, b) {
  const dx = b.x - a.x; const dy = b.y - a.y; const dz = b.z - a.z;
  const l = Math.hypot(dx, dy, dz);
  return !castRay(a.x, a.y, a.z, dx / l, dy / l, dz / l, l);
}

// Is there room for someone of radius r to stand on the floor here?
export function isClear(x, z, r) {
  const hw = (W * TILE) / 2 - r; const hd = (D * TILE) / 2 - r;
  if (Math.abs(x) > hw || Math.abs(z) > hd) return false;
  return COVER.every((p) => {
    if (p.y0 >= 2) return true; // the pavilion roof and window lintels are overhead
    let tx = x / TILE + W / 2; let tz = z / TILE + D / 2;
    const z0 = p.kind === 'ramp' ? Math.min(p.zLow, p.zHigh) : p.z0;
    const z1 = p.kind === 'ramp' ? Math.max(p.zLow, p.zHigh) : p.z1;
    if (p.turn) {
      const cx = p.px ?? (p.x0 + p.x1) / 2; const cz = p.pz ?? (p.z0 + p.z1) / 2;
      const c = Math.cos(p.turn); const s = Math.sin(p.turn);
      const ax = tx - cx; const az = tz - cz;
      tx = cx + ax * c - az * s; tz = cz + ax * s + az * c;
    }
    const ex = Math.max(p.x0 - tx, 0, tx - p.x1); const ez = Math.max(z0 - tz, 0, tz - z1);
    return Math.hypot(ex, ez) * TILE > r;
  });
}

// The two ledges at the top of the ramps, in metres.
export const LEDGES = COVER.filter((p) => p.kind === 'box' && p.y0 === 0 && p.y1 === 3 && !p.turn && p.px === undefined)
  .map((p) => ({
    x0: (p.x0 - W / 2) * TILE, x1: (p.x1 - W / 2) * TILE,
    z: ((p.z0 + p.z1) / 2 - D / 2) * TILE, y: p.y1 * TILE,
  }));

export const isSolid = (x, y, z) => PIECES.some(({ planes }) => planes.every((p) => p[0] * x + p[1] * y + p[2] * z < p[3] - 1e-4));

export function buildCollision() {
  const tree = new Octree();
  // For movement only, the outer walls carry on upwards out of sight so nobody dashes off the map
  const tall = SHELL.filter((p) => !p.floor).map((p) => ({ faces: polygons({ ...p, y1: 40 }) }));
  for (const { faces } of [...PIECES, ...tall]) {
    for (const { pts } of faces) {
      // Leave out faces buried between touching pieces, or players snag on the seams
      const n = normal(pts);
      const c = [0, 1, 2].map((i) => pts.reduce((t, p) => t + p[i], 0) / pts.length + n[i] * 0.01);
      if (isSolid(...c)) continue;
      const v = pts.map((a) => new THREE.Vector3(...a));
      for (let i = 2; i < v.length; i++) tree.addTriangle(new THREE.Triangle(v[0], v[i - 1], v[i]));
    }
  }
  tree.calcBox?.();
  tree.build();
  return tree;
}

// --- Visuals ---------------------------------------------------------------

// Ambient occlusion per vertex, traced once at startup.
const AO_DIRS = Array.from({ length: 40 }, (_, i) => {
  const u = (i + 0.5) / 40; const a = i * 2.399963;
  const r = Math.sqrt(u); // cosine weighted
  return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)];
});
const AO_RANGE = 3.4;

function occlusion(p, n) {
  const t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
  const l = Math.hypot(...u); u = u.map((k) => k / l);
  const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  let open = 0;
  for (const [a, b, c] of AO_DIRS) {
    const hit = castRay(
      p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02,
      u[0] * a + w[0] * b + n[0] * c, u[1] * a + w[1] * b + n[1] * c, u[2] * a + w[2] * b + n[2] * c,
      AO_RANGE,
    );
    open += hit ? (hit.t / AO_RANGE) ** 0.8 : 1;
  }
  return open / AO_DIRS.length;
}

function gridTexture() {
  const s = 512; const c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
  // Hairlines on the tile edges, with a heavier cross where they meet
  const edge = (len, wd, fill) => {
    g.fillStyle = fill;
    for (const a of [0, s]) {
      for (const b of [0, s]) {
        g.fillRect(a - wd / 2, b - len, wd, len * 2);
        g.fillRect(a - len, b - wd / 2, len * 2, wd);
      }
    }
  };
  edge(s, 7, '#e4e5ee');
  edge(s * 0.085, 15, '#8e91a8');
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

export function buildArena() {
  const pos = []; const nor = []; const uv = []; const ao = []; const idx = [];
  const STEP = TILE * 0.5;
  const limX = (W * TILE) / 2 + 0.01; const limZ = (D * TILE) / 2 + 0.01;

  for (const { faces } of PIECES) {
    for (const { pts, uvs } of faces) {
      const n = normal(pts);
      if (n[1] < -0.9 && pts[0][1] < 0.01 && pts[0][1] > -0.5) continue; // sitting on the floor
      const tri = pts.length === 3;
      const [a, b, c] = pts; const d = tri ? c : pts[3];
      const [ua, ub, uc] = uvs; const ud = tri ? uc : uvs[3];
      const nu = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / STEP));
      const nv = Math.max(1, Math.round(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / STEP));
      const base = pos.length / 3;
      const lerp2 = (A, B, C, E, s, t) => A.map((_, i) => (A[i] * (1 - s) + B[i] * s) * (1 - t) + (E[i] * (1 - s) + C[i] * s) * t);
      for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
          const p = lerp2(a, b, c, d, i / nu, j / nv);
          pos.push(...p); nor.push(...n); uv.push(...lerp2(ua, ub, uc, ud, i / nu, j / nv));
          const inside = Math.abs(p[0]) <= limX && Math.abs(p[2]) <= limZ && p[1] >= 0;
          ao.push(inside ? occlusion(p, n) : 1);
        }
      }
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const q = base + j * (nu + 1) + i; const r = q + nu + 1;
          // Split along the diagonal that interpolates the shading most evenly
          if (Math.abs(ao[q] - ao[r + 1]) < Math.abs(ao[q + 1] - ao[r])) idx.push(q, q + 1, r + 1, q, r + 1, r);
          else idx.push(q, q + 1, r, q + 1, r + 1, r);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('ao', new THREE.Float32BufferAttribute(ao, 1));
  geo.setIndex(idx);

  const mat = new THREE.MeshLambertMaterial({ map: gridTexture(), color: 0xf3f3f5, side: THREE.DoubleSide }); // double sided so hairline gaps between pieces can't show through
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ao; varying float vAo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo = ao;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAo;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= mix(0.42, 1.0, vAo);
        reflectedLight.directDiffuse *= mix(0.8, 1.0, vAo);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function buildLights() {
  const g = new THREE.Group();
  // Shadow direction read off the top view: half a tile right and a quarter tile up per tile of height
  const sun = new THREE.DirectionalLight(0xfff8ee, 1.88);
  sun.position.set(-0.5, 1, 0.25).multiplyScalar(45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 5, far: 95 });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 2;
  g.add(sun, sun.target, new THREE.HemisphereLight(0xced3e9, 0xc6c3d4, 1.78));
  return g;
}

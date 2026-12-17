// The battle axe: proportions measured from the reference picture, plus its swing and spin.
import * as THREE from 'three';
import { MeleeModel, ease } from './meleemodel.js';

const S = 0.039; const GRIP = 10.9; // metres per unit; how far down the handle the hand holds
const T = 0.43; // half the thickness of the blades
// Points are [sideways, along the handle from the head to the pommel]. The blades mirror each other apart from their chips.
const SEAM = [[3, -4.33], [4.17, -3.46], [4.93, -2.04], [5.36, -0.72], [5.34, 0.95], [4.99, 2.05], [4.09, 3.58], [3.03, 4.65]]; // where the sharpened part starts
// The cutting edges
const RIGHT = [[3.04, -5.85], [4.63, -4.77], [4.92, -4.45], [4.91, -3.45], [5.77, -3.49], [6.51, -2.07], [6.93, -0.72], [6.89, 0.94], [6.53, 2.45],
  [5.8, 3.69], [5.21, 3.66], [5.44, 4.17], [4.44, 5.15], [2.97, 6.15]];
const LEFT = [[3.04, -5.85], [4.62, -4.77], [5.72, -3.51], [6.28, -2.44], [5.94, -2.06], [6.57, -1.7], [6.88, -0.74], [6.86, 0.57], [5.97, 0.69],
  [6.76, 1.33], [6.49, 2.45], [5.58, 3.98], [4.48, 5.05], [2.94, 6.12]];
const INNER = [[2.65, 3.38], [2.02, 2.49], [0.8, 2.17], [0.3, 2.17], [0.3, -1.9], [0.68, -1.9], [1.43, -2.09], [2.21, -2.54], [2.69, -3.19]];
const TURNS = 2;

const shape = (pts) => new THREE.Shape(pts.map(([x, a]) => new THREE.Vector2(x * S, (GRIP - a) * S)));

// The sharpened part of one blade, sloping from full thickness at the seam to nothing at the edge. side -1 is the left one.
function bevel(rim, side) {
  const ring = [...rim, ...SEAM.map(([x, a]) => [x, a, 1]).reverse()]; const pos = []; const nor = []; const n = new THREE.Vector3();
  const put = ([x, a, thick = 0], z, flat) => {
    pos.push(side * x * S, (GRIP - a) * S, thick * z * S);
    if (!flat) n.set(side * (x - 1.5), -a, 0).setLength(0.28).setZ(Math.sign(z)).normalize(); // leans outwards, so it catches the light evenly
    nor.push(n.x, n.y, n.z);
  };
  for (const tri of THREE.ShapeUtils.triangulateShape(ring.map(([x, a]) => new THREE.Vector2(x, -a)), [])) for (const z of [T, -T]) for (const i of tri) put(ring[i], z);
  // The cut faces at the two points of the blade
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]; const q = ring[(i + 1) % ring.length]; if ((i >= rim.length && i < ring.length - 1) || !(p[2] || q[2])) continue;
    n.set(side * -(q[1] - p[1]), -(q[0] - p[0]), 0).normalize().negate();
    for (const [c, z] of [[p, T], [p, -T], [q, T], [q, T], [p, -T], [q, -T]]) put(c, z, true);
  }
  // Turn every triangle to face the way its normals do
  const v = (list, i) => new THREE.Vector3().fromArray(list, i * 3);
  for (let i = 0; i < pos.length / 3; i += 3) {
    const a = v(pos, i); const b = v(pos, i + 1); const c = v(pos, i + 2);
    if (b.clone().sub(a).cross(c.clone().sub(a)).dot(v(nor, i)) >= 0) continue;
    const m = v(nor, i + 1); const o = v(nor, i + 2);
    c.toArray(pos, i * 3 + 3); b.toArray(pos, i * 3 + 6); o.toArray(nor, i * 3 + 3); m.toArray(nor, i * 3 + 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}

export class AxeModel extends MeleeModel {
  constructor(scene) {
    super(scene); const { mat, add } = this;
    const face = mat(0x5c5e6d); const side = mat(0x353a4d); const edge = mat(0x8f95b2); const iron = mat(0x484c5e);
    const stud = mat(0x8d95b8); const wood = mat(0xb9844f);
    // Eight-sided parts of the handle, as [distance along it, radius] from head to pommel
    const turned = (pts, m) => {
      const g = new THREE.LatheGeometry(pts.map(([a, r]) => new THREE.Vector2(r * S, (GRIP - a) * S)).reverse(), 8); g.rotateY(Math.PI / 8); return add(g, m);
    };

    const body = new THREE.ExtrudeGeometry(shape([...SEAM, ...INNER]), { depth: T * 2 * S, bevelEnabled: false }).translate(0, 0, -T * S);
    for (const turn of [0, Math.PI]) add(body, [face, side]).rotation.y = turn;
    add(bevel(RIGHT, 1), edge); add(bevel(LEFT, -1), edge);

    turned([[-2.95, 0], [-2.9, 0.5], [-2.4, 0.62], [-2.25, 0.62]], wood);
    turned([[-2.35, 0.6], [-2.35, 0.8], [2.75, 0.8], [2.75, 0.5]], iron);
    turned([[2.7, 0.64], [2.95, 0.62], [3.5, 0.43], [14.8, 0.43]], wood);
    for (const a of [7.8, 10.05, 12.45]) turned([[a - 0.4, 0.42], [a - 0.4, 0.58], [a - 0.15, 0.68], [a + 0.15, 0.68], [a + 0.4, 0.58], [a + 0.4, 0.42]], iron);
    turned([[14.5, 0.43], [14.55, 0.6], [15.7, 1.1], [16.4, 1.08], [17.1, 0.6]], iron);
    turned([[17.1, 0.6], [17.25, 0.5], [17.25, 0]], wood);
    const rivet = new THREE.SphereGeometry(0.5 * S, 7, 5);
    for (const a of [-0.97, 1.3]) for (const z of [0.72, -0.72]) add(rivet, stud).position.set(0, (GRIP - a) * S, z * S);

    // A faint streak that follows the head around during a spin
    const pos = []; const col = []; const idx = []; const N = 48;
    for (let i = 0; i <= N; i++) {
      const k = i / N;
      for (const r of [0.55, 1.04]) { pos.push(Math.sin(k * 4.4) * r, 0, -Math.cos(k * 4.4) * r); col.push(1, 1, 1, (r > 0.8 ? 0.85 : 0.1) * (1 - k) ** 1.3); }
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    this.streak = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.streak.visible = false; scene.add(this.streak);
  }

  hide() { super.hide(); if (this.streak) this.streak.visible = false; }

  update(dt, melee, dashing, calm) {
    const on = this.show(dt, melee); this.streak.visible = on && melee.spinning && !calm;
    if (!on) return;
    const { swing, spinTime } = melee.spec; const r = this.root; const mix = THREE.MathUtils.lerp;
    // A heavy chop: drawn back over the right shoulder, then down and across to the left
    const s = Math.min(melee.t, swing);
    const down = ease((s - 0.07) / 0.18); const back = ease((s - 0.34) / 0.34); const k = down * (1 - back);
    const wind = s < 0.25 ? ease(s / 0.07) * (1 - down) : 0;
    r.position.set(0.43 - 0.38 * k + 0.06 * wind, -0.47 - 0.5 * (1 - this.shown) + 0.12 * k + 0.04 * wind, -0.8 - 0.1 * k + 0.1 * wind);
    r.rotation.set(-0.3 - 1.05 * k + 0.35 * wind, -0.35 + 1.0 * k - 0.75 * wind, 0.12 + 0.2 * k - 0.15 * wind);
    this.elbow.set(0.5, -0.75, -0.1);
    if (melee.spinning) { // held out flat, all the way around you
      const p = melee.spin / spinTime; const turns = calm ? 1 : TURNS;
      const w = ease(p / 0.12) * (1 - ease((p - 0.84) / 0.16));
      const turn = -0.6 + (p * 0.75 + ease(p) * 0.25) * Math.PI * 2 * turns; const yaw = p < 0.5 ? turn : turn - Math.PI * 2 * turns;
      r.position.set(mix(r.position.x, 0.06 - Math.sin(turn) * 0.36, w), mix(r.position.y, -0.4, w), mix(r.position.z, -Math.cos(turn) * 0.36, w));
      r.rotation.set(mix(r.rotation.x, -1.12, w), mix(r.rotation.y, yaw, w), mix(r.rotation.z, 0, w));
      this.elbow.lerp(new THREE.Vector3(0.06, -0.72, 0), w);
      this.streak.position.set(0.06, -0.25, 0); this.streak.rotation.y = turn; this.streak.material.opacity = w;
    }
    this.reach();
  }
}

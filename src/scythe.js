// The scythe model, traced from the reference picture (coordinates are its pixels), and its swing.
import * as THREE from 'three';
import { MeleeModel, ease, strips } from './meleemodel.js';

const S = 0.00098; const GRIP = [905, 690]; // metres per pixel; the point the hand holds
const P = ([x, y], z = 0) => new THREE.Vector3((x - GRIP[0]) * S, (GRIP[1] - y) * S, z);
const BACK = [[475, 182], [395, 295], [335, 393], [268, 510], [228, 607], [200, 712], [185, 815], [188, 940], [203, 1000], [220, 1042]];
const EDGE = [[562, 318], [495, 395], [435, 472], [365, 585], [316, 676], [278, 765], [247, 860], [228, 960], [220, 1042]];
const BEVEL = [[548, 308], [478, 388], [417, 464], [347, 576], [299, 668], [262, 758], [232, 855], [213, 958], [220, 1042]]; // where the sharpened strip starts
const NECK = [[528, 118], [470, 190], [462, 228], [550, 312], [562, 318], [568, 250], [606, 207]];
const HANDLE = [[537, 52], [692, 222], [755, 290], [828, 432], [885, 610], [945, 840], [987, 945], [1030, 1010], [1078, 1065], [1135, 1112], [1210, 1148]];

function slab(points, t) {
  const s = new THREE.Shape(points.map((p) => { const v = P(p); return new THREE.Vector2(v.x, v.y); }));
  return new THREE.ExtrudeGeometry(s, { depth: t * 2, bevelEnabled: false }).translate(0, 0, -t);
}

export class ScytheModel extends MeleeModel {
  constructor(scene) {
    super(scene); const { mat, add } = this;
    const steel = mat(0x7c84a6); const dark = mat(0x5d6588); const edge = mat(0x9aa6c4, { side: THREE.DoubleSide }); const wood = mat(0xa87648);

    const t = 0.0085;
    add(slab([...BACK, ...BEVEL.slice(0, -1).reverse()], t), steel);
    const line = (pts, z) => pts.map((p) => P(p, z));
    add(strips([[line(BEVEL, t), line(EDGE, 0)], [line(BEVEL, -t), line(EDGE, 0)]]), edge);
    add(slab(NECK, t * 0.7), dark);

    // Head collar: eight-sided, smooth along its length
    const a = P([550, 62]); const b = P([695, 222]); const dir = b.clone().sub(a);
    const collar = add(new THREE.CylinderGeometry(0.054, 0.054, dir.length(), 8), steel);
    collar.position.copy(a).addScaledVector(dir, 0.5); collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    // Bent wooden handle, tapering towards the end
    const path = new THREE.CatmullRomCurve3(HANDLE.map((p) => P(p)), false, 'catmullrom', 0.25);
    const geo = new THREE.TubeGeometry(path, 40, 1, 8); const at = geo.attributes.position; const c = new THREE.Vector3(); const v = new THREE.Vector3();
    for (let i = 0; i <= 40; i++) {
      path.getPointAt(i / 40, c); const r = 0.027 - 0.009 * (i / 40);
      for (let j = 0; j <= 8; j++) { const k = i * 9 + j; v.fromBufferAttribute(at, k).sub(c).multiplyScalar(r).add(c); at.setXYZ(k, v.x, v.y, v.z); }
    }
    add(geo, wood);
    for (const [p, r] of [[HANDLE[0], 0.027], [HANDLE.at(-1), 0.018]]) add(new THREE.SphereGeometry(r, 8, 6), wood).position.copy(P(p));

    this.fist.rotation.z = 0.28; this.lunge = 0;
  }

  update(dt, melee, dashing, calm) {
    this.lunge += ((dashing ? 1 : 0) - this.lunge) * (1 - Math.exp(-18 * dt));
    if (!this.show(dt, melee)) return;
    // One sweep from right to left, then back to the ready position
    const s = melee.t < melee.spec.swing ? melee.t : melee.spec.swing;
    const sweep = ease(s / 0.2); const back = ease((s - 0.26) / 0.24); const k = sweep * (1 - back);
    const wind = s < 0.2 ? 1 - sweep : 0; const l = this.lunge * (calm ? 0.4 : 1);
    const r = this.root;
    r.position.set(0.36 - 0.42 * k + 0.1 * wind, -0.3 - 0.45 * (1 - this.shown) + 0.1 * k + 0.05 * l, -0.8 - 0.12 * k + 0.12 * l);
    r.rotation.set(-0.12 - 0.75 * k - 0.35 * wind - 0.5 * l, -0.75 + 0.75 * k - 1.1 * wind, 0.05 + 0.35 * k - 0.1 * wind);
    this.reach();
  }
}

// The Wildcat. Proportions measured from the reference picture, the same way as the assault rifle.
import * as THREE from 'three';
import { Viewmodel } from './viewmodel.js';

const W = 1.15; // upper body
const SIGHT = -0.82;

export class Wildcat extends Viewmodel {
  constructor(stage) {
    super(stage, { width: 1.0, muzzle: [-1.36, 0.86], sight: SIGHT, aimZ: -0.26, irons: true, recoil: 0.24, flash: 0.55, flashTime: 0.022, grab: [1.1, 2.3] });
    const { add, tube, block, plate, socket, pinAt, part, gun } = this.kit;
    const { black, pad, glove, sleeve, bore } = this.mats;
    const gold = this.lambert(0xffc56e); const panel = this.lambert(0x2b323c); const steel = this.lambert(0x66718f); const pin = this.lambert(0x9aa3c6);
    const metal = this.lambert(0x333b47); const hollow = this.lambert(0x161b25, { side: THREE.DoubleSide }); const flat = this.lambert(0x222b3a, { side: THREE.DoubleSide });
    const both = (f) => { f(-1); f(1); };
    // A cross-section, given as [x, v] points, stretched from u0 to u1
    const bar = (pts, u0, u1, mat) => {
      const s = new THREE.Shape(); pts.forEach(([x, v], i) => (i ? s.lineTo(x, -v) : s.moveTo(x, -v))); s.closePath();
      return add(new THREE.ExtrudeGeometry(s, { depth: u1 - u0, bevelEnabled: false }), mat, 0, 0, u0);
    };

    // Upper body, stepping down over the lower one a little way back from the front
    const top = [[-0.36, -0.01], [0.36, -0.01], [W / 2, 0.28], [W / 2, 0.84], [-W / 2, 0.84], [-W / 2, 0.28]];
    bar(top, 0, 7.56, gold);
    plate([[0.6, 0.7], [0.77, 0.84], [1.35, 1.11], [7.56, 1.11], [7.56, 0.7]], W, gold);
    bar([...top.slice(0, 3), [W / 2, 1.12], [-W / 2, 1.12], top[5]], 7.56, 7.98, pad);
    block(0.6, -0.07, 0.02, 0.9, 7.5, pad);
    both((s) => {
      const x = s * W / 2;
      plate([[1.55, 0.65], [2.25, 0.65], [2.36, 0.81], [2.25, 0.97], [1.45, 0.97], [1.35, 0.8]], 0.04, panel, { x });
      for (const v of [0.39, 0.66]) block(0.04, v, v + 0.12, 2.9, 5.92, panel, x);
      add(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12).rotateZ(Math.PI / 2), pin, x, 0.85, 6.87);
    });

    // Lower body, the dark block in front of it, and the grip
    plate([[0.07, 0.7], [0.04, 1.22], [0.33, 1.49], [2.74, 1.49], [3.05, 1.8], [3.68, 3.45], [3.99, 3.64], [5.73, 3.66], [5.86, 3.45], [5.78, 3.16], [5.35, 2.89], [4.8, 1.98], [4.78, 0.7]], 1.0, gold);
    plate([[1.43, 1.4], [1.43, 1.49], [1.73, 1.76], [2.19, 3.29], [2.51, 3.61], [4.05, 3.63], [3.7, 3.44], [3.1, 1.8], [2.8, 1.4]], 0.985, pad);
    plate([[6.06, 1.0], [6.58, 2.5], [6.3, 2.81], [6.35, 3.04], [6.5, 3.15], [7.73, 2.63], [7.78, 2.35], [7.26, 1.0]], 1.0, gold);
    plate([[5.3, 2.8], [6.4, 2.85], [6.4, 3.1], [5.7, 3.1]], 0.5, gold);
    pinAt(0.41, 1.23, 0.14); pinAt(3.06, 1.45, 0.13); pinAt(5.56, 3.41, 0.12);

    // Barrel: octagons with a corner on top
    const barrel = part(); barrel.position.y = -0.86; barrel.rotation.z = Math.PI / 8;
    tube(0.33, 0.39, -1.36, -1.24, 0, black, barrel, true); socket(0.33, 0.2, 0.4, -1.36, 0, -1, bore, pad, barrel);
    tube(0.39, 0.39, -1.24, -0.26, 0, black, barrel, true); tube(0.37, 0.34, -0.3, 0.02, 0, black, barrel);

    // Sights: two horns around a post at the front, a small ring at the back
    plate([[0.06, 0.02], [0.08, -0.33], [0.2, -0.47], [0.42, -0.47], [0.42, 0.02]], 0.6, pad); plate([[0.46, 0.02], [0.46, -0.47], [0.8, -0.47], [0.92, -0.35], [0.92, 0.02]], 0.6, black);
    block(0.34, -0.62, -0.4, 0.22, 0.66, pad);
    both((s) => bar([[0.1, -0.58], [0.2, -0.6], [0.29, -0.72], [0.29, -0.84], [0.23, -0.93], [0.16, -0.95], [0.21, -0.83], [0.2, -0.74], [0.13, -0.66]].map(([x, v]) => [x * s, v]), 0.46, 0.62, black));
    add(new THREE.ConeGeometry(0.035, 0.2, 4), pad, 0, SIGHT + 0.1, 0.55);
    plate([[6.6, 0.02], [6.62, -0.36], [6.74, -0.45], [7.14, -0.45], [7.14, 0.02]], 0.6, pad); plate([[7.18, 0.02], [7.18, -0.45], [7.52, -0.45], [7.65, -0.32], [7.65, 0.02]], 0.6, black);
    block(0.2, -0.64, -0.4, 7.1, 7.3, black);
    for (const [r, mat] of [[0.22, black], [0.155, hollow]]) add(new THREE.CylinderGeometry(r, r, 0.12, 14, 1, true).rotateX(Math.PI / 2), mat, 0, SIGHT, 7.2);
    for (const u of [7.14, 7.26]) add(new THREE.RingGeometry(0.155, 0.22, 14), flat, 0, SIGHT, u);

    // Skeleton stock with a dark inner grip and butt pad
    plate([[7.95, 0.11], [9.08, 0.46], [10.95, 0.45], [11.22, 0.63], [11.22, 3.5], [10.5, 3.48], [10.5, 3.2], [10.65, 1.69], [10.3, 1.42], [9.44, 1.42], [8.44, 1.1], [7.95, 1.1]], 1.0, gold);
    plate([[9.53, 1.38], [10.4, 1.38], [10.75, 1.66], [10.66, 3.24], [10.42, 3.24], [10.06, 2.92], [10.12, 2.41]], 0.94, pad);
    plate([[11.2, 0.45], [11.5, 0.5], [11.76, 0.66], [11.76, 3.55], [10.6, 3.55], [10.6, 3.47], [11.2, 3.47]], 1.02, pad);

    // Two magazines clamped side by side, one in the gun and a spare, leaning back
    this.mag = part();
    const lean = (a, b) => [2.33 + 0.97 * a + 0.25 * b, 3.61 - 0.25 * a + 0.97 * b]; // a runs back, b runs down the magazine
    const slab = (a0, a1, b0, b1, x0, x1, mat) => plate([lean(a0, b0), lean(a1, b0), lean(a1, b1), lean(a0, b1)], x1 - x0, mat, { x: (x0 + x1) / 2, parent: this.mag });
    slab(0, 0.94, 0.03, 2.4, -0.48, 0.02, metal); slab(0.25, 0.85, -0.9, 0.05, -0.4, -0.06, metal); slab(0, 0.94, 0.17, 3.74, 0.03, 0.54, metal);
    slab(-0.03, 0.97, 1.17, 1.38, -0.51, 0.57, steel); slab(-0.03, 0.97, 1.44, 1.63, -0.51, 0.57, steel);
    this.bolt = part(); // nothing to pull on this one

    this.rightHand = part();
    add(new THREE.CapsuleGeometry(0.42, 0.75, 4, 12), glove, 0.25, 2.1, 7.35, this.rightHand).rotation.x = 0.15;
    add(new THREE.CapsuleGeometry(0.5, 5, 4, 12), sleeve, 1.5, 3.9, 9.9, this.rightHand).rotation.set(0.95, 0, 0.45);
    this.leftHand = part();
    add(new THREE.CapsuleGeometry(0.4, 0.8, 4, 12), glove, -0.25, 2.6, 1.75, this.leftHand).rotation.x = -0.28;
    add(new THREE.CapsuleGeometry(0.5, 6, 4, 12), sleeve, -1.9, 4.6, 4.4, this.leftHand).rotation.set(1.0, 0, -0.5);
  }
}

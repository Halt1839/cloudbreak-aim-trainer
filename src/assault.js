// The assault rifle. Proportions were measured by solving for the camera behind the reference picture.
// Same layout as the sniper: u runs back from the front of the body, v runs down.
import * as THREE from 'three';
import { Viewmodel } from './viewmodel.js';

const W = 1.15;
const SIGHT = -0.88; // both sight rings are centred on this line

export class AssaultRifle extends Viewmodel {
  constructor(stage) {
    super(stage, { width: 1.04, muzzle: [-4.58, 0.57], sight: SIGHT, aimZ: -0.25, irons: true, recoil: 0.28, flash: 0.6 });
    const { add, tube, block, plate, socket, pinAt, part, gun } = this.kit;
    const { black, pad, glove, sleeve, bore } = this.mats;
    const tan = this.lambert(0xffc68a); const clay = this.lambert(0xffab6c); const panel = this.lambert(0x2b323c);
    const ring = (r, inner, u0, u1, v) => { // an open sight ring
      for (const [a, mat] of [[r, black], [inner, hollow]]) add(new THREE.CylinderGeometry(a, a, u1 - u0, 16, 1, true).rotateX(Math.PI / 2), mat, 0, v, (u0 + u1) / 2);
      for (const u of [u0, u1]) add(new THREE.RingGeometry(inner, r, 16), flat, 0, v, u);
    };
    const hollow = this.lambert(0x161b25, { side: THREE.DoubleSide }); const flat = this.lambert(0x222b3a, { side: THREE.DoubleSide });
    const both = (f) => { f(-1); f(1); };

    // Upper body: wide lower half with a narrower rail along the top
    block(W, 0.15, 0.91, 0, 2.87, tan); block(W, 0.15, 0.78, 2.87, 6.98, tan);
    block(0.9, -0.23, 0.2, 0, 6.86, tan);
    block(0.42, -0.3, -0.2, 0.06, 6.4, pad);
    plate([[0.15, 0.88], [0.5, 1.1], [2.2, 1.17], [2.45, 1.05], [2.6, 0.88]], 0.86, pad);
    both((s) => {
      plate([[0.4, 0.26], [0.27, 0.43], [0.4, 0.66], [2.49, 0.68], [2.69, 0.46], [2.57, 0.26]], 0.05, panel, { x: s * W / 2 });
      block(0.03, 0.3, 0.62, 3.01, 5.53, panel, s * W / 2);
      for (const [a, b] of [[0.45, 1.3], [1.74, 2.55], [4.6, 5.98]]) block(0.03, -0.15, 0.05, a, b, panel, s * 0.45);
    });

    // Lower body, trigger housing and grip
    plate([[3.24, 0.7], [3.24, 1.16], [3.42, 1.31], [3.41, 1.79], [5.05, 2.01], [5.12, 1.6], [6.95, 1.56], [6.95, 0.7]], 1.04, clay);
    pinAt(3.55, 0.92, 0.13); pinAt(6.49, 1.1, 0.12);
    both((s) => plate([[4.78, 0.91], [5.43, 0.93], [5.48, 1.11], [5.42, 1.35], [4.7, 1.36], [4.62, 1.16]], 0.04, panel, { x: s * 0.52 }));
    plate([[6.55, 1.5], [7.8, 1.5], [8.18, 3.22], [6.9, 3.55], [6.8, 3.2], [6.95, 3.12]], 0.5, clay);

    // Barrel, gas block and the tube above it
    const axis = (v) => { const g = part(); g.position.y = -v; g.rotation.z = Math.PI / 8; return g; }; // octagons with a corner on top
    const barrel = axis(0.57);
    tube(0.295, 0.295, -4.58, -3.4, 0, black, barrel, true); socket(0.295, 0.21, 0.5, -4.58, 0, -1, bore, pad, barrel);
    tube(0.29, 0.29, -3.46, -3.39, 0, black, barrel); tube(0.24, 0.24, -3.4, -1.2, 0, black, barrel);
    tube(0.3, 0.28, -1.24, 0.02, 0, black, barrel); block(0.3, 0.1, 0.5, -1.0, 0, black);
    tube(0.19, 0.19, -1.1, 0.04, 0, black, axis(0.1));

    // Sights: post in a ring at the front, plain ring at the back
    block(0.36, -0.28, 0.1, -0.55, 0, black); block(0.27, -0.6, -0.27, -0.5, -0.1, black);
    ring(0.35, 0.285, -0.41, -0.15, SIGHT);
    add(new THREE.ConeGeometry(0.05, 0.3, 4), pad, 0, SIGHT + 0.15, -0.28);
    ring(0.33, 0.275, 6.68, 6.82, SIGHT); block(0.24, -0.57, -0.2, 6.6, 6.84, black);
    add(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 8).rotateZ(Math.PI / 2), black, -0.32, -0.36, 6.7);

    // Stock
    plate([[6.96, -0.3], [7.1, -0.4], [7.5, -0.4], [7.62, -0.28], [7.62, 1.32], [7.5, 1.42], [6.96, 1.42]], 1.0, pad);
    plate([[7.6, -0.24], [8.5, -0.24], [9.4, 0.1], [9.4, 0.55], [8.9, 0.65], [8.7, 1.33], [7.6, 1.33]], 0.9, tan);
    plate([[8.8, 0.02], [11.3, 0.02], [11.15, 2.54], [9.3, 2.54], [9.0, 1.3]], 0.44, tan);
    plate([[10.2, 0], [11.3, 0], [11.15, 2.5], [9.95, 1.3]], 0.8, tan);
    plate([[11.28, -0.22], [11.95, -0.28], [11.6, 0.65], [11.6, 1.75], [11.8, 2.72], [9.3, 2.7], [9.3, 2.54], [11.13, 2.54]], 0.9, pad);

    // Curved magazine with three grooves down each side and a flared base
    this.mag = part();
    plate([[3.5, 1.6], [4.95, 1.6], [4.91, 2.0], [4.75, 2.7], [4.5, 3.36], [3.02, 3.16], [3.3, 2.5]], 0.72, pad, { parent: this.mag });
    plate([[3.04, 3.1], [4.5, 3.3], [4.62, 3.52], [4.56, 3.84], [2.78, 3.6], [2.8, 3.32]], 0.9, black, { parent: this.mag });
    both((s) => { for (const o of [0, 0.36, 0.72]) plate([[3.98 + o, 1.95], [4.1 + o, 1.95], [3.94 + o, 2.65], [3.68 + o, 3.2], [3.56 + o, 3.2], [3.82 + o, 2.65]], 0.02, bore, { x: s * 0.36, parent: this.mag }); });

    // Charging handle, pulled at the end of a reload
    this.bolt = part();
    add(new THREE.CylinderGeometry(0.19, 0.19, 0.42, 8).rotateZ(Math.PI / 2), black, -0.64, -0.05, 3.4, this.bolt);

    this.rightHand = part();
    add(new THREE.CapsuleGeometry(0.42, 0.75, 4, 12), glove, 0.2, 2.3, 7.5, this.rightHand).rotation.x = 0.15;
    add(new THREE.CapsuleGeometry(0.5, 5, 4, 12), sleeve, 1.5, 4.1, 10, this.rightHand).rotation.set(0.95, 0, 0.45);
    this.leftHand = part();
    add(new THREE.CapsuleGeometry(0.42, 0.8, 4, 12).rotateX(Math.PI / 2), glove, -0.12, 1.45, 1.5, this.leftHand);
    add(new THREE.CapsuleGeometry(0.5, 6, 4, 12), sleeve, -1.7, 3.5, 4.2, this.leftHand).rotation.set(1.0, 0, -0.5);
  }
}

// The sniper, traced from its reference picture.
import * as THREE from 'three';
import { Viewmodel } from './viewmodel.js';

// Proportions recovered from the reference picture. One unit is the height of the front grip;
// u runs from the front of the stock (0) back to the butt (10.4), v runs down from its top edge.
const WIDTH = 1.15;
const STOCK = [
  [0, 0], [3.64, 0], [3.8, 0.14], [5.02, 0.14], [5.14, 0.02], [6.33, 0.02], [6.58, 0.27], [9.55, 0.28], [9.6, 2.62],
  [9.02, 2.62], [8.72, 2.03], [8.19, 2.03], [7.58, 3.06], [6.18, 3.06], [5.95, 2.67], [5.9, 1.98], [5.6, 1.53], [3.99, 1.53], [3.05, 1], [0, 1],
];
const THUMBHOLE = [[6.82, 0.84], [7.36, 0.85], [7.59, 1.07], [7.65, 1.73], [7.35, 2.21], [6.59, 2.22], [6.26, 1.66], [6.29, 1.33]];
const SCOPE_V = -1.13;

function glass() { // a bit of sky for the lenses to reflect
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const f = g.createLinearGradient(0, 0, 0, 64);
  f.addColorStop(0, '#4d7fb8'); f.addColorStop(0.6, '#93bce0'); f.addColorStop(0.85, '#e6e8f2'); f.addColorStop(1, '#5c6f8c');
  g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#46586f'; g.beginPath(); g.moveTo(30, 64); g.lineTo(44, 48); g.lineTo(42, 58); g.lineTo(64, 54); g.lineTo(64, 64); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Rifle extends Viewmodel {
  constructor(stage) {
    super(stage, { width: WIDTH, muzzle: [-5.95, 0.1], sight: SCOPE_V, aimZ: -0.23, bolt: true, recoil: 1 });
    const { add, tube, block, plate, socket, pinAt, part, gun } = this.kit;
    const { black, pad, grey, glove, sleeve, bore } = this.mats;
    const green = this.lambert(0x4a8a33); const lens = new THREE.MeshBasicMaterial({ map: glass() });

    // Stock
    plate(STOCK, WIDTH, green, { hole: THUMBHOLE });
    block(WIDTH + 0.06, 0.27, 0.58, 0.44, 3.22, pad);
    pinAt(0.2, 0.73, 0.18); pinAt(3.98, 1.24, 0.17); pinAt(5.58, 1.22, 0.16); pinAt(6.28, 2.7, 0.15);
    block(WIDTH + 0.1, 0.18, 2.8, 9.6, 9.72, bore); block(WIDTH + 0.06, 0.14, 2.88, 9.72, 10.15, pad);
    plate([[6.45, 0.35], [6.45, 0.06], [7.5, -0.2], [9.0, -0.14], [9.3, 0.1], [9.3, 0.35]], 0.72, pad);

    // Barrel, muzzle and receiver
    tube(0.36, 0.39, -4.8, 0.3, 0.1, black); tube(0.36, 0.36, 0.3, 6.2, 0.1, black);
    tube(0.47, 0.47, -5.37, -4.76, 0.1, black); tube(0.385, 0.385, -5.95, -5.37, 0.1, black, gun, true);
    socket(0.385, 0.29, 0.5, -5.95, 0.1, -1, bore, pad);
    tube(0.44, 0.44, 3.35, 3.5, 0.1, pad); tube(0.4, 0.4, 3.5, 5.75, 0.1, black); tube(0.41, 0.41, 5.75, 5.95, 0.1, grey);

    // Scope
    const sv = SCOPE_V;
    tube(0.69, 0.66, 0.76, 2.35, sv, black, gun, true); tube(0.67, 0.36, 2.33, 2.8, sv, black); tube(0.34, 0.34, 2.8, 5.2, sv, black);
    tube(0.34, 0.5, 5.2, 5.55, sv, black); tube(0.5, 0.5, 5.55, 6.4, sv, black, gun, true);
    socket(0.69, 0.52, 0.16, 0.76, sv, -1, lens, pad); socket(0.5, 0.39, 0.12, 6.4, sv, 1, lens, pad);
    block(0.5, sv + 0.2, 0, 2.9, 5.25, pad);
    for (const u of [3.72, 4.92]) {
      tube(0.43, 0.43, u - 0.08, u + 0.08, sv, grey);
      for (const x of [-0.35, 0.35]) block(0.12, sv, 0.02, u - 0.08, u + 0.08, grey, x);
    }
    const knob = (x, v, u, side) => {
      const g = new THREE.CylinderGeometry(0.25, 0.25, 0.22, 8); const st = new THREE.CylinderGeometry(0.11, 0.11, 0.3, 8);
      if (side) { g.rotateZ(Math.PI / 2); st.rotateZ(Math.PI / 2); }
      add(g, grey, x, v, u); add(st, pad, side ? x + 0.2 : x, side ? v : v + 0.2, u);
    };
    knob(0, sv - 0.66, 3.72, false); knob(-0.68, sv - 0.12, 4.92, true);

    // Magazine: dark body, ribbed grey sides, flared base
    this.mag = part();
    block(0.74, 1.4, 2.75, 4.02, 5.12, pad, 0, this.mag);
    for (const [u0, u1] of [[4.06, 4.3], [4.4, 4.76], [4.86, 5.1]]) block(0.82, 1.45, 2.66, u0, u1, grey, 0, this.mag);
    plate([[4.04, 2.6], [5.12, 2.6], [5.24, 2.74], [5.28, 3.02], [3.95, 3.02], [3.98, 2.74]], 0.82, grey, { parent: this.mag });
    block(0.78, 2.72, 3.0, 3.86, 4.0, pad, 0, this.mag);

    // Bolt, on the right-hand side
    this.bolt = part(); this.bolt.position.set(0, -0.1, 0);
    tube(0.2, 0.2, 5.9, 6.9, 0, grey, this.bolt);
    add(new THREE.CylinderGeometry(0.075, 0.075, 0.6, 8).rotateZ(Math.PI / 2 - 0.35), grey, 0.55, 0.12, 6.2, this.bolt);
    add(new THREE.SphereGeometry(0.17, 10, 8), pad, 0.88, 0.24, 6.2, this.bolt);

    this.rightHand = part();
    add(new THREE.CapsuleGeometry(0.42, 0.75, 4, 12), glove, 0.28, 1.75, 6.75, this.rightHand).rotation.x = 0.15;
    add(new THREE.CapsuleGeometry(0.5, 5, 4, 12), sleeve, 1.5, 3.5, 9.3, this.rightHand).rotation.set(0.95, 0, 0.45);
    this.leftHand = part();
    add(new THREE.CapsuleGeometry(0.42, 0.8, 4, 12).rotateX(Math.PI / 2), glove, -0.12, 1.2, 1.7, this.leftHand);
    add(new THREE.CapsuleGeometry(0.5, 6, 4, 12), sleeve, -1.7, 3.2, 4.4, this.leftHand).rotation.set(1.0, 0, -0.5);
  }
}

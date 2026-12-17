// What both guns share: the first-person pass, building helpers, and how the gun moves in your hands.
// Drawn in its own pass so it never clips into walls.
import * as THREE from 'three';

const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
// 0 -> 1 -> 0 over [a, d], flat between b and c
const pulse = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));

export const UNIT = 0.06; // metres per model unit
const PIVOT = 5; // the u that sits at the model's origin

export function makeStage() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.01, 10);
  const key = new THREE.DirectionalLight(0xfff4e6, 2.3); key.position.set(-0.8, 1.4, 0.5);
  scene.add(key, new THREE.HemisphereLight(0xc3d4ff, 0x77738c, 1.7));
  return { scene, camera };
}

export class Viewmodel {
  // muzzle: [u, v]. sight: the v you look along when aiming. aimZ: how far in front of the eye the gun sits then.
  // bolt: works the bolt after each shot. irons: the gun stays on screen while aiming. recoil: how hard it jumps.
  constructor({ scene, camera }, opts) {
    this.scene = scene; this.camera = camera; this.opts = opts;
    this.muzzleAt = new THREE.Vector3(0, -opts.muzzle[1], opts.muzzle[0] - PIVOT).multiplyScalar(UNIT);
    const lambert = this.lambert = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
    this.mats = {
      black: lambert(0x2c3340), pad: lambert(0x222836), grey: lambert(0x76828e), glove: lambert(0x1f2530), sleeve: lambert(0x3b4254),
      bore: new THREE.MeshBasicMaterial({ color: 0x05060a, side: THREE.DoubleSide }),
    };
    const pin = lambert(0x9aa3c6); const { bore } = this.mats; const { width } = opts;
    const root = this.root = new THREE.Group(); root.visible = false;
    const gun = new THREE.Group(); gun.scale.setScalar(UNIT); root.add(gun);
    const part = (parent = gun) => { const g = new THREE.Group(); parent.add(g); return g; };
    const add = (geo, mat, x, v, u, parent = gun) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, -v, u - PIVOT); parent.add(m); return m; };
    // Eight-sided like the reference, but shaded smoothly along the length
    const tube = (r0, r1, u0, u1, v, mat, parent, open = false) => add(
      new THREE.CylinderGeometry(r1, r0, u1 - u0, 8, 1, open).rotateX(Math.PI / 2).rotateZ(Math.PI / 8), mat, 0, v, (u0 + u1) / 2, parent);
    const block = (w, v0, v1, u0, u1, mat, x = 0, parent = gun) => add(new THREE.BoxGeometry(w, v1 - v0, u1 - u0), mat, x, (v0 + v1) / 2, (u0 + u1) / 2, parent);
    const plate = (pts, w, mat, { hole, x = 0, parent = gun } = {}) => {
      const path = (o, list) => { list.forEach(([u, v], i) => (i ? o.lineTo(u, -v) : o.moveTo(u, -v))); o.closePath(); return o; };
      const shape = path(new THREE.Shape(), pts); if (hole) shape.holes.push(path(new THREE.Path(), hole));
      return add(new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), mat, x, 0, 0, parent);
    };
    // A hollow end: rim, recess, then whatever sits at the bottom of it. side -1 faces forward, 1 back.
    const socket = (r, inner, depth, u, v, side, floor, rim, parent = gun) => {
      const turn = (g) => (side < 0 ? g.rotateY(Math.PI) : g);
      add(turn(new THREE.RingGeometry(inner, r, 8, 1, Math.PI / 8)), rim, 0, v, u + side * 0.004, parent);
      tube(inner, inner, Math.min(u, u - side * depth), Math.max(u, u - side * depth), v, bore, parent, true);
      add(turn(new THREE.CircleGeometry(inner, 8, Math.PI / 8)), floor, 0, v, u - side * depth + side * 0.01, parent);
    };
    const pinAt = (u, v, r) => add(new THREE.CylinderGeometry(r, r, width + 0.07, 12).rotateZ(Math.PI / 2), pin, 0, v, u);
    this.kit = { add, tube, block, plate, socket, pinAt, part, gun };

    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true }));
    root.add(this.flash); this.flash.position.copy(this.muzzleAt); this.flash.position.z -= 0.05;
    this.flash.scale.set(1, 1, 1.9).multiplyScalar(opts.flash ?? 1); this.flash.visible = false;
    scene.add(root);
    this.sway = { x: 0, y: 0 }; this.kick = 0; this.sinceFire = 9; this.walk = 0; this.stow = 0; this.slide = 0;
  }

  // Where the muzzle appears on screen, so the tracer can start there
  muzzle(out) { this.root.updateWorldMatrix(true, false); return out.copy(this.muzzleAt).applyMatrix4(this.root.matrixWorld).project(this.camera); }

  fire() { this.sinceFire = 0; this.kick = 1; this.flash.visible = true; }
  hide() { this.root.visible = false; this.stow = 1; this.kick = 0; this.cancel(); } // comes up from below next time
  cancel() { this.sinceFire = 9; this.flash.visible = false; } // drop the bolt animation
  turn(dx, dy) { this.sway.x += dx; this.sway.y += dy; }

  update(dt, gun, speed, calm, sliding, stowed) {
    this.stow = Math.max(0, Math.min(1, this.stow + (stowed ? dt / 0.07 : -dt / 0.16)));
    this.slide += ((sliding ? 1 : 0) - this.slide) * (1 - Math.exp(-12 * dt));
    this.sinceFire += dt;
    this.kick *= Math.exp(-dt * 9);
    this.sway.x *= Math.exp(-dt * 11); this.sway.y *= Math.exp(-dt * 11);
    this.walk += dt * speed * 1.75;
    if (calm || this.sinceFire > (this.opts.flashTime ?? 0.045)) this.flash.visible = false;
    const a = ease(gun.scope); const { sight, aimZ, bolt, irons, recoil } = this.opts;
    const loose = irons ? 1 - a : 1; // sights have to stay on the crosshair, so aiming holds the gun steady
    const clamp = (x) => Math.max(-0.07, Math.min(0.07, x));
    const bob = calm ? 0 : Math.min(1, speed / 6) * (1 - a);

    const t = this.sinceFire;
    const cyc = bolt && (gun.mag > 0 || t < 1.4) ? t : 9;
    const lift = pulse(cyc, 0.34, 0.5, 0.92, 1.1); const back = pulse(cyc, 0.48, 0.66, 0.72, 0.94);
    if (bolt) { this.bolt.rotation.z = lift * 1.0; this.bolt.position.z = back * 1.3; }
    const grab = pulse(cyc, 0.2, 0.38, 1.0, 1.25);
    this.rightHand.position.set(grab * 0.75, grab * 1.55, -grab * 0.5 + back * 1.3);

    // The reload animation is stretched to whichever reload time applies
    let r = 0; let drop = 0; let dip = 0;
    if (gun.reloading) {
      r = 1 - gun.reloadLeft / gun.reloadTotal;
      dip = pulse(r, 0, 0.16, 0.84, 1); drop = pulse(r, 0.16, 0.34, 0.46, 0.66);
    }
    if (!bolt) this.bolt.position.z = pulse(r, 0.8, 0.88, 0.9, 0.94) * 1.1;
    this.mag.position.y = -drop * 4; this.mag.visible = !(r > 0.34 && r < 0.46);
    const [gu, gv] = this.opts.grab ?? [2.9, 1.6]; // from where the left hand rests to the magazine
    this.leftHand.position.set(dip * 0.1, -drop * 4 - dip * gv, dip * gu);

    this.root.position.set(
      0.17 * (1 - a) + clamp(this.sway.x * 0.35) * loose + Math.sin(this.walk) * 0.006 * bob,
      -0.175 + (sight * UNIT + 0.175) * a + clamp(-this.sway.y * 0.35) * loose - Math.abs(Math.cos(this.walk)) * 0.008 * bob - dip * 0.03 - ease(this.stow) * 0.5,
      -0.5 + (aimZ + 0.5) * a + this.kick * 0.075 * recoil,
    );
    this.root.rotation.set(this.kick * 0.1 * recoil * loose + dip * 0.28 - lift * 0.02, 0.05 * (1 - a) + clamp(this.sway.x) * loose, this.slide * 0.3 * (1 - a) + dip * 0.4 + lift * 0.05 * (1 - a));
    this.root.visible = (irons || gun.scope < 0.85) && this.stow < 1;
  }
}

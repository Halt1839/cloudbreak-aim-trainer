// What the melee models share: materials, the hand and forearm, coming out and going away.
import * as THREE from 'three';

const ELBOW = new THREE.Vector3(0.5, -0.75, -0.1);
export const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// Triangles from quads between pairs of outlines, shaded flat
export function strips(rows) {
  const pos = [];
  const tri = (a, b, c) => pos.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  for (const [a, b] of rows) for (let i = 1; i < a.length; i++) { tri(a[i - 1], b[i - 1], b[i]); tri(a[i - 1], b[i], a[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

export class MeleeModel {
  constructor(scene) {
    const mat = this.mat = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
    const root = this.root = new THREE.Group();
    this.add = (g, m) => { const k = new THREE.Mesh(g, m); root.add(k); return k; };
    this.fist = this.add(new THREE.CapsuleGeometry(0.04, 0.05, 4, 12), mat(0x1f2530));
    // The forearm always runs from the hand to an elbow off screen, whatever the weapon is doing
    this.elbow = ELBOW.clone();
    this.arm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.04, 1, 12).translate(0, 0.5, 0).rotateX(Math.PI / 2), mat(0x3b4254)); scene.add(this.arm);
    root.rotation.order = 'YXZ'; scene.add(root);
    this.hide();
  }

  hide() { this.shown = 0; this.arm.visible = this.root.visible = false; }

  // Returns false while there is nothing to draw
  show(dt, melee) {
    this.shown = Math.max(0, Math.min(1, this.shown + (melee.out ? dt / 0.05 : -dt / 0.12)));
    return this.arm.visible = this.root.visible = this.shown > 0;
  }

  reach() { const r = this.root.position; this.arm.position.copy(r); this.arm.lookAt(this.elbow); this.arm.scale.z = r.distanceTo(this.elbow); }
}

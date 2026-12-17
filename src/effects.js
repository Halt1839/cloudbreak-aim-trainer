// Tracers, impact marks and debris. Everything is pooled; nothing allocates per shot.
import * as THREE from 'three';

const N = 180; const MARKS = 40;
const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const s = new THREE.Vector3(); const p = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class Effects {
  constructor(scene) {
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ emissive: 0x222222 }), N);
    this.bits.castShadow = true; this.bits.frustumCulled = false;
    this.state = Array.from({ length: N }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0, spin: 0, floor: 0 }));
    this.marks = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.045, 14),
      new THREE.MeshBasicMaterial({ color: 0x2b3152, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MARKS,
    );
    this.marks.frustumCulled = false;
    this.tracer = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
      new THREE.MeshBasicMaterial({ color: 0x2f6fd6, transparent: true, depthWrite: false }),
    );
    this.tracer.frustumCulled = false; this.tracer.visible = false; this.tracerLife = 0;
    scene.add(this.bits, this.marks, this.tracer);
    this.reset();
  }

  reset() {
    this.next = 0; this.nextMark = 0; this.tracer.visible = false;
    for (let i = 0; i < N; i++) { this.state[i].life = 0; this.bits.setMatrixAt(i, HIDE); this.bits.setColorAt(i, new THREE.Color(1, 1, 1)); }
    for (let i = 0; i < MARKS; i++) this.marks.setMatrixAt(i, HIDE);
    this.bits.instanceMatrix.needsUpdate = this.marks.instanceMatrix.needsUpdate = true;
  }

  burst(at, n, colors, { speed = 3, size = 0.07, life = 0.7, push = null, spread = 0.1, floor = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const k = this.next; this.next = (k + 1) % N;
      const b = this.state[k];
      b.life = b.max = life * (0.6 + Math.random() * 0.6);
      b.p.set(at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread * 3, at.z + (Math.random() - 0.5) * spread);
      b.v.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(speed * 1.6);
      if (push) b.v.addScaledVector(push, speed * (0.4 + Math.random() * 0.8));
      b.size = size * (0.5 + Math.random()); b.spin = Math.random() * 9; b.floor = floor;
      this.bits.setColorAt(k, colors[i % colors.length]);
    }
    this.bits.instanceColor.needsUpdate = true;
  }

  mark(at, n) {
    const i = this.nextMark; this.nextMark = (i + 1) % MARKS;
    q.setFromUnitVectors(Z, n); p.copy(at).addScaledVector(n, 0.004);
    this.marks.setMatrixAt(i, m4.compose(p, q, s.setScalar(1)));
    this.marks.instanceMatrix.needsUpdate = true;
  }

  trace(from, to, width = 1) {
    this.width = width;
    this.tracer.position.copy(from); this.tracer.lookAt(to);
    this.len = from.distanceTo(to); this.tracerLife = 0.32; this.tracer.visible = true;
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < N; i++) {
      const b = this.state[i]; if (b.life <= 0) continue;
      any = true; b.life -= dt;
      if (b.life <= 0) { this.bits.setMatrixAt(i, HIDE); continue; }
      b.v.y -= 20 * dt; b.p.addScaledVector(b.v, dt);
      if (b.p.y < b.floor + 0.03) { b.p.y = b.floor + 0.03; b.v.y *= -0.35; b.v.x *= 0.6; b.v.z *= 0.6; }
      const a = b.life * 7 + b.spin;
      q.set(Math.sin(a), Math.cos(a * 0.7), Math.sin(a * 0.4), Math.cos(a)).normalize();
      this.bits.setMatrixAt(i, m4.compose(b.p, q, s.setScalar(b.size * Math.min(1, (b.life / b.max) * 2))));
    }
    if (any) this.bits.instanceMatrix.needsUpdate = true;
    if (this.tracer.visible) {
      this.tracerLife -= dt;
      const k = Math.max(0, this.tracerLife / 0.32);
      this.tracer.visible = k > 0;
      this.tracer.material.opacity = k * 0.65;
      const w = (0.006 + 0.01 * k) * this.width; this.tracer.scale.set(w, w, this.len);
    }
  }
}

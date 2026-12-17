import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { castRay, isSolid, CLIMBABLE } from './arena.js';

const R = 0.35; const HEIGHT = 1.75;
export const EYE = 1.62;
const SPEED = 6; const SCOPED_SPEED = 3; export const GRAVITY = 30; // m/s², about three times real life, which is what makes a shooter feel grounded
const JUMP = 7.9; // just over a metre high
const MAX_FALL = 32;
const LOW_HEIGHT = 1.1; const LOW_EYE = 0.95; const CRAWL = 4;
const CLIMB = 5; const MANTLE = 1.3; // climb speed; ledges this far above your feet need no held key
export const SLIDE = { speed: 10.5, endSpeed: 5, time: 0.75, cooldown: 0.35 };
const STEP = 1 / 120;
const PROBE = new THREE.Vector3(0, -0.06, 0);
const v = new THREE.Vector3(); const wish = new THREE.Vector3(); const flat = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(tree) {
    this.tree = tree;
    this.body = new Capsule(new THREE.Vector3(), new THREE.Vector3(), R);
    this.probe = new Capsule(new THREE.Vector3(), new THREE.Vector3(), R);
    this.vel = new THREE.Vector3();
    this.ground = new THREE.Vector3(0, 1, 0);
    this.eye = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.grounded = false; this.sinceJump = 1; this.left = 0;
    this.slideQueued = 0; this.slideLeft = 0; this.slideWait = 0; this.slideDir = new THREE.Vector3();
    this.low = false; this.eyeHeight = EYE;
    this.onSlide = () => {};
    this.climbing = false; this.holdOff = false;
    this.zMax = Infinity; // the fly trainer keeps you on one side of a line
    this.dashLeft = 0; this.dashDir = new THREE.Vector3(); this.dashSpec = null;
    this.jumpQueued = 0; // seconds a tap of the jump key stays valid
  }

  place({ x, y, z }, yaw) {
    this.spawn = { x, y, z }; this.spawnYaw = yaw;
    this.body.start.set(x, y + R, z); this.body.end.set(x, y + HEIGHT - R, z);
    this.climbing = this.holdOff = false; this.dashLeft = 0;
    this.low = false; this.eyeHeight = EYE; this.slideLeft = this.slideWait = this.slideQueued = this.jumpQueued = 0;
    this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.left = 0;
    this.syncEye();
  }

  syncEye() { this.eye.copy(this.body.start); this.eye.y += this.eyeHeight - R; }
  get dashing() { return this.dashLeft > 0; }

  // Burst in the direction you're looking, straight up included. Flat ones are a step forward along the ground.
  dash(spec) {
    if (this.sliding) this.endSlide();
    this.dashSpec = spec; this.dashLeft = spec.dashTime;
    if (spec.flat) { this.dashDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); return; }
    const c = Math.cos(this.pitch);
    this.dashDir.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c);
    if (this.grounded && this.dashDir.y < 0) this.dashDir.setY(0).normalize(); // don't waste it on the floor
    if (this.dashDir.lengthSq() < 0.1) this.dashDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.grounded = false;
  }

  get sliding() { return this.slideLeft > 0; }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy));
  }

  // Fixed steps keep movement identical at 60 and 240 fps; the leftover is drawn by extrapolation.
  update(dt, keys, scope) {
    this.left = Math.min(this.left + dt, 0.1);
    while (this.left >= STEP) { this.step(STEP, keys, scope); this.left -= STEP; }
    this.eyeHeight += ((this.low ? LOW_EYE : EYE) - this.eyeHeight) * (1 - Math.exp(-14 * dt));
    this.syncEye();
    this.eye.addScaledVector(this.vel, this.left);
    if (this.eye.y < -20) this.place(this.spawn, this.spawnYaw);
  }

  crouch(low) {
    this.low = low;
    this.body.end.y = this.body.start.y + (low ? LOW_HEIGHT : HEIGHT) - 2 * R;
  }

  // Is there headroom to stand up? (There isn't inside the window openings.)
  canStand() {
    const { x, y, z } = this.body.end; const need = HEIGHT - LOW_HEIGHT + R;
    return [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]].every(([a, b]) => !castRay(x + a * 0.9, y, z + b * 0.9, 0, 1, 0, need));
  }

  fits(dx, dz, height) {
    const c = this.probe; c.copy(this.body);
    c.end.y = c.start.y + height - 2 * R; c.translate(v.set(dx, 0.02, dz));
    const hit = this.tree.capsuleIntersect(c);
    return !hit || hit.depth < 0.02;
  }

  // What is the player pushing against? `dir` is the unit direction they want to go.
  //   wall: something climbable at leg or chest height   ledge: its top is within easy reach
  //   tight: there's a gap ahead that only fits if you duck
  ahead(dir) {
    const out = { wall: false, ledge: false, tight: false };
    if (dir.lengthSq() === 0 || this.sliding) return out;
    const { x, y, z } = this.body.start; const feet = y - R;
    let n = null;
    for (const h of [0.05, 0.7, 1.2, 1.65]) {
      const hit = castRay(x, feet + h, z, dir.x, 0, dir.z, 1, CLIMBABLE);
      if (!hit || Math.abs(hit.n[1]) > 0.2) continue;
      const push = -(dir.x * hit.n[0] + dir.z * hit.n[2]);
      if (push < 0.4 || hit.t * push > R + 0.12) continue;
      n ??= hit.n; if (h < 1) out.wall = true;
    }
    if (!n) return out;
    const px = x - n[0] * (R + 0.3); const pz = z - n[2] * (R + 0.3); const top = feet + MANTLE;
    if (!isSolid(px, top, pz)) {
      const down = castRay(px, top, pz, 0, -1, 0, MANTLE);
      out.ledge = !!down && down.n[1] > 0.6;
    }
    out.tight = !this.fits(-n[0] * 0.45, -n[2] * 0.45, HEIGHT) && this.fits(-n[0] * 0.45, -n[2] * 0.45, LOW_HEIGHT);
    return out;
  }

  step(dt, keys, scope) {
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const sy = Math.sin(this.yaw); const cy = Math.cos(this.yaw);
    wish.set(-sy * f + cy * s, 0, -cy * f - sy * s);
    if (wish.lengthSq() > 0) wish.normalize();
    const front = this.ahead(wish); const { x: wx, z: wz } = wish;
    if (!keys.Space) this.holdOff = false;
    this.slideQueued -= dt; this.slideWait -= dt;
    if (this.slideQueued > 0 && this.grounded && !this.sliding && this.slideWait <= 0) {
      // Slides the way you're moving, or the way you're facing from a standstill
      this.slideDir.copy(wish); if (wish.lengthSq() === 0) this.slideDir.set(-sy, 0, -cy);
      this.slideLeft = SLIDE.time; this.slideQueued = 0; this.crouch(true); this.onSlide();
    }
    wish.multiplyScalar(this.low ? CRAWL : SPEED + (SCOPED_SPEED - SPEED) * scope);

    this.sinceJump += dt; this.jumpQueued -= dt;
    if (this.sliding) {
      this.slideLeft -= dt;
      if (!this.sliding || !this.grounded) this.endSlide();
      else {
        const left = this.slideLeft / SLIDE.time;
        wish.copy(this.slideDir).multiplyScalar(SLIDE.endSpeed + (SLIDE.speed - SLIDE.endSpeed) * left);
      }
    }
    if (front.tight) this.crouch(true);
    else if (this.low && !this.sliding && this.canStand()) this.crouch(false);
    if (this.grounded) {
      const k = this.sliding ? 1 - Math.exp(-40 * dt) : 1 - Math.exp(-16 * dt);
      const speed = wish.length();
      // Follow the slope so ramps neither slow you down nor launch you
      wish.addScaledVector(this.ground, -wish.dot(this.ground));
      if (speed > 0) wish.setLength(speed);
      this.vel.lerp(wish, k);
      if ((keys.Space && !this.holdOff) || this.jumpQueued > 0) { this.vel.y = JUMP; this.grounded = false; this.sinceJump = 0; this.jumpQueued = 0; if (this.sliding) this.endSlide(); }
    } else {
      this.vel.y = Math.max(-MAX_FALL, this.vel.y - GRAVITY * dt);
      if (wish.lengthSq() > 0) {
        const k = 1 - Math.exp(-4 * dt);
        this.vel.x += (wish.x - this.vel.x) * k; this.vel.z += (wish.z - this.vel.z) * k;
      }
    }
    // Climb while airborne: hold jump for tall blocks, low ledges just need you to keep pushing forward
    const climb = !this.grounded && front.wall && (front.ledge || (keys.Space && !this.holdOff));
    if (climb) this.vel.y = Math.max(this.vel.y, CLIMB);
    else if (this.climbing) { // over the top: step forward instead of shooting upward
      this.vel.y = Math.min(this.vel.y, 2); this.vel.x = wx * CRAWL; this.vel.z = wz * CRAWL;
      this.holdOff = true; // jump has to be let go before it works again
    }
    this.climbing = climb;
    if (this.dashing) {
      this.dashLeft -= dt;
      const speed = this.dashing ? this.dashSpec.dashSpeed : this.dashSpec.dashExit;
      if (!this.dashSpec.flat) { this.sinceJump = 0; this.jumpQueued = 0; this.vel.copy(this.dashDir).multiplyScalar(speed); }
      else if (this.grounded) this.vel.copy(this.dashDir).addScaledVector(this.ground, -this.dashDir.dot(this.ground)).setLength(speed);
      else { this.vel.x = this.dashDir.x * speed; this.vel.z = this.dashDir.z * speed; } // jumping and falling carry on as usual
    }
    this.body.translate(v.copy(this.vel).multiplyScalar(dt));

    if (this.body.start.z > this.zMax - R) {
      this.body.translate(v.set(0, 0, this.zMax - R - this.body.start.z)); this.vel.z = Math.min(0, this.vel.z);
    }

    const was = this.grounded;
    this.grounded = false;
    for (let i = 0; i < 3; i++) {
      const hit = this.tree.capsuleIntersect(this.body);
      if (!hit || hit.depth < 1e-6) break;
      this.body.translate(v.copy(hit.normal).multiplyScalar(hit.depth));
      const into = this.vel.dot(hit.normal);
      if (into < 0) this.vel.addScaledVector(hit.normal, -into);
      if (hit.normal.y > 0.6 && this.sinceJump > 0.1) { this.grounded = true; this.ground.copy(hit.normal); }
    }
    if (this.sliding && this.sinceJump > 0.1) { // hug the ground, so a fast slide follows ramps instead of flying off them
      const { x, y, z } = this.body.start; const hit = castRay(x, y, z, 0, -1, 0, 2);
      const gap = hit && hit.t - R / hit.n[1];
      if (hit && hit.n[1] > 0.6 && gap < 0.25) {
        if (gap > 0) this.body.translate(v.set(0, -gap, 0));
        this.grounded = true; this.ground.set(hit.n[0], hit.n[1], hit.n[2]);
      }
    }
    if (!this.grounded && this.sinceJump > 0.1 && (was || this.vel.y <= 0)) {
      this.probe.copy(this.body); this.probe.translate(PROBE);
      const hit = this.tree.capsuleIntersect(this.probe);
      if (hit && hit.normal.y > 0.6) { this.grounded = true; this.ground.copy(hit.normal); }
    }
    if (this.dashing && this.vel.length() < this.dashSpec.dashSpeed * 0.3) { this.dashLeft = 0; if (!this.dashSpec.flat) this.vel.y = Math.min(this.vel.y, 0); } // hit something head on
    if (was && !this.grounded && this.sinceJump > 0.1) { this.vel.y = Math.min(0, this.vel.y); this.ground.copy(flat); }
    // Running into a wall stops the slide
    if (this.sliding && this.slideLeft < SLIDE.time - 0.1 && this.vel.length() < 2.5) this.endSlide();
  }

  endSlide() { this.slideLeft = 0; this.slideWait = SLIDE.cooldown; }
}

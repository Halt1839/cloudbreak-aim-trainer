import * as THREE from 'three';
import { canSee, isClear, LEDGES } from './arena.js';
import { TILE, W, D } from './layout.js';
import { GRAVITY } from './player.js';
import { FLY, fly, launch } from './fly.js';

export const HP = 150;
// Hitboxes, in metres from the feet. The models are built to these sizes.
export const HEAD = { y: 1.62, r: 0.18 };
export const BODY = { y0: 0.32, y1: 1.2, r: 0.32 };

const MOTION = {
  still: null,
  strafe: { speed: 3.2, min: 0.55, max: 1.5, jump: 0 },
  evasive: { speed: 4.8, min: 0.22, max: 0.8, jump: 0.28 },
};
const RESPAWN = 0.55;
const HIDDEN_LIMIT = 5; // a target out of sight this long moves somewhere useful

const rand = (a, b) => a + Math.random() * (b - a);
const eyeOf = (b) => ({ x: b.x, y: b.y + HEAD.y, z: b.z });
const chestOf = (b) => ({ x: b.x, y: b.y + 0.95, z: b.z });

const mats = {
  body: new THREE.MeshLambertMaterial({ color: 0xe8402c, emissive: 0x50100a }),
  limb: new THREE.MeshLambertMaterial({ color: 0x25325c, emissive: 0x070b18 }),
  head: new THREE.MeshLambertMaterial({ color: 0xffb21f, emissive: 0x573200 }),
  visor: new THREE.MeshLambertMaterial({ color: 0x18213f }),
  flame: new THREE.MeshBasicMaterial({ color: 0xfff1c9 }),
  barBack: new THREE.MeshBasicMaterial({ color: 0x18213f }),
  bar: new THREE.MeshBasicMaterial({ color: 0xe8402c }),
};
const geos = {
  torso: new THREE.CapsuleGeometry(0.25, 0.3, 6, 16),
  hip: new THREE.CapsuleGeometry(0.19, 0.12, 4, 12),
  leg: new THREE.CapsuleGeometry(0.095, 0.52, 4, 10).translate(0, -0.33, 0),
  arm: new THREE.CapsuleGeometry(0.068, 0.4, 4, 8).translate(0, -0.22, 0),
  head: new THREE.SphereGeometry(HEAD.r, 24, 18),
  visor: new THREE.SphereGeometry(HEAD.r * 1.03, 20, 8, -0.95 + Math.PI / 2, 1.9, 1.2, 0.5),
  bar: new THREE.PlaneGeometry(1, 1),
  pack: new THREE.BoxGeometry(0.3, 0.38, 0.14),
  flame: new THREE.ConeGeometry(0.07, 0.5, 8).rotateX(Math.PI).translate(0, -0.25, 0),
};

function model() {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m;
  };
  add(geos.torso, mats.body, 0, 1.06, 0).scale.set(1, 1, 0.8);
  add(geos.hip, mats.limb, 0, 0.78, 0);
  add(geos.head, mats.head, 0, HEAD.y, 0);
  add(geos.visor, mats.visor, 0, HEAD.y, 0);
  g.legs = [add(geos.leg, mats.limb, -0.11, 0.76, 0), add(geos.leg, mats.limb, 0.11, 0.76, 0)];
  g.arms = [add(geos.arm, mats.body, -0.24, 1.27, 0), add(geos.arm, mats.body, 0.24, 1.27, 0)];
  g.arms[0].rotation.z = -0.05; g.arms[1].rotation.z = 0.05;
  g.pack = new THREE.Group(); g.pack.visible = false; g.add(g.pack); // jetpack, fly trainer only
  const pack = add(geos.pack, mats.limb, 0, 1.1, -0.26); g.pack.add(pack);
  g.flames = [-0.09, 0.09].map((x) => { const f = new THREE.Mesh(geos.flame, mats.flame); f.position.set(x, 0.92, -0.26); g.pack.add(f); return f; });
  g.bar = new THREE.Group();
  const back = new THREE.Mesh(geos.bar, mats.barBack); back.scale.set(0.6, 0.075, 1);
  g.fill = new THREE.Mesh(geos.bar, mats.bar); g.fill.position.z = 0.01;
  g.bar.add(back, g.fill); g.bar.position.y = 2.02; g.bar.visible = false;
  g.add(g.bar);
  return g;
}

export class Targets {
  constructor(scene) { this.scene = scene; this.list = []; this.onEscape = this.onLaunch = () => {}; }

  start(count, motion, player) {
    this.clear();
    this.flying = motion === 'fly';
    this.motion = MOTION[motion];
    for (let i = 0; i < count; i++) {
      const b = { model: model(), alive: false, wait: i * 0.12 };
      b.model.visible = false; this.scene.add(b.model); this.list.push(b);
    }
    this.update(0, player);
  }

  clear() { for (const b of this.list) this.scene.remove(b.model); this.list = []; }

  // Sample the arena and keep the spot that's most worth shooting at: in view, in front, not on top of anyone.
  place(b, player) {
    if (this.flying) {
      launch(b);
      Object.assign(b, { alive: true, hp: HP, ledge: null, floor: 0, up: 0, vy: 0, dir: 1, stride: 0, age: 0 });
      b.model.visible = b.model.pack.visible = true; b.model.bar.visible = false; this.onLaunch(b); return;
    }
    const eye = player.eye; let best = null; let top = -Infinity;
    for (let i = 0; i < 40; i++) {
      let s;
      const ledge = Math.random() < 0.1 ? LEDGES[(Math.random() * LEDGES.length) | 0] : null;
      if (ledge) s = { x: rand(ledge.x0 + 0.5, ledge.x1 - 0.5), y: ledge.y, z: ledge.z, ledge };
      else {
        s = { x: rand(-W / 2, W / 2) * TILE, y: 0, z: rand(-D / 2, D / 2) * TILE, ledge: null };
        if (!isClear(s.x, s.z, 0.5)) continue;
      }
      const dx = s.x - eye.x; const dz = s.z - eye.z; const dist = Math.hypot(dx, dz);
      if (dist < 7) continue;
      const facing = (dx * -Math.sin(player.yaw) + dz * -Math.cos(player.yaw)) / dist;
      let score = Math.random() * 1.2 + (canSee(eye, eyeOf(s)) ? 3 : 0) + (canSee(eye, chestOf(s)) ? 2 : 0)
        + (facing > 0.6 ? 1.6 : facing > 0 ? 0.6 : 0);
      for (const o of this.list) if (o !== b && o.alive && Math.hypot(o.x - s.x, o.z - s.z) < 2.5) score -= 2;
      if (score > top) { top = score; best = s; }
    }
    if (!best) return; // try again next frame
    Object.assign(b, best, {
      alive: true, hp: HP, dir: Math.random() < 0.5 ? 1 : -1, turn: 0, vy: 0, up: 0, hidden: 0, look: Math.random(),
      stride: Math.random() * 6, age: 0, floor: best.y,
    });
    b.model.visible = true; b.model.bar.visible = false;
  }

  update(dt, player) {
    for (const b of this.list) {
      if (!b.alive) { b.wait -= dt; if (b.wait <= 0) this.place(b, player); if (!b.alive) continue; }
      b.age += dt;
      const dx = player.eye.x - b.x; const dz = player.eye.z - b.z; const l = Math.hypot(dx, dz) || 1;
      let moved = 0;
      const m = this.motion;
      if (this.flying) {
        if (fly(b, dt)) { b.alive = false; b.wait = rand(...FLY.gap); b.model.visible = false; this.onEscape(b); continue; }
      } else if (m) {
        b.turn -= dt;
        if (b.turn <= 0) {
          b.turn = rand(m.min, m.max); b.dir = -b.dir;
          b.drift = rand(-0.45, 0.45);
          if (b.up === 0 && Math.random() < m.jump) b.vy = 7.4;
        }
        // Sideways to the player, with a little drift so paths aren't predictable arcs
        let mx = (-dz / l) * b.dir + (dx / l) * b.drift; let mz = (dx / l) * b.dir + (dz / l) * b.drift;
        if (b.ledge) { mx = Math.sign(mx) || 1; mz = 0; }
        const k = (m.speed * dt) / (Math.hypot(mx, mz) || 1);
        const nx = b.x + mx * k; const nz = b.z + mz * k;
        const ok = b.ledge ? nx > b.ledge.x0 + 0.4 && nx < b.ledge.x1 - 0.4 : isClear(nx, nz, 0.42);
        if (ok) { b.x = nx; b.z = nz; moved = b.dir; } else if (b.ledge || b.turn < m.max - 0.15) { b.dir = -b.dir; b.turn = rand(m.min, m.max); }
        if (b.vy || b.up) { b.vy -= GRAVITY * dt; b.up += b.vy * dt; if (b.up <= 0) { b.up = 0; b.vy = 0; } }
      }
      if (!this.flying) { b.y = b.floor + b.up; b.look -= dt; }
      if (!this.flying && b.look <= 0) { // line of sight only needs checking a few times a second
        b.look = 0.25;
        b.hidden = canSee(player.eye, eyeOf(b)) ? 0 : b.hidden + 0.25;
        if (b.hidden > HIDDEN_LIMIT) { this.place(b, player); continue; }
      }

      const g = b.model;
      g.position.set(b.x, b.y, b.z);
      g.rotation.y = Math.atan2(dx, dz);
      g.scale.setScalar(Math.min(1, 0.4 + b.age * 5));
      b.stride += dt * (moved ? 11 : 0);
      const sw = moved ? Math.sin(b.stride) * 0.3 : 0;
      g.legs[0].rotation.set(0, 0, sw); g.legs[1].rotation.set(0, 0, -sw * 0.8);
      g.arms[0].rotation.x = -sw * 1.6; g.arms[1].rotation.x = sw * 1.6;
      if (this.flying) {
        g.rotation.z = Math.max(-0.35, Math.min(0.35, (-b.vx * dz + b.vz * dx) / l * 0.07)); // lean into turns
        g.legs[0].rotation.set(0.35, 0, 0); g.legs[1].rotation.set(0.15, 0, 0);
        g.flames.forEach((f, i) => { f.scale.y = 0.7 + 0.35 * Math.sin(b.age * 40 + i * 2); });
      }
      g.bar.visible = b.hp < HP;
      if (g.bar.visible) {
        const f = b.hp / HP; g.fill.scale.set(0.57 * f, 0.05, 1); g.fill.position.x = -0.285 * (1 - f);
      }
    }
  }

  // Nearest target hit before `max`. Returns { target, t, head } or null.
  cast(o, d, max) {
    let best = null;
    for (const b of this.list) {
      if (!b.alive) continue;
      const h = raySphere(o, d, b.x, b.y + HEAD.y, b.z, HEAD.r);
      const c = rayCapsule(o, d, b.x, b.y + BODY.y0, b.y + BODY.y1, b.z, BODY.r);
      const t = Math.min(h, c);
      if (t < max) { max = t; best = { target: b, t, head: h <= c }; }
    }
    return best;
  }

  // Everyone a melee hit can reach: close, inside the arc, and not behind cover
  inArc(o, yaw, reach, arc) {
    const cos = Math.cos((arc / 2) * (Math.PI / 180)); const fx = -Math.sin(yaw); const fz = -Math.cos(yaw);
    return this.list.filter((b) => {
      if (!b.alive) return false;
      const dx = b.x - o.x; const dz = b.z - o.z; const flat = Math.hypot(dx, dz);
      const dy = Math.max(b.y - o.y, 0, o.y - (b.y + HEAD.y + HEAD.r));
      if (Math.hypot(Math.max(0, flat - BODY.r), dy) > reach) return false;
      if (arc < 360 && flat > 0.6 && (dx * fx + dz * fz) / flat < cos) return false;
      return canSee(o, chestOf(b)) || canSee(o, eyeOf(b));
    });
  }

  // Returns true if that killed it
  hurt(b, dmg) {
    b.hp -= dmg;
    if (b.hp > 0) return false;
    b.alive = false; b.wait = this.flying ? rand(...FLY.gap) : RESPAWN; b.model.visible = false;
    return true;
  }

  // Where a shot passed relative to the nearest target: metres right of and above its feet
  offset(o, d) {
    let best = null; let min = 1.6;
    for (const b of this.list) {
      if (!b.alive) continue;
      const dx = b.x - o.x; const dz = b.z - o.z; const l = Math.hypot(dx, dz);
      const fwd = (d.x * dx + d.z * dz) / l;
      if (fwd < 0.2) continue;
      const t = l / fwd;
      const right = ((o.x + d.x * t - b.x) * -dz + (o.z + d.z * t - b.z) * dx) / l;
      const up = o.y + d.y * t - b.y;
      const far = Math.hypot(right, Math.max(0, up - 1.8, -up));
      if (far < min) { min = far; best = { right, up }; }
    }
    return best;
  }
}

export function raySphere(o, d, x, y, z, r) {
  const ox = o.x - x; const oy = o.y - y; const oz = o.z - z;
  const b = ox * d.x + oy * d.y + oz * d.z; const c = ox * ox + oy * oy + oz * oz - r * r;
  const q = b * b - c; if (q < 0) return Infinity;
  const t = -b - Math.sqrt(q); return t >= 0 ? t : Infinity;
}

export function rayCapsule(o, d, x, y0, y1, z, r) {
  let best = Math.min(raySphere(o, d, x, y0, z, r), raySphere(o, d, x, y1, z, r));
  const ox = o.x - x; const oz = o.z - z;
  const a = d.x * d.x + d.z * d.z; const b = ox * d.x + oz * d.z; const c = ox * ox + oz * oz - r * r;
  const q = b * b - a * c;
  if (a > 1e-9 && q >= 0) {
    const t = (-b - Math.sqrt(q)) / a; const y = o.y + d.y * t;
    if (t >= 0 && y >= y0 && y <= y1) best = Math.min(best, t);
  }
  return best;
}

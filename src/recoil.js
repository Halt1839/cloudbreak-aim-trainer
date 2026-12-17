// Recoil that really moves your aim: each shot pushes it up, and it settles back once you stop firing.
const RAD = Math.PI / 180;
export const FULL = { up: 0.3, side: 0.14 }; // degrees per shot at 100%. The stat sheet only gives percentages.
const SETTLE_AFTER = 0.11; // seconds without a shot

export class Recoil {
  constructor() { this.reset(); }
  reset() { this.push = { x: 0, y: 0 }; this.climb = { x: 0, y: 0 }; this.since = 9; }

  // amount: 1 is 100%
  kick(amount) {
    if (!amount) return;
    this.push.y += FULL.up * RAD * amount * (0.8 + Math.random() * 0.4);
    this.push.x += FULL.side * RAD * amount * (Math.random() * 2 - 1);
    this.since = 0;
  }

  // Aim you have already pulled back yourself isn't given back a second time
  counter(yaw, pitch) {
    for (const [k, d] of [['x', yaw], ['y', pitch]]) {
      const c = this.climb[k];
      if (c * d < 0) this.climb[k] = Math.abs(d) >= Math.abs(c) ? 0 : c + d;
    }
  }

  // Returns how far to turn this frame, in radians: x is yaw (left is positive), y is pitch (up is positive)
  update(dt) {
    this.since += dt;
    const k = 1 - Math.exp(-45 * dt); const back = this.since > SETTLE_AFTER ? 1 - Math.exp(-9 * dt) : 0;
    const out = {};
    for (const a of ['x', 'y']) {
      const p = this.push[a] * k; this.push[a] -= p; this.climb[a] += p;
      const r = this.climb[a] * back; this.climb[a] -= r;
      out[a] = p - r;
    }
    return out;
  }
}

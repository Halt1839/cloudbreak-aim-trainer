// Melee rules: when it's out, when it swings, when it can use its special move (E). No rendering in here.
export class Melee {
  constructor(spec) {
    this.spec = spec;
    this.out = false;
    this.held = false; // F kept down keeps it out
    this.left = 0;
    this.t = Infinity; // seconds into the current swing
    this.spin = Infinity; // seconds into the current spin, for weapons that have one
    this.wait = 0; // until the special is ready again
    this.buffered = 0;
    this.quick = false; // going straight back to the gun: after a special, or when F cancelled a shot
    this.struck = new Set(); // targets this swing has already hit
    this.spun = new Set(); // and this spin
    this.on = () => {}; // 'out' | 'swing' | 'special' | 'away'
  }

  get hitting() { return this.out && this.t >= this.spec.hitFrom && this.t <= this.spec.hitTo; }
  get spinning() { return this.out && this.spin < (this.spec.spinTime ?? 0); }

  // F: the axe goes straight into its spin, or swings while that's on cooldown. The scythe always swings.
  press(quick) {
    this.held = true;
    if (!this.spec.opensWithSpecial || this.wait > 0) { this.swing(quick); return; }
    this.draw(); this.special();
  }

  draw() { if (!this.out) { this.out = true; this.on('out'); } }

  swing(quick = false) {
    this.quick = quick;
    this.draw();
    this.left = Math.max(this.left, quick ? this.spec.quickStay : this.spec.stay);
    if (this.t < this.spec.swing || this.spinning) { this.buffered = 0.2; return; }
    this.t = 0; this.buffered = 0; this.struck.clear();
    this.on('swing');
  }

  // The scythe's dash or the axe's spin. A swing that's already under way still lands.
  special() {
    if (!this.out || this.wait > 0) return false;
    const { specialCooldown, spinTime, dashTime, specialStay } = this.spec;
    this.wait = specialCooldown;
    this.quick = true; this.buffered = 0;
    this.left = (spinTime ?? dashTime) + specialStay;
    if (spinTime) { this.spin = 0; this.spun.clear(); }
    this.on('special'); return true;
  }

  // Put it away as soon as the current move has landed
  stow() { this.held = false; this.buffered = 0; this.quick = true; this.left = 0; }

  update(dt) {
    this.t += dt; this.spin += dt; this.wait = Math.max(0, this.wait - dt);
    if (this.buffered > 0) { this.buffered -= dt; if (this.t >= this.spec.swing && !this.spinning) this.swing(); }
    if (!this.out || this.held) return;
    this.left -= dt;
    if (this.left <= 0 && !this.spinning && this.t >= (this.quick ? this.spec.hitTo : this.spec.swing)) { this.out = false; this.on('away'); }
  }
}

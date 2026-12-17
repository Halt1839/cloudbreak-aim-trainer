// Firing, reloading and scoping rules. No rendering in here, so it can be tested in Node.
const CLICK_BUFFER = 0.12; // a click this close to the end of the cooldown still counts

export class Gun {
  constructor(spec, { refill = true } = {}) {
    this.spec = spec;
    this.refill = refill; // top the reserve back up once everything is spent
    this.mag = spec.mag;
    this.reserve = spec.reserve;
    this.cooldown = 0;
    this.reloadLeft = 0;
    this.reloadTotal = 0;
    this.restock = false;
    this.scope = 0; // 0 hip, 1 fully scoped
    this.wantScope = false;
    this.holstered = false;
    this.resume = false; // reload when the rifle comes back out
    this.buffered = 0;
    this.held = false; // fire button down, for automatic guns
    this.on = () => {}; // (event) => void: 'fire' | 'reload' | 'reloaded' | 'dry'
  }

  get reloading() { return this.reloadLeft > 0; }
  get spent() { return this.mag === 0 && this.reserve === 0; }
  get spread() {
    const { spread, aimSpread } = this.spec;
    return this.scope >= 1 ? aimSpread : spread + (aimSpread - spread) * this.scope;
  }
  get recoil() { // 1 is 100%
    const { recoil = 0, aimRecoil = recoil } = this.spec;
    return recoil + (aimRecoil - recoil) * this.scope;
  }
  damage(critical, distance = 0) {
    const s = this.spec;
    const near = critical ? s.crit ?? s.damage * s.critMultiplier : s.damage;
    if (!s.falloff) return near;
    const [from, to] = s.falloff; const t = Math.max(0, Math.min(1, (distance - from) / (to - from)));
    return Math.round(near + ((critical ? s.farCrit : s.farDamage) - near) * t);
  }

  // Skip the rest of the bolt action after a shot. Returns false if there was nothing to skip.
  cancel() {
    if (this.cooldown <= this.spec.cancelTo) return false;
    this.cooldown = this.spec.cancelTo;
    return true;
  }

  // Putting the rifle away interrupts a reload; it starts over when the rifle comes back
  holster() {
    this.cancel();
    this.holstered = true; this.wantScope = false; this.buffered = 0;
    this.resume = this.reloading; this.reloadLeft = 0;
  }
  draw() { this.holstered = false; if (this.resume) this.reload(); this.resume = false; }

  trigger() {
    if (this.holstered || this.reloading) return;
    if (this.mag === 0) { this.on('dry'); this.reload(); return; }
    if (this.cooldown > 0) { if (this.cooldown <= CLICK_BUFFER) this.buffered = 1; return; }
    this.mag -= 1;
    this.cooldown = this.spec.cooldown;
    this.buffered = 0;
    this.on('fire');
  }

  // Returns false if there is nothing to reload
  reload() {
    if (this.reloading || this.mag === this.spec.mag || (this.reserve === 0 && !this.refill)) return false;
    if (this.holstered) { this.resume = true; return true; } // starts as soon as the rifle is back
    this.restock = this.reserve === 0;
    this.reloadTotal = this.mag === 0 ? this.spec.emptyReload : this.spec.reload;
    this.reloadLeft = this.reloadTotal;
    this.on('reload');
    return true;
  }

  update(dt) {
    if (this.reloading) {
      this.reloadLeft -= dt;
      if (this.reloadLeft <= 1e-9) {
        this.reloadLeft = 0;
        if (this.restock) {
          this.restock = false;
          this.mag = this.spec.mag;
          this.reserve = this.spec.reserve;
        } else {
          const n = Math.min(this.spec.mag - this.mag, this.reserve);
          this.mag += n;
          this.reserve -= n;
        }
        this.on('reloaded');
      }
    }
    const step = dt / this.spec.scopeTime;
    this.scope = this.wantScope && !this.reloading
      ? Math.min(1, this.scope + step)
      : Math.max(0, this.scope - step);
    let late = 0; // how far past the end of the cooldown this frame ran, so the fire rate doesn't depend on frame rate
    const cool = (by) => {
      late = 0; if (this.cooldown <= 0) return;
      this.cooldown -= by;
      if (this.cooldown < 1e-9) { late = Math.max(0, -this.cooldown); this.cooldown = 0; }
    };
    cool(dt);
    if (this.cooldown === 0 && !this.holstered) {
      if (this.buffered) { this.buffered = 0; this.trigger(); }
      else if (this.mag === 0) this.reload(); // automatic once the bolt has cycled
      else while (this.spec.auto && this.held && this.mag > 0 && !this.reloading && this.cooldown === 0) { this.trigger(); cool(late); }
    }
  }
}

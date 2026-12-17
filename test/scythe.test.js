import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCollision } from '../src/arena.js';
import { Player } from '../src/player.js';
import { Melee } from '../src/melee.js';
import { Gun } from '../src/gun.js';
import { Targets } from '../src/targets.js';
import { AXE, SCYTHE, SNIPER } from '../src/weapons.js';

const tree = buildCollision(); const DT = 1 / 60;
const at = (tx, tz, yaw, pitch, y = 0) => { const p = new Player(tree); p.place({ x: (tx - 9) * 1.5, y, z: (tz - 13) * 1.5 }, yaw); run(p, 0.2); p.pitch = pitch; return p; };
const run = (p, s, keys = {}, each) => { for (let t = 0; t < s - 1e-9; t += DT) { p.update(DT, keys, 0); each?.(p); } };
const feet = (p) => p.body.start.y - 0.35;

test('dashing up beside the pavilion lands you on its roof', () => {
  // Every side, at pillars and at the open middle, looking from straight up down to 65°
  for (const [x, z, yaw] of [[7.5, 10.2, Math.PI], [9, 10.2, Math.PI], [9, 15.8, 0], [11.8, 13, Math.PI / 2], [6.2, 13, -Math.PI / 2], [6.2, 11.5, -Math.PI / 2]]) {
    for (const pitch of [1.55, 1.35, 1.15]) {
      if (pitch < 1.3 && (x === 9 || z === 13)) continue; // at the open middle a shallow dash rightly goes in under the roof
      const p = at(x, z, yaw, pitch); p.dash(SCYTHE); let on = false;
      run(p, 1.6, { KeyW: true }, () => { if (p.grounded && Math.abs(feet(p) - 6) < 0.1) on = true; });
      assert.ok(on, `from ${x},${z} pitch ${pitch}: feet ${feet(p).toFixed(2)}`);
    }
  }
});

test('a level dash covers about 5 to 8 metres', () => {
  const p = at(5.6, 16.5, 0, 0); const z = p.eye.z; p.dash(SCYTHE); run(p, SCYTHE.dashTime + 0.1); const d = z - p.eye.z; assert.ok(d > 5 && d < 8, `${d}`);
});

test('dashing from the roof cannot leave the arena', () => {
  for (let i = 0; i < 16; i++) {
    const p = at(9, 13, i * 0.3927, 0.7, 6);
    for (let k = 0; k < 4; k++) { p.dash(SCYTHE); run(p, 0.8, { KeyW: true, Space: true }, () => assert.ok(Math.abs(p.eye.x) < 13.3 && Math.abs(p.eye.z) < 19.3 && feet(p) > -0.1, `heading ${i}: ${p.eye.toArray()}`)); }
  }
});

const step = (m, s) => { for (let t = 0; t < s - 1e-9; t += DT) m.update(DT); };
test('F swings at once, then the scythe goes away by itself', () => {
  const m = new Melee(SCYTHE); const log = []; m.on = (e) => log.push(e);
  m.swing(); assert.deepEqual(log, ['out', 'swing']); step(m, SCYTHE.stay + 0.05); assert.equal(m.out, false); assert.equal(log.at(-1), 'away');
});
test('it can only dash while out, with a cooldown', () => {
  const m = new Melee(SCYTHE); assert.equal(m.special(), false); m.swing(); assert.equal(m.special(), true); assert.equal(m.special(), false);
  m.held = true; step(m, SCYTHE.specialCooldown + 0.05); assert.equal(m.special(), true);
});
test('the rifle cannot fire while stowed, and an interrupted reload starts over', () => {
  const g = new Gun(SNIPER); g.trigger(); g.update(1.5); g.reload(); g.update(1); g.holster(); g.trigger(); g.update(3); assert.equal(g.mag, 3);
  g.draw(); assert.equal(g.reloadLeft, 1.8); g.update(1.8); assert.equal(g.mag, 4);
});

test('cancelling after a shot lets the next one go much sooner', () => {
  const next = (act) => { const g = new Gun(SNIPER); g.trigger(); let t = 0; while (t < 0.1) { t += DT; g.update(DT); } act(g); while (g.mag === 3 && t < 3) { t += DT; g.update(DT); g.trigger(); } return t; };
  assert.ok(Math.abs(next(() => {}) - 1.5) < 0.03);
  const fast = next((g) => g.cancel()); assert.ok(fast > 0.4 && fast < 0.5, `${fast}`);
  const g = new Gun(SNIPER); assert.equal(g.cancel(), false); g.trigger(); g.cancel(); g.update(0.2); assert.equal(g.cancel(), false); // can't be stacked
});
test('the scythe leaves right after a dash, or after cancelling a shot', () => {
  const time = (m) => { let t = 0; while (m.out && t < 3) { t += DT; m.update(DT); } return t; };
  const a = new Melee(SCYTHE); a.swing(); step(a, 0.1); a.special(); assert.ok(time(a) < SCYTHE.dashTime + 0.08);
  const b = new Melee(SCYTHE); b.swing(true); assert.ok(time(b) < 0.45);
  const c = new Melee(SCYTHE); c.swing(); assert.ok(time(c) > 0.85);
});

test('battle axe matches its stat sheet', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  assert.deepEqual([AXE.damage, AXE.swing, AXE.specialCooldown, AXE.spinDamage], [55, 0.7, 4, 30]);
  near(AXE.reach, 6 * 0.28); near(AXE.spinRadius, 10 * 0.28);
});
test('the axe swings every 0.7 s while you keep clicking', () => {
  const m = new Melee(AXE); m.held = true; let n = 0; m.on = (e) => { if (e === 'swing') n++; };
  for (let t = 0; t < 7; t += DT) { m.swing(); m.update(DT); }
  assert.ok(n === 10 || n === 11, `${n}`);
});
test('a spin runs its course, then needs 4 seconds', () => {
  const m = new Melee(AXE); assert.equal(m.special(), false); m.swing(); m.held = true; assert.equal(m.special(), true); assert.ok(m.spinning);
  step(m, AXE.spinTime + 0.05); assert.equal(m.spinning, false); assert.equal(m.special(), false);
  step(m, 3.3); assert.equal(m.special(), false); step(m, 0.2); assert.equal(m.special(), true);
  m.stow(); step(m, 0.2); assert.ok(m.out, 'reloading must not cut the spin short'); step(m, AXE.spinTime); assert.equal(m.out, false);
});
test('F with the axe spins at once, and swings while the spin is on cooldown', () => {
  const m = new Melee(AXE); const log = []; m.on = (e) => log.push(e);
  m.press(false); m.held = false; assert.deepEqual(log, ['out', 'special']); assert.ok(m.spinning && !m.hitting);
  step(m, 0.7); assert.equal(m.out, false); m.press(false); assert.deepEqual(log.slice(2), ['away', 'out', 'swing']);
  const s = new Melee(SCYTHE); const l = []; s.on = (e) => l.push(e); s.press(false); assert.deepEqual(l, ['out', 'swing']);
});
test('the spin steps forward a little, along the ground, whichever way you look', () => {
  for (const pitch of [0, 1.5, -1.5]) {
    const p = at(5.6, 16.5, 0, pitch); const z = p.eye.z; let high = 0; p.dash(AXE); run(p, 0.6, {}, () => { high = Math.max(high, feet(p)); });
    const d = z - p.eye.z; assert.ok(d > 3.6 && d < 4.5, `${d}`); assert.ok(high < 0.1, `${high}`);
  }
  const j = at(5.6, 16.5, 0, 0); j.vel.y = 6; j.grounded = false; j.sinceJump = 0; j.dash(AXE); let top = 0; run(j, 1, {}, () => { top = Math.max(top, feet(j)); });
  assert.ok(top > 0.4, 'a jump carries on through the spin'); assert.ok(j.grounded);
});
test('the spin hits all around you, the swing only in front', () => {
  const t = Object.create(Targets.prototype); const o = { x: (5.2 - 9) * 1.5, y: 1.6, z: (11 - 13) * 1.5 }; // open floor
  const hits = (far, reach, arc) => [...Array(8)].map((_, i) => { const a = (i * Math.PI) / 4; t.list = [{ alive: true, x: o.x - Math.sin(a) * far, y: 0, z: o.z - Math.cos(a) * far }]; return t.inArc(o, 0, reach, arc).length; }).join('');
  assert.equal(hits(1.8, AXE.spinRadius, 360), '11111111'); assert.equal(hits(1.8, AXE.reach, AXE.arc), '11000001'); assert.equal(hits(3.3, AXE.spinRadius, 360), '00000000');
});

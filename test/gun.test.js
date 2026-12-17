import test from 'node:test';
import assert from 'node:assert/strict';
import { Gun } from '../src/gun.js';
import { Recoil } from '../src/recoil.js';
import { ASSAULT, SNIPER, WILDCAT } from '../src/weapons.js';

const DT = 1 / 144;
const make = (opts) => {
  const g = new Gun(SNIPER, opts); g.log = []; g.t = 0;
  g.on = (e) => g.log.push([e, g.t]);
  g.run = (s) => { for (const end = g.t + s; g.t < end - 1e-9;) { g.t += DT; g.update(DT); } };
  g.until = (f) => { const s = g.t; while (!f()) { g.t += DT; g.update(DT); if (g.t - s > 60) throw Error('never'); } return g.t - s; };
  return g;
};
const near = (a, b) => assert.ok(Math.abs(a - b) <= DT + 1e-6, `${a} should be about ${b}`);

test('damage is 50, or 150 on a critical', () => {
  const g = make(); assert.equal(g.damage(false), 50); assert.equal(g.damage(true), 150);
});

test('shots are 1.50s apart', () => {
  const g = make(); g.trigger(); g.trigger(); assert.equal(g.mag, 3);
  near(g.until(() => { g.trigger(); return g.mag === 2; }), 1.5);
});

test('a click just before the cooldown ends fires when it ends, an early one does not', () => {
  const g = make(); g.trigger(); g.run(1.42); g.trigger(); assert.equal(g.mag, 3); g.run(0.1); assert.equal(g.mag, 2);
  g.run(1); g.trigger(); g.run(1); assert.equal(g.mag, 2);
});

test('reload takes 1.80s with rounds left and 2.13s when empty', () => {
  const g = make(); g.trigger(); g.run(1.5); g.reload();
  near(g.until(() => !g.reloading), 1.8); assert.deepEqual([g.mag, g.reserve], [4, 11]);
  for (let i = 0; i < 4; i++) { g.trigger(); if (i < 3) g.run(1.51); }
  g.until(() => g.reloading); near(g.until(() => !g.reloading), 2.13);
  assert.deepEqual([g.mag, g.reserve], [4, 7]);
});

test('spread is 15° from the hip, 0° only once fully scoped', () => {
  const g = make(); assert.equal(g.spread, 15);
  g.wantScope = true; g.run(0.1); assert.ok(g.spread > 0 && g.spread < 15);
  g.run(0.2); assert.equal(g.spread, 0);
});

test('reloading drops the scope and blocks firing', () => {
  const g = make(); g.wantScope = true; g.trigger(); g.run(1.5); g.reload(); g.run(0.5);
  assert.equal(g.scope, 0); g.trigger(); assert.equal(g.mag, 3);
});

const spendAll = (g) => { let n = 0; g.on = (e) => { if (e === 'fire') n++; }; for (let i = 0; i < 9000 && !g.spent; i++) { g.trigger(); g.update(DT); } return n; };
test('one loadout is exactly 16 shots', () => {
  const g = make({ refill: false }); assert.equal(spendAll(g), 16); g.run(5); assert.ok(g.spent);
});
test('with refill on, running dry restocks to 4/12', () => {
  const g = make(); spendAll(g); g.run(5); assert.deepEqual([g.mag, g.reserve], [4, 12]);
});

test('R restocks a part-full magazine once the spares are gone, except in the 16-shot drill', () => {
  const g = make(); g.reserve = 0; g.mag = 2; assert.ok(g.reload()); near(g.until(() => !g.reloading), 1.8);
  assert.deepEqual([g.mag, g.reserve], [4, 12]); assert.equal(g.reload(), false);
  const l = make({ refill: false }); l.reserve = 0; l.mag = 2; assert.equal(l.reload(), false);
});

test('R while the rifle is stowed reloads as soon as it is back', () => {
  const g = make(); g.trigger(); g.holster(); assert.ok(g.reload()); assert.equal(g.reloading, false);
  g.draw(); assert.ok(g.reloading); near(g.until(() => !g.reloading), 1.8); assert.deepEqual([g.mag, g.reserve], [4, 11]);
});

// --- Assault rifle
const ar = (dt = DT, spec = ASSAULT) => {
  const g = new Gun(spec); g.shots = []; g.t = 0; g.on = (e) => { if (e === 'fire') g.shots.push(g.t); };
  g.run = (s) => { for (const end = g.t + s; g.t < end - 1e-9;) { g.t += dt; g.update(dt); } }; return g;
};

test('assault rifle damage falls from 12 to 6 and criticals from 15 to 6 between 50 and 150 studs', () => {
  const g = ar(); const at = (studs) => [g.damage(false, studs * 0.28), g.damage(true, studs * 0.28)];
  assert.deepEqual(at(0), [12, 15]); assert.deepEqual(at(50), [12, 15]); assert.deepEqual(at(100), [9, 11]);
  assert.deepEqual(at(150), [6, 6]); assert.deepEqual(at(900), [6, 6]);
});

test('holding fire gives 10 shots a second at any frame rate, and 20 to a magazine', () => {
  for (const fps of [20, 30, 60, 75, 144, 240]) {
    const g = ar(1 / fps); g.held = true; g.trigger(); g.run(1.45);
    assert.ok(Math.abs(g.shots.length - 15) <= 1, `${fps} fps: ${g.shots.length}`);
    g.run(0.65); assert.equal(g.shots.length, 20, `${fps} fps`); assert.equal(g.mag, 0); assert.ok(g.reloading);
  }
});

test('it reloads in 1.56s, holds 20/100, and keeps firing if the button is still down', () => {
  const g = ar(); assert.deepEqual([g.mag, g.reserve], [20, 100]); g.held = true; g.trigger(); g.run(1.95); assert.equal(g.mag, 0);
  g.run(0.06); assert.ok(g.reloading); g.run(1.5); assert.ok(g.reloading); g.run(0.1); assert.ok(!g.reloading); assert.equal(g.reserve, 80); assert.ok(g.shots.length > 20);
});

test('one click fires one round, and letting go stops it', () => {
  const g = ar(); g.trigger(); g.run(1); assert.equal(g.shots.length, 1); g.held = true; g.run(0.35); g.held = false; const n = g.shots.length; g.run(1); assert.equal(g.shots.length, n);
});

test('spread is 1° from the hip and 0° aimed', () => {
  const g = ar(); assert.equal(g.spread, 1); g.wantScope = true; g.run(0.3); assert.equal(g.spread, 0);
});

// --- Wildcat
test('Wildcat damage falls from 8 to 6 and criticals from 12 to 6 between 40 and 80 studs', () => {
  const g = ar(DT, WILDCAT); const at = (studs) => [g.damage(false, studs * 0.28), g.damage(true, studs * 0.28)];
  assert.deepEqual(at(0), [8, 12]); assert.deepEqual(at(40), [8, 12]); assert.deepEqual(at(60), [7, 9]); assert.deepEqual(at(80), [6, 6]); assert.deepEqual(at(500), [6, 6]);
});

test('Wildcat fires every 0.06s at any frame rate, 30 to a magazine with 120 spare', () => {
  for (const fps of [20, 60, 144, 240]) {
    const g = ar(1 / fps, WILDCAT); assert.equal(g.reserve, 120); g.held = true; g.trigger(); g.run(1.2);
    assert.ok(Math.abs(g.shots.length - 21) <= 1, `${fps} fps: ${g.shots.length}`); g.run(0.7); assert.equal(g.shots.length, 30);
  }
});

test('Wildcat reloads in 0.78s, or 1.56s when empty, with 3° spread and 0.9° aimed', () => {
  for (const [mag, time] of [[10, 0.78], [0, 1.56]]) { const g = ar(DT, WILDCAT); g.mag = mag; g.reload(); near(g.reloadLeft, time); }
  const g = ar(DT, WILDCAT); assert.equal(g.spread, 3); assert.equal(g.recoil, 1); g.wantScope = true; g.run(0.3); assert.ok(Math.abs(g.spread - 0.9) < 1e-9); assert.ok(Math.abs(g.recoil - 0.4) < 1e-9);
});

test('recoil climbs while firing, 40% as much when aiming, and settles back afterwards', () => {
  const burst = (amount, pull = 0) => {
    const r = new Recoil(); let pitch = 0; let top = 0; const step = () => { pitch += r.update(1 / 60).y; };
    for (let i = 0; i < 60; i++) { if (i % 4 === 0) r.kick(amount); step(); if (pull) { pitch -= pull; r.counter(0, -pull); } top = Math.max(top, pitch); }
    const end = pitch; for (let i = 0; i < 90; i++) step(); return { top, end, rest: pitch };
  };
  const hip = burst(1); const aimed = burst(0.4);
  assert.ok(hip.top > 0.05 && hip.top < 0.11, `${hip.top}`); assert.ok(Math.abs(aimed.top / hip.top - 0.4) < 0.08);
  assert.ok(Math.abs(hip.rest) < 0.002);
  const held = burst(1, hip.top / 60); assert.ok(Math.abs(held.rest - held.end) < 0.02, 'pulling down yourself should not drop the aim afterwards');
});

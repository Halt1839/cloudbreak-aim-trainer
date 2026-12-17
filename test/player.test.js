import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCollision } from '../src/arena.js';
import { Player, EYE, SLIDE } from '../src/player.js';

const tree = buildCollision();
const DT = 1 / 60;
const at = (x, y, z, yaw = 0) => { const p = new Player(tree); p.place({ x, y, z }, yaw); run(p, 0.2); return p; };
const run = (p, s, keys = {}, each) => { for (let t = 0; t < s - 1e-9; t += DT) { p.update(DT, keys, 0); each?.(p); } };
const feet = (p) => p.body.start.y - 0.35;
// An open lane down the floor between z = 5 and z = -5
const X = -5;

test('a slide outruns walking, lowers the view, then stands back up', () => {
  const walk = at(X, 0, 5); run(walk, SLIDE.time, { KeyW: true });
  const p = at(X, 0, 5); p.slideQueued = 0.2; let low = EYE;
  run(p, SLIDE.time, { KeyW: true }, () => { low = Math.min(low, p.eye.y - feet(p)); });
  assert.ok(5 - p.eye.z > (5 - walk.eye.z) * 1.2, `${5 - p.eye.z} vs ${5 - walk.eye.z}`);
  assert.ok(low < 1.05); run(p, 0.6); assert.ok(Math.abs(p.eye.y - feet(p) - EYE) < 0.03); assert.equal(p.sliding, false);
});

test('from a standstill it slides the way you face', () => {
  const p = at(X, 0, 5); p.slideQueued = 0.2; run(p, 0.5); assert.ok(p.eye.z < 2); assert.ok(Math.abs(p.eye.x - X) < 0.05);
});

test('it has a short cooldown and cannot be chained instantly', () => {
  const p = at(X, 0, 5); let n = 0; p.onSlide = () => n++; run(p, 1, {}, () => { p.slideQueued = 0.2; }); assert.equal(n, 1);
});

test('jumping out of a slide keeps the speed', () => {
  const p = at(X, 0, 5); p.slideQueued = 0.2; run(p, 0.2, { KeyW: true }); p.jumpQueued = 0.12; run(p, 0.1, { KeyW: true });
  assert.equal(p.sliding, false); assert.equal(p.grounded, false); assert.ok(Math.hypot(p.vel.x, p.vel.z) > 7);
});

test('sliding stays on the ramp and never goes through walls', () => {
  // Down the near ramp from its ledge, into the end wall
  const p = at(-10.5, 4.5, -11.25); let air = 0; p.slideQueued = 0.2;
  run(p, 0.7, { KeyW: true }, () => { if (!p.grounded) air++; });
  assert.ok(feet(p) < 1.5, `feet at ${feet(p)}`); assert.equal(air, 0);
  for (let i = 0; i < 12; i++) {
    const q = at(X, 0, 5, i * 0.5236); run(q, 4, { KeyW: true }, () => { q.slideQueued = 0.2; });
    assert.ok(Math.abs(q.eye.x) < 13.2 && Math.abs(q.eye.z) < 19.2 && feet(q) > -0.05, `heading ${i}: ${q.eye.toArray()}`);
  }
});

test('you stay low while there is no headroom', () => {
  const p = new Player(tree); p.place({ x: 10.5, y: 1.5, z: -12.75 }, 0); p.crouch(true); // in a window opening
  assert.equal(p.canStand(), false);
  const q = at(X, 0, 5); q.crouch(true); assert.equal(q.canStand(), true);
});

// Push from `from` towards `to` in tile coordinates
const M = (x, z) => [(x - 9) * 1.5, (z - 13) * 1.5];
const toward = (from, to) => { const [ax, az] = M(...from); const [bx, bz] = M(...to); return { p: at(ax, 0, az, Math.atan2(ax - bx, az - bz)), bx, bz }; };
const DIAG = 6 * Math.sin(Math.PI / 3);

test('a jump takes you through every window, from both sides', () => {
  const turn = Math.PI / 6; const nx = Math.sin(turn); const nz = Math.cos(turn);
  const windows = [[16, 4.5, 0, 1], [2, 21.5, 0, 1], [6, 13 - DIAG, nx, nz], [12, 13 + DIAG, nx, nz]];
  for (const [cx, cz, ax, az] of windows) for (const side of [1, -1]) {
    const { p } = toward([cx + ax * side * 2, cz + az * side * 2], [cx, cz]);
    run(p, 0.35, { KeyW: true }); p.jumpQueued = 0.12; run(p, 1.6, { KeyW: true });
    const [mx, mz] = M(cx, cz); const past = ((p.eye.x - mx) * ax + (p.eye.z - mz) * az) * side;
    assert.ok(past < -1, `window ${cx},${cz} side ${side}: ended ${past.toFixed(2)} m from the middle, feet ${feet(p).toFixed(2)}`);
    run(p, 0.5); assert.equal(p.low, false); assert.ok(Math.abs(feet(p)) < 0.1);
  }
});

test('holding jump climbs the centre pavilion and the side blocks', () => {
  for (const [from, to, h] of [[[7.5, 9.6], [7.5, 13], 6], [[10.5, 16.4], [10.5, 13], 6], [[12, 14.5], [9, 14.5], 6], [[3.5, 10], [3.5, 13], 6], [[9, 1.5], [9, 3.5], 6]]) {
    const { p } = toward(from, to); run(p, 2, { KeyW: true, Space: true }, (q) => { if (q.grounded && feet(q) > 5.9) q.done = true; });
    assert.ok(p.done, `from ${from}: feet ${feet(p).toFixed(2)}`);
  }
});

test('the roof can be stood on, and outer walls cannot be climbed', () => {
  const p = at(0, 6, 0); run(p, 0.5); assert.ok(Math.abs(feet(p) - 6) < 0.05 && p.grounded);
  const { p: q } = toward([16, 10], [18, 10]); let top = 0; run(q, 3, { KeyW: true, Space: true }, () => { top = Math.max(top, feet(q)); }); assert.ok(top < 1.3, `reached ${top}`);
});

test('jump does not repeat by itself after a climb until it is released', () => {
  const { p } = toward([7.5, 9.6], [7.5, 13]); let top = 0; run(p, 1.9, { KeyW: true, Space: true }, () => { top = Math.max(top, feet(p)); }); assert.ok(top < 6.4, `${top}`);
});

test('a jump is about a metre high and over in just over half a second', () => {
  const p = at(X, 0, 5); p.jumpQueued = 0.12; let top = 0; let air = 0;
  run(p, 1.2, {}, () => { top = Math.max(top, feet(p)); if (!p.grounded) air += DT; });
  assert.ok(top > 0.95 && top < 1.1, `height ${top}`); assert.ok(air > 0.45 && air < 0.6, `air time ${air}`);
});

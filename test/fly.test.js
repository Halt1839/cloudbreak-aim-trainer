import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCollision, isSolid } from '../src/arena.js';
import { Player } from '../src/player.js';
import { FLY, flyPoints, fly, launch } from '../src/fly.js';
import { SCYTHE } from '../src/weapons.js';

test('points: 5 for one body shot, 10 for two, 15 for any kill', () => {
  const score = (...hits) => { const b = {}; return hits.reduce((t, dead) => t + flyPoints(b, dead), 0); };
  assert.equal(score(false), 5); assert.equal(score(false, false), 10);
  assert.equal(score(true), 15); assert.equal(score(false, false, true), 15); assert.equal(score(false, true), 15);
});

test('targets fly up and land again on a random path, without touching blocks', () => {
  const times = []; const ends = new Set(); const tops = [];
  for (let i = 0; i < 5000; i++) {
    const b = {}; launch(b); assert.ok(b.z > FLY.line && b.y === 0); let t = 0; let top = 0;
    while (!fly(b, 1 / 60)) {
      t += 1 / 60; top = Math.max(top, b.y); assert.ok(t < 14, `never landed, at ${b.x},${b.y},${b.z}`);
      assert.ok(Math.abs(b.x) < 13 && b.z > FLY.line && b.z < 19);
      for (const h of [0.3, 1, 1.7]) assert.ok(!isSolid(b.x, b.y + h, b.z), `inside a block at ${b.x},${b.y},${b.z}`);
    }
    assert.equal(b.y, 0); times.push(t); tops.push(top); ends.add(`${b.x.toFixed(1)},${b.z.toFixed(1)}`);
  }
  const avg = (a) => a.reduce((x, y) => x + y) / a.length;
  console.log(`flight ${Math.min(...times).toFixed(1)}-${Math.max(...times).toFixed(1)} s, average ${avg(times).toFixed(1)}; height ${Math.min(...tops).toFixed(0)}-${Math.max(...tops).toFixed(0)} m`);
  assert.ok(avg(times) > 3.5 && avg(times) < 7); assert.ok(Math.min(...tops) >= 9.9 && Math.max(...tops) < 21); assert.ok(ends.size > 300);
});

test('you cannot leave your third by walking, climbing, sliding or dashing', () => {
  const tree = buildCollision();
  for (let i = 0; i < 24; i++) {
    const p = new Player(tree); p.zMax = FLY.line; p.place({ x: -12 + i, y: i % 2 ? 6.2 : 4.6, z: -11.25 }, Math.PI); p.pitch = (i % 4) * 0.35;
    for (let t = 0; t < 4; t += 1 / 60) {
      if (Math.round(t * 60) % 60 === 0) p.dash(SCYTHE); if (Math.round(t * 60) % 45 === 0) p.slideQueued = 0.2;
      p.update(1 / 60, { KeyW: true, Space: t % 1 > 0.5 }, 0);
      assert.ok(p.body.start.z <= FLY.line, `${p.body.start.z}`);
    }
  }
});

test('the assault rifle earns 5 points per 50 damage, and 15 in total for a kill', () => {
  const b = {}; let total = 0; const at = {};
  for (let dealt = 12; dealt < 150; dealt += 12) { total += flyPoints(b, false, dealt); at[dealt] = total; }
  assert.equal(at[48], 0); assert.equal(at[60], 5); assert.equal(at[96], 5); assert.equal(at[108], 10); assert.equal(at[144], 10);
  assert.equal(total + flyPoints(b, true, 156), 15);
});

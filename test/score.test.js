import test from 'node:test';
import assert from 'node:assert/strict';
import { roundScore } from '../src/score.js';

test('score is accuracy share plus double headshot share of kills, times shots per kill', () => {
  // 20 kills, 50% accuracy, 40% headshots, 2.5 shots per kill: (10 + 16) x 2.5
  const s = roundScore({ kills: 20, gunKills: 20, shots: 50, hits: 25, heads: 10 });
  assert.equal(s.accuracy, 10); assert.equal(s.headshots, 16); assert.equal(s.shotsPerKill, 2.5); assert.equal(s.total, 65);
});
test('melee kills count as kills but not towards shots per kill', () => {
  assert.equal(roundScore({ kills: 12, gunKills: 10, shots: 20, hits: 10, heads: 0 }).total, 12); // 12 x 50% x 2
});
test('empty rounds score 0', () => {
  for (const r of [{ kills: 0, gunKills: 0, shots: 0, hits: 0, heads: 0 }, { kills: 0, gunKills: 0, shots: 9, hits: 3, heads: 1 }, { kills: 4, gunKills: 0, shots: 0, hits: 0, heads: 0 }]) assert.equal(roundScore(r).total, 0);
});

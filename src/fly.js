// Fly trainer rules: where you can go, how targets fly, and what they're worth.
import { castRay, isClear } from './arena.js';
import { D, TILE } from './layout.js';

export const FLY = {
  line: (D / 3 - D / 2) * TILE, // you stay on the ramp's side of this z
  peak: [10, 19], // how high targets climb before coming back down, in metres
  gap: [0.25, 0.6], // seconds between one target and the next
  kill: 15, body: 5, escape: -5,
};

// Points add up per target: 5 for one body shot, 10 for two, 15 in total once it's dead.
// Automatic guns' bullets are much weaker, so they pass the total damage dealt so far and
// earn the same 5 points per 50 damage (one sniper body shot). Returns what this hit adds.
export function flyPoints(b, dead, dealt = null) {
  const before = b.points ?? 0;
  const next = dealt === null ? before + FLY.body : Math.max(before, Math.floor(dealt / 50) * FLY.body);
  b.points = dead ? FLY.kill : Math.min(FLY.kill - FLY.body, next);
  return b.points - before;
}

const rand = (a, b) => a + Math.random() * (b - a);
const LIM_X = 12.6; const Z0 = FLY.line + 1.5; const Z1 = 18.4;
// Below the tallest block, keep clear of cover and out from under the pavilion roof
const open = (x, y, z) => y > 6.2 || (isClear(x, z, 0.5) && !(Math.abs(x) < 3.5 && Math.abs(z) < 3.5));

function spot() { // somewhere on the floor with nothing but sky above it
  for (;;) {
    const x = rand(-LIM_X, LIM_X); const z = rand(Z0, Z1);
    if (open(x, 0, z) && !castRay(x, 0.5, z, 0, 1, 0, 30)) return { x, z };
  }
}

export function launch(b) {
  const { x, z } = spot();
  Object.assign(b, { x, y: 0, z, vx: 0, vz: 0, rise: 6, turn: 0, points: 0, peak: rand(...FLY.peak), down: false, land: spot() });
}

// Moves the target along its path: up from the ground, weaving, then back down somewhere else.
// Returns true once it has landed, which means it got away.
export function fly(b, dt) {
  b.turn -= dt;
  if (b.turn <= 0) { // pick a new random heading every so often
    b.turn = rand(0.3, 0.9);
    const a = Math.random() * Math.PI * 2; const s = rand(2, 6.5);
    b.tx = Math.cos(a) * s; b.tz = Math.sin(a) * s; b.pace = rand(0.7, 1.25);
  }
  if (b.y >= b.peak) b.down = true;
  let wx = b.tx; let wz = b.tz; let wy;
  // Turn back before drifting out over the walls. Only the weaving: landing spots can be close to a wall.
  if (Math.abs(b.x) > LIM_X - 1.5) wx = -Math.sign(b.x) * Math.abs(wx);
  if (b.z < Z0 + 1.5) wz = Math.abs(wz); else if (b.z > Z1 - 1.5) wz = -Math.abs(wz);
  if (!b.down) wy = Math.min(9, 2.5 + (b.peak - b.y) * 1.4) * b.pace; // slows as it nears the top
  else {
    // Drift towards the landing spot, still weaving
    const dx = b.land.x - b.x; const dz = b.land.z - b.z; const l = Math.hypot(dx, dz) || 1;
    const pull = Math.min(6, l * 1.5); const weave = b.y > 8 ? 0.7 : b.y > 6.2 ? 0 : 0.3; // straight to the spot while clearing the blocks
    wx = wx * weave + (dx / l) * pull; wz = wz * weave + (dz / l) * pull;
    wy = -6.5 * b.pace;
    if (b.y < 8 && b.y > 6.2 && !open(b.x, 0, b.z)) wy = 2 * (7 - b.y); // hover over blocks until there's floor below
  }
  const k = 1 - Math.exp(-5 * dt);
  b.vx += (wx - b.vx) * k; b.vz += (wz - b.vz) * k; b.rise += (wy - b.rise) * k;
  const nx = Math.max(-LIM_X, Math.min(LIM_X, b.x + b.vx * dt)); const nz = Math.max(Z0, Math.min(Z1, b.z + b.vz * dt));
  if (open(nx, b.y, nz)) { b.x = nx; b.z = nz; } else { b.vx *= -0.5; b.vz *= -0.5; b.tx *= -1; b.tz *= -1; }
  let ny = b.y + b.rise * dt;
  if (ny <= 6.21 && b.y > 6.2 && !open(b.x, 0, b.z)) { ny = b.y; b.rise = 0; }
  b.y = Math.max(0, ny);
  return b.down && b.y <= 0;
}

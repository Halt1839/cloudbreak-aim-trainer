// Weapon stats. To add a gun, add an entry here with the same fields.
export const SNIPER = {
  name: 'Sniper',
  damage: 50,
  critMultiplier: 3, // 150 on a headshot
  cooldown: 1.5, // seconds between shots
  mag: 4,
  reserve: 12,
  reload: 1.8, // with rounds left in the magazine
  emptyReload: 2.13,
  spread: 15, // degrees, full width of the cone when not scoped
  aimSpread: 0,
  // Not in the stat sheet, chosen for feel:
  scopeTime: 0.22,
  zoom: 4,
  cancelTo: 0.35, // pressing F or scope after a shot cuts the remaining cooldown to this
  jolt: 1, // how much the view jumps on a shot. Only visual: it never moves your aim.
};

const STUD = 0.28; // metres, Roblox's own conversion
export const ASSAULT = {
  name: 'Assault rifle',
  auto: true, // keeps firing while the button is held
  damage: 12, crit: 15,
  farDamage: 6, farCrit: 6,
  falloff: [50 * STUD, 150 * STUD], // full damage up to the first distance, the far values from the second
  cooldown: 0.1,
  mag: 20,
  reserve: 100,
  reload: 1.56,
  emptyReload: 1.56, // the stat sheet gives only one reload time
  spread: 1,
  aimSpread: 0,
  // Not in the stat sheet, chosen for feel:
  irons: true, // aims down its own sights instead of a scope
  scopeTime: 0.16,
  zoom: 1.5,
  aimSlow: 0.5, // aiming costs half as much speed as scoping the sniper
  cancelTo: 0.1,
  jolt: 0,
};
export const WILDCAT = {
  name: 'Wildcat',
  auto: true,
  damage: 8, crit: 12,
  farDamage: 6, farCrit: 6,
  falloff: [40 * STUD, 80 * STUD],
  cooldown: 0.06,
  mag: 30,
  reserve: 120,
  reload: 0.78,
  emptyReload: 1.56,
  spread: 3,
  aimSpread: 0.9,
  recoil: 1, aimRecoil: 0.4, // what 100% means in degrees is set in src/recoil.js
  // Not in the stat sheet, chosen for feel:
  irons: true,
  scopeTime: 0.13,
  zoom: 1.4,
  aimSlow: 0.4,
  cancelTo: 0.06,
  jolt: 0,
  sound: 'snap',
};
export const WEAPONS = { sniper: SNIPER, assault: ASSAULT, wildcat: WILDCAT };

// Melee weapons, on F. Only the scythe's damage was given; the rest of its numbers are tuned for feel.
export const SCYTHE = {
  name: 'Scythe',
  damage: 35, // five swings to kill a full-health target
  swing: 0.5, // seconds between swings
  hitFrom: 0.06, hitTo: 0.24, // when in the swing the blade connects
  reach: 3.2, arc: 120, // metres, degrees
  stay: 0.9, // how long it stays out after F before the rifle comes back
  quickStay: 0.4, // the same when F was used to cancel a shot
  specialStay: 0.04, // and after a dash finishes
  special: 'Dash', specialCooldown: 1.5,
  dashSpeed: 26, dashTime: 0.22, dashExit: 9,
  swingSound: 'swing', hitSound: 'slice',
};

export const AXE = {
  name: 'Battle axe',
  damage: 55, // three swings to kill
  swing: 0.7,
  reach: 6 * STUD,
  special: 'Spin', specialCooldown: 4,
  opensWithSpecial: true, // F spins straight away
  spinDamage: 30, // once per target per spin
  spinRadius: 10 * STUD, // all the way around you
  // Not in the stat sheet, chosen for feel:
  hitFrom: 0.1, hitTo: 0.28, arc: 120,
  stay: 1.1, quickStay: 0.45, specialStay: 0.06,
  spinTime: 0.55,
  flat: true, // the step forward stays on the ground and follows slopes, wherever you're looking
  dashSpeed: 11, dashTime: 0.34, dashExit: 6,
  swingSound: 'chop', hitSound: 'thud',
};
export const MELEES = { scythe: SCYTHE, axe: AXE };

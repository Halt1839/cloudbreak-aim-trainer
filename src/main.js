import * as THREE from 'three';
import { buildArena, buildCollision, buildLights, castRay, LEDGES } from './arena.js';
import { buildSky } from './sky.js';
import { Player, EYE } from './player.js';
import { Targets, HEAD, BODY, HP } from './targets.js';
import { Effects } from './effects.js';
import { makeStage } from './viewmodel.js';
import { Rifle } from './rifle.js';
import { AssaultRifle } from './assault.js';
import { Wildcat } from './wildcat.js';
import { Gun } from './gun.js';
import { Recoil } from './recoil.js';
import { FLY, flyPoints } from './fly.js';
import { roundScore } from './score.js';
import { W, TILE, WALL_H } from './layout.js';
import { Melee } from './melee.js';
import { ScytheModel } from './scythe.js';
import { AxeModel } from './axe.js';
import { MELEES, WEAPONS } from './weapons.js';
import { cut as silence, play, setVolume, unlock } from './sound.js';

const $ = (id) => document.getElementById(id);
const RAD = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- Settings ---------------------------------------------------------------
const store = {
  get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return { ...d }; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } },
};
const cfg = store.get('cloudbreak.settings', {
  weapon: 'sniper', melee: 'scythe', mode: 'timed', motion: 'strafe', count: 4, sens: 2, scopeSens: 1, fov: 100, volume: 60, scopeMode: 'hold',
});
const bests = store.get('cloudbreak.best', {});
const COUNTS_TO_RAD = 0.022 * RAD; // same scale as Counter-Strike and Apex, so those sensitivities carry over
const LABEL = { count: (v) => v, sens: (v) => v.toFixed(2), scopeSens: (v) => `${v.toFixed(2)}×`, fov: (v) => `${v}°`, volume: (v) => `${v}%` };

function showLabels() {
  for (const k in LABEL) $(`o-${k}`).textContent = LABEL[k](cfg[k]);
  $('cm').textContent = `${(((360 / (0.022 * cfg.sens)) / 800) * 2.54).toFixed(1)} cm of mouse travel per full turn at 800 DPI`;
}
for (const k in LABEL) {
  $(`s-${k}`).value = cfg[k];
  $(`s-${k}`).addEventListener('input', (e) => { cfg[k] = +e.target.value; changed(k); });
}
if (!WEAPONS[cfg.weapon]) cfg.weapon = 'sniper';
if (!MELEES[cfg.melee]) cfg.melee = 'scythe';
for (const k of ['weapon', 'melee', 'mode', 'motion', 'scopeMode']) {
  for (const r of document.getElementsByName(k)) {
    r.checked = r.value === cfg[k];
    r.addEventListener('change', () => { cfg[k] = r.value; changed(k); });
  }
}
const motion = () => (cfg.mode === 'fly' ? 'fly' : cfg.motion);
const count = () => (cfg.mode === 'fly' ? 1 : cfg.count); // fly trainer targets come one at a time
const preview = () => targets.start(count(), motion(), menuView);
function changed(k) {
  document.body.dataset.mode = cfg.mode;
  if (k === 'weapon') { if (screen === 'pause') equip(); showWeapon(); } // mid-round only in free practice
  if (k === 'melee') { if (screen === 'pause') equipMelee(); showWeapon(); }
  store.set('cloudbreak.settings', cfg); showLabels(); setVolume(cfg.volume / 100);
  if (screen === 'menu' && (k === 'motion' || k === 'count' || k === 'mode')) preview();
}

// --- Scene --------------------------------------------------------------------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 900);
camera.rotation.order = 'YXZ';
scene.add(buildSky(renderer), buildArena(), buildLights());
const player = new Player(buildCollision());
player.onSlide = () => play('slide');
const targets = new Targets(scene);
const fx = new Effects(scene);

// The fly trainer's boundary: a faint curtain that brightens as you get close
const fence = new THREE.Mesh(
  new THREE.PlaneGeometry(W * TILE, WALL_H * TILE).translate(0, (WALL_H * TILE) / 2, FLY.line),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { eye: { value: player.eye } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 eye; varying vec3 vP;
      void main(){
        float near = 1. - smoothstep(0.6, 3.5, distance(vP, eye));
        float foot = 1. - smoothstep(0., .9, vP.y);
        gl_FragColor = vec4(.18, .42, .85, .05 + .4 * foot * foot + .4 * near);
      }`,
  }),
);
fence.visible = false; scene.add(fence);
const stage = makeStage(); // the first-person pass
const models = { sniper: new Rifle(stage), assault: new AssaultRifle(stage), wildcat: new Wildcat(stage) };
let rifle = models[cfg.weapon]; // the one in your hands
const blades = { scythe: new ScytheModel(stage.scene), axe: new AxeModel(stage.scene) };
let blade = blades[cfg.melee];

const VIEW = new THREE.Vector3(-13.8, 13.6, -17.6); // the corner the side screenshot was taken from
const AIM = new THREE.Vector3(0.6, 4.6, 0);
const menuView = { eye: VIEW, yaw: Math.atan2(VIEW.x - AIM.x, VIEW.z - AIM.z) };

let quality = Math.min(devicePixelRatio, 2);
function resize() {
  const w = innerWidth; const h = innerHeight;
  renderer.setPixelRatio(quality); renderer.setSize(w, h, false);
  camera.aspect = stage.camera.aspect = w / h; stage.camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// --- Round state ------------------------------------------------------------
let screen = 'menu'; // menu | play | pause | results
let run = null; let gun = new Gun(WEAPONS[cfg.weapon]); let melee = new Melee(MELEES[cfg.melee]);
const keys = {}; let fireHeld = false;
const recoil = new Recoil();
let kick = 0;
const COLORS = {
  target: ['#e8402c', '#e8402c', '#25325c', '#ffb21f'].map((c) => new THREE.Color(c)),
  dust: ['#b9bccd', '#8e91a8'].map((c) => new THREE.Color(c)),
};

function show(name) { screen = name; document.body.dataset.screen = name; }

// Put the chosen gun in your hands, fully loaded
function equip() {
  gun = new Gun(WEAPONS[cfg.weapon], { refill: cfg.mode !== 'loadout' }); gun.on = onGun;
  if (melee.out) gun.holster();
  for (const m of Object.values(models)) m.hide();
  rifle = models[cfg.weapon]; silence('fire', 'reload'); recoil.reset();
}

function equipMelee() {
  if (melee.out) gun.draw();
  melee = new Melee(MELEES[cfg.melee]); melee.on = onMelee;
  for (const m of Object.values(blades)) m.hide();
  blade = blades[cfg.melee];
}

function begin() {
  equipMelee(); equip();
  run = {
    weapon: cfg.weapon, mode: cfg.mode, motion: motion(), count: count(), wait: cfg.mode === 'free' ? 0 : 3, clock: cfg.mode === 'timed' || cfg.mode === 'fly', points: 0, away: 0,
    shots: 0, hits: 0, time: 0, heads: 0, kills: 0, cuts: 0, far: 0, map: [], over: 0, beep: 4,
  };
  if (run.clock) run.time = 60;
  fence.visible = run.mode === 'fly'; player.zMax = fence.visible ? FLY.line : Infinity;
  const l = LEDGES.reduce((a, b) => (a.z < b.z ? a : b)); // the ledge at the near end
  const spot = { x: l.x1 - 3.5, y: l.y, z: l.z };
  player.place(spot, Math.atan2(spot.x - 1, spot.z - 4)); player.pitch = run.mode === 'fly' ? 0.12 : -0.16;
  for (const k in keys) keys[k] = false;
  fireHeld = false; scopeHeld.clear(); fx.reset(); targets.clear(); kick = 0; $('pops').replaceChildren(); $('count').textContent = '';
  if (!run.wait) targets.start(run.count, run.motion, player);
}

function onGun(e) {
  if (e === 'fire') shoot();
  else if (e === 'reload') play('reload', gun.reloadTotal);
  else if (e === 'dry') play('dry');
}

let earlyShot = -1e9; // a click made while the melee weapon is on its way out belongs to the gun
function onMelee(e) {
  if (e === 'out') { gun.holster(); rifle.cancel(); silence('fire', 'reload'); }
  else if (e === 'swing') play(melee.spec.swingSound);
  else if (e === 'special') { player.dash(melee.spec); play(melee.spec.special.toLowerCase()); }
  else { // back to the rifle, straight into the scope if it's still being held
    gun.draw();
    if (cfg.scopeMode === 'hold' && scopeHeld.size) gun.wantScope = true;
    else if (performance.now() - earlyShot < 250) gun.trigger();
  }
}

// Melee damage, once per target for each swing or spin
function strike(reach, arc, damage, struck) {
  for (const b of targets.inArc(player.eye, player.yaw, reach, arc)) {
    if (struck.has(b)) continue;
    struck.add(b);
    const dead = targets.hurt(b, damage);
    dir.set(b.x - player.eye.x, 0.4, b.z - player.eye.z).normalize();
    if (dead) { run.cuts++; if (run.mode !== 'loadout') run.kills++; } // the one-loadout drill only scores the gun
    impact({ x: b.x, y: b.y + 1, z: b.z }, b, damage, dead, false); play(melee.spec.hitSound);
  }
}

// Debris, hit marker and damage number, shared by both weapons
function impact(at, b, dmg, dead, head, byDamage) {
  if (dead) { play('kill'); fx.burst({ x: b.x, y: b.y + 1, z: b.z }, 34, COLORS.target, { speed: 2.6, size: 0.12, life: 0.9, push: dir, spread: 0.45, floor: b.floor }); }
  else fx.burst(at, 8, COLORS.target, { speed: 1.6, size: 0.05, life: 0.5 });
  let text = dmg;
  if (run.mode === 'fly') { const n = flyPoints(b, dead, byDamage ? HP - b.hp : null); run.points += n; if (n) text = `+${n}`; }
  const m = $('marker'); m.setAttribute('class', ''); void m.getBoundingClientRect();
  m.setAttribute('class', `on${head ? ' head' : ''}${dead ? ' kill' : ''}`);
  popup(text, head ? 'head' : '');
}
function popup(text, cls) {
  const pop = document.createElement('span'); pop.textContent = text; pop.className = cls;
  for (const old of [...$('pops').children]) if ((old.className === 'lost') === (cls === 'lost')) old.remove();
  pop.onanimationend = () => pop.remove(); $('pops').append(pop);
}
targets.onLaunch = (b) => {
  if (screen !== 'play') return;
  const dx = b.x - player.eye.x; const dz = b.z - player.eye.z; // -1 is hard left, 1 is hard right
  play('launch', 0.9 * ((dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / (Math.hypot(dx, dz) || 1)));
};
targets.onEscape = () => {
  if (screen !== 'play' || !live()) return;
  run.points += FLY.escape; run.away++; popup(`${FLY.escape} got away`.replace('-', '−'), 'lost'); play('escape');
};

const dir = new THREE.Vector3(); const right = new THREE.Vector3(); const up = new THREE.Vector3();
const end = new THREE.Vector3(); const muzzle = new THREE.Vector3(); const nrm = new THREE.Vector3(); const eul = new THREE.Euler(0, 0, 0, 'YXZ');

function shoot() {
  // Aim comes straight from the mouse at the moment of the click, not from the last drawn frame
  eul.set(player.pitch, player.yaw, 0);
  dir.set(0, 0, -1).applyEuler(eul); right.set(1, 0, 0).applyEuler(eul); up.set(0, 1, 0).applyEuler(eul);
  if (rifle.root.visible) {
    rifle.muzzle(muzzle); // start the tracer where the barrel is drawn
    const h = Math.tan((camera.fov / 2) * RAD);
    end.set(muzzle.x * h * camera.aspect, muzzle.y * h, -1).multiplyScalar(1.4).applyEuler(eul);
    muzzle.copy(player.eye).add(end);
  } else muzzle.copy(player.eye).addScaledVector(dir, 3.4).addScaledVector(up, -0.09);
  const r = Math.tan((gun.spread / 2) * RAD) * Math.sqrt(Math.random()); const a = Math.random() * Math.PI * 2;
  dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();

  run.shots++; rifle.fire(); kick = gun.spec.jolt; play(gun.spec.sound ?? (gun.spec.auto ? 'burst' : 'fire'));
  recoil.kick(gun.recoil); // after the aim for this shot is settled
  const o = player.eye;
  const wall = castRay(o.x, o.y, o.z, dir.x, dir.y, dir.z, 300);
  const hit = targets.cast(o, dir, wall ? wall.t : 300);
  const off = targets.offset(o, dir);
  if (off) run.map.push({ ...off, kind: hit ? (hit.head ? 'head' : 'body') : 'miss' });
  end.copy(o).addScaledVector(dir, hit ? hit.t : wall ? wall.t : 300);
  fx.trace(muzzle, end, (1 - 0.55 * gun.scope) * (gun.spec.auto ? 0.6 : 1));

  if (hit) {
    const dmg = gun.damage(hit.head, hit.t); const b = hit.target;
    run.hits++; if (hit.head) run.heads++;
    const dead = targets.hurt(b, dmg);
    play(gun.spec.auto ? (hit.head ? 'tickHead' : 'tick') : hit.head ? 'head' : 'hit');
    if (dead) { run.kills++; run.far = Math.max(run.far, hit.t); }
    impact(end, b, dmg, dead, hit.head, gun.spec.auto);
  } else if (wall) {
    nrm.set(wall.n[0], wall.n[1], wall.n[2]);
    fx.mark(end, nrm); fx.burst(end, 9, COLORS.dust, { speed: 1.5, size: 0.04, life: 0.5, push: nrm, spread: 0.03 });
  }
}

function finish() {
  show('results'); document.exitPointerLock?.();
  const r = run; const flying = r.mode === 'fly';
  const shot = r.mode === 'loadout' ? r.kills : r.kills - r.cuts; // kills made with the gun
  const s = roundScore({ ...r, gunKills: shot }); const score = flying ? r.points : s.total;
  // Bests from before scores existed were kill counts, so scores are kept apart from them
  const key = `${r.mode}:${r.motion}:${r.count}${r.weapon === 'sniper' ? '' : `:${r.weapon}`}${flying ? '' : ':score'}`;
  fence.visible = false;
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–');
  $('r-kills').textContent = String(score).replace('-', '−'); $('r-word').textContent = score === 1 ? 'point' : 'points';
  $('r-how').textContent = flying ? '' : `(${s.accuracy.toFixed(1)} for accuracy + ${s.headshots.toFixed(1)} for headshots) × ${s.shotsPerKill.toFixed(1)} shots per kill`;
  const old = bests[key];
  if (r.mode === 'free') $('r-best').textContent = 'Free practice doesn’t count towards your bests.';
  else if (old === undefined || score > old) {
    bests[key] = score; store.set('cloudbreak.best', bests);
    $('r-best').textContent = old === undefined ? 'First score on this setup.' : `New best. The old one was ${old}.`;
  } else $('r-best').textContent = `Your best on this setup is ${old}.`;
  const rows = [
    ['Shot accuracy', `${pct(r.hits, r.shots)} (${r.hits} of ${r.shots})`],
    ['Headshots', `${pct(r.heads, r.hits)} of hits`],
    ['Shots per kill', shot ? (r.shots / shot).toFixed(1) : '–'],
    ['Melee kills', r.cuts],
    ['Longest kill', r.far ? `${r.far.toFixed(0)} m` : '–'],
  ];
  rows.unshift(['Kills', r.kills]);
  if (flying) rows.splice(1, 0, ['Got away', r.away ? `${r.away} (−${r.away * -FLY.escape} points)` : '0']);
  if (!r.clock) rows.push(['Time', `${r.time.toFixed(1)} s`]);
  $('r-stats').innerHTML = rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  drawShotMap(r.map);
  $('b-again').focus();
}

// Every shot plotted on the target's real hitbox, at scale (1 unit = 1 cm)
function drawShotMap(shots) {
  const c = (m) => (m * 100).toFixed(1);
  const fill = { head: '#c47a00', body: '#e8402c', miss: 'none' };
  const inFrame = shots.filter((s) => Math.abs(s.right) < 1.08 && s.up > -0.1 && s.up < 2.12);
  $('shotmap').innerHTML = `
    <path d="M-110 0H110" stroke="#9aa0bb" stroke-width="1"/>
    <rect x="${c(-BODY.r)}" y="${c(-(BODY.y1 + BODY.r))}" width="${c(BODY.r * 2)}" height="${c(BODY.y1 - BODY.y0 + BODY.r * 2)}" rx="${c(BODY.r)}" fill="#b7bcd2"/>
    <circle cy="${c(-HEAD.y)}" r="${c(HEAD.r)}" fill="#949bb9"/>
    ${inFrame.map((s) => `<circle cx="${c(s.right)}" cy="${c(-s.up)}" r="${inFrame.length > 80 ? 2 : 3.2}" fill="${fill[s.kind]}" stroke="${s.kind === 'miss' ? '#141d3d' : '#fff'}" stroke-width="1.3"/>`).join('')}`;
  const misses = shots.filter((s) => s.kind === 'miss');
  let tip = 'Each dot is a shot that passed near a target. Hollow dots missed or hit cover.';
  if (misses.length >= 3) {
    const side = misses.reduce((t, s) => t + s.right, 0) / misses.length;
    if (Math.abs(side) > 0.18) tip = `Your misses land ${Math.abs(side * 100).toFixed(0)} cm to the ${side > 0 ? 'right' : 'left'} on average. Hollow dots missed or hit cover.`;
  }
  $('r-tip').textContent = shots.length ? tip : 'No shots passed near a target this round.';
}

// --- Mouse capture ------------------------------------------------------------
function lockOnce(opts) {
  return new Promise((ok, no) => {
    const done = (f, e) => { clearTimeout(t); document.removeEventListener('pointerlockchange', a); document.removeEventListener('pointerlockerror', b); f(e); };
    const a = () => { if (document.pointerLockElement === canvas) done(ok); };
    const b = () => done(no, new Error('refused'));
    const t = setTimeout(b, 1200);
    document.addEventListener('pointerlockchange', a); document.addEventListener('pointerlockerror', b);
    try { canvas.requestPointerLock(opts)?.catch?.((e) => done(no, e)); } catch (e) { done(no, e); }
  });
}
let capturing = false; let raw = true;
async function capture() {
  if (capturing) return false;
  capturing = true; $('error').textContent = '';
  try {
    // Browsers refuse to re-capture for about a second after Esc, so keep trying briefly
    for (let i = 0; i < 6; i++) {
      try { await lockOnce(raw ? { unadjustedMovement: true } : undefined); return true; } catch (e) {
        if (e.name === 'NotSupportedError') { raw = false; i--; } else await new Promise((r) => setTimeout(r, 300));
      }
    }
    $('error').textContent = 'The browser wouldn’t hand over the mouse. Wait a second and click again, or open the game in its own tab.';
    return false;
  } finally { capturing = false; }
}
async function enter(fresh) { unlock(); setVolume(cfg.volume / 100); if (await capture()) { if (fresh) begin(); show('play'); last = performance.now(); } }

$('b-start').onclick = $('b-again').onclick = $('b-restart').onclick = () => enter(true);
$('b-resume').onclick = () => enter(false);
$('b-end').onclick = finish;
$('b-menu').onclick = () => { show('menu'); run = null; fence.visible = false; fx.reset(); preview(); };
$('b-full').hidden = !document.fullscreenEnabled;
$('b-full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement || screen !== 'play') return;
  for (const k in keys) keys[k] = false;
  fireHeld = false; scopeHeld.clear(); melee.held = false; gun.wantScope = false; gun.buffered = 0; show('pause'); $('b-resume').focus();
});

// Right click and E both scope. When holding, letting go of one keeps the scope up while the other is down.
const scopeHeld = new Set();
function scopeDown(by) {
  scopeHeld.add(by);
  if (melee.out) { if (live()) melee.special(); return; } // with a melee weapon out, the scope button dashes or spins
  if (live() && gun.cancel()) { rifle.cancel(); silence('fire'); }
  const was = gun.wantScope;
  gun.wantScope = cfg.scopeMode === 'toggle' ? !was : true;
  if (gun.wantScope && !was) play('scope');
}
function scopeUp(by) { scopeHeld.delete(by); if (cfg.scopeMode === 'hold' && !scopeHeld.size) gun.wantScope = false; }

const live = () => screen === 'play' && !run.wait && !run.over;
document.addEventListener('mousemove', (e) => {
  if (screen !== 'play' || !document.pointerLockElement) return;
  // Scoped, the same hand movement covers the same distance on screen, times the multiplier
  const k = COUNTS_TO_RAD * cfg.sens * (zoomRatio < 1 ? zoomRatio * (1 + (cfg.scopeSens - 1) * gun.scope) : 1);
  player.look(e.movementX * k, e.movementY * k); recoil.counter(-e.movementX * k, -e.movementY * k);
  rifle.turn(e.movementX * k * 0.5, e.movementY * k * 0.5);
});
document.addEventListener('mousedown', (e) => {
  if (screen !== 'play') return;
  e.preventDefault();
  if (e.button === 0) fireHeld = true;
  if (e.button === 0 && live()) { if (!melee.out) gun.trigger(); else if (melee.quick && !melee.held) earlyShot = performance.now(); else melee.swing(); }
  if (e.button === 2) scopeDown('mouse');
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) fireHeld = false; if (e.button === 2) scopeUp('mouse'); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('keydown', (e) => {
  if (screen !== 'play') return;
  if (!e.metaKey && !e.ctrlKey) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'Space' && !e.repeat) player.jumpQueued = 0.12;
  if (e.code === 'KeyC' && !e.repeat && !e.metaKey && !e.ctrlKey) player.slideQueued = 0.2; // also lets you press it just before landing
  if (e.code === 'KeyF' && !e.repeat && live()) { const quick = !melee.out && gun.cooldown > 0; melee.press(quick); }
  if (e.code === 'KeyE' && !e.repeat) scopeDown('key');
  if (e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey && live() && gun.reload() && melee.out) melee.stow();
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyE') scopeUp('key'); if (e.code === 'KeyF') melee.held = false; });

// --- Heads-up display -----------------------------------------------------------
const shown = {}; const point = new THREE.Vector3();
const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
function hud(vfov) {
  const r = run;
  put('h-time', r.clock ? Math.max(0, r.time).toFixed(1) : r.mode === 'loadout' ? gun.mag + gun.reserve : Math.floor(r.time));
  put('h-timelabel', r.mode === 'loadout' ? 'shots left' : 'seconds');
  $('h-time').classList.toggle('low', r.clock && r.time < 10);
  put('h-kills', r.mode === 'fly' ? String(r.points).replace('-', '−') : r.kills); put('h-killslabel', r.mode === 'fly' ? 'points' : 'kills'); put('h-acc', r.shots ? `${Math.round((r.hits / r.shots) * 100)}%` : '–');
  put('h-mag', gun.mag); put('h-res', gun.reserve);
  if ($('pips').childElementCount !== gun.spec.mag) { $('pips').innerHTML = '<i></i>'.repeat(gun.spec.mag); $('pips').style.setProperty('--n', gun.spec.mag); $('pips').classList.toggle('many', gun.spec.mag > 10); shown.pips = -1; }
  if (shown.pips !== gun.mag) { shown.pips = gun.mag; [...$('pips').children].forEach((p, i) => p.classList.toggle('on', i < gun.mag)); }

  // Fly trainer: point at the target while it's out of view
  const b = r.mode === 'fly' && targets.list.find((t) => t.alive);
  let show = false;
  if (b) {
    const v = point.set(b.x, b.y + 1, b.z).applyMatrix4(camera.matrixWorldInverse);
    const h = Math.tan((vfov / 2) * RAD) * Math.max(-v.z, 0.001);
    show = v.z > 0 || Math.abs(v.y) > h || Math.abs(v.x) > h * camera.aspect;
    if (show) $('arrow').style.transform = `rotate(${(-Math.atan2(v.y, v.x)).toFixed(3)}rad) translateX(27vh)`;
  }
  $('arrow').style.opacity = show ? 1 : 0;

  const scoped = THREE.MathUtils.clamp((gun.scope - 0.72) / 0.28, 0, 1);
  $('scope').style.opacity = gun.spec.irons ? 0 : scoped;
  $('cross').style.opacity = gun.spec.irons ? 1 : 1 - scoped;
  $('cross').classList.toggle('dot', !!gun.spec.irons && gun.scope > 0.5); // iron sights keep just the centre dot
  const gap = melee.out ? 0 : (Math.tan((gun.spread / 2) * RAD) / Math.tan((vfov / 2) * RAD)) * (innerHeight / 2); // true size of the spread
  $('cross').style.setProperty('--gap', `${Math.max(5, gap).toFixed(1)}px`);
  const left = gun.reloading ? gun.reloadLeft / gun.reloadTotal : gun.spec.auto ? 0 : gun.cooldown / gun.spec.cooldown;
  $('ring').style.opacity = left > 0 ? 1 - scoped : 0; // the scope view stays clean
  $('ammo').style.setProperty('--left', left.toFixed(3));
  $('ring').setAttribute('class', gun.reloading ? 'reload' : '');
  $('ring').lastElementChild.style.strokeDashoffset = left;
  put('note', melee.out ? (melee.wait > 0 ? `${melee.spec.special} in ${melee.wait.toFixed(1)}` : `${melee.spec.special} ready`) : gun.reloading ? 'Reloading' : gun.spent && !gun.refill ? 'Out of ammo' : gun.mag === 1 && !gun.cooldown && !gun.spec.auto ? 'Last round' : '');
}
function showWeapon() {
  document.body.dataset.weapon = cfg.weapon; document.body.dataset.melee = cfg.melee;
  const S = WEAPONS[cfg.weapon]; const M = MELEES[cfg.melee];
  const fill = (id, name, list) => { $(id).setAttribute('aria-label', `${name} stats`); $(id).innerHTML = list.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); };
  const rows = S.falloff
    ? [['Damage', `${S.damage} → ${S.farDamage}`], ['Critical', `${S.crit} → ${S.farCrit}`], ['Dropoff range', `${S.falloff.map((m) => m.toFixed(0)).join(' → ')} m`]]
    : [['Damage', S.damage], ['Critical', `${S.damage * S.critMultiplier} (${S.critMultiplier}×)`]];
  rows.push(['Cooldown', `${S.cooldown.toFixed(2)}s`], ['Ammo', `${S.mag}/${S.reserve}`],
    ['Reload', `${S.reload.toFixed(2)}s`], ...(S.emptyReload === S.reload ? [] : [['Empty reload', `${S.emptyReload.toFixed(2)}s`]]), ['Spread', `${S.spread.toFixed(1)}°`], ['Aim spread', `${S.aimSpread.toFixed(1)}°`]);
  if (S.recoil) rows.push(['Recoil', `${S.recoil * 100}%`], ['Aim recoil', `${S.aimRecoil * 100}%`]);
  fill('spec', S.name, rows);
  fill('spec-melee', M.name, [[M.name, `${M.damage} damage`], ['Cooldown', `${M.swing.toFixed(2)}s`], ['Reach', `${M.reach.toFixed(1)} m`], [`${M.special} cooldown`, `${M.specialCooldown.toFixed(2)}s`],
    ...(M.spinTime ? [['Spin damage', M.spinDamage], ['Spin radius', `${M.spinRadius.toFixed(1)} m`]] : [])]);
}

// --- Loop -----------------------------------------------------------------------
let last = performance.now(); let zoomRatio = 1; let lean = 0; let rush = 0; let slow = 0; let frames = 0;

function update(dt) {
  const r = run;
  if (r.wait > 0) {
    r.wait = Math.max(0, r.wait - dt);
    const n = Math.ceil(r.wait);
    if (n !== r.beep) { r.beep = n; play(n ? 'count' : 'go'); $('count').textContent = n || ''; if (!n) targets.start(r.count, r.motion, player); }
  } else if (r.over) {
    r.over -= dt; if (r.over <= 0) { finish(); return; }
  } else {
    r.time += r.clock ? -dt : dt;
    if (r.clock && r.time <= 0) { finish(); return; }
  }
  gun.held = fireHeld && live();
  gun.update(dt); melee.update(dt);
  if (r.mode === 'loadout' && gun.spent && !r.over) r.over = 1; // let the last shot land
  const push = recoil.update(dt); if (push.x || push.y) player.look(-push.x, -push.y);
  player.update(dt, keys, gun.scope * (gun.spec.aimSlow ?? 1));
  if (live()) {
    const m = melee.spec;
    if (melee.hitting) strike(m.reach, m.arc, m.damage, melee.struck);
    if (melee.spinning) strike(m.spinRadius, 360, m.spinDamage, melee.spun);
  }
  targets.update(dt, player);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.25); last = now;
  if (dt <= 0) return;

  // Trade resolution for frame rate on slower machines
  if (document.hasFocus() && dt < 0.2) {
    slow += dt; frames++;
    if (slow > 2) { if (frames / slow < 50 && quality > 0.75) { quality = Math.max(0.75, quality - 0.5); resize(); } slow = frames = 0; }
  }

  if (screen === 'play') update(dt);
  if (screen !== 'pause') fx.update(dt);

  let vfov = 2 * Math.atan(Math.tan((cfg.fov / 2) * RAD) * (9 / 16)) / RAD;
  if (screen === 'menu' || screen === 'results') {
    targets.update(dt, menuView);
    vfov = 78;
    const t = calm ? 0 : now / 1000;
    camera.position.copy(VIEW); camera.position.y += Math.sin(t * 0.25) * 0.25;
    camera.lookAt(AIM);
    const side = innerWidth > 800 ? 430 : 0;
    camera.setViewOffset(innerWidth + side, innerHeight, 0, 0, innerWidth, innerHeight);
    camera.aspect = (innerWidth + side) / innerHeight;
  } else {
    camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight;
    const hip = Math.tan((vfov / 2) * RAD);
    const z = gun.scope * gun.scope * (3 - 2 * gun.scope);
    zoomRatio = 1 / (1 + (gun.spec.zoom - 1) * z);
    vfov = (2 * Math.atan(hip * zoomRatio)) / RAD;
    if (screen === 'play') kick *= Math.exp(-dt * 8);
    camera.position.copy(player.eye);
    camera.rotation.set(player.pitch + (calm ? 0 : kick * 0.05 * (0.35 + 0.65 * zoomRatio)), player.yaw, 0);
    lean += ((player.sliding && !calm ? 0.035 * (1 - z) : 0) - lean) * (1 - Math.exp(-12 * dt));
    camera.rotation.z = lean;
  }
  rush += ((player.dashing && !player.dashSpec.flat && screen === 'play' && !calm ? 1 : 0) - rush) * (1 - Math.exp(-14 * dt));
  camera.fov = vfov * (1 + 0.1 * rush); camera.updateProjectionMatrix();
  renderer.clear(); renderer.render(scene, camera);
  if (screen === 'play') {
    rifle.update(dt, gun, player.grounded && !player.sliding ? Math.hypot(player.vel.x, player.vel.z) : 0, calm, player.sliding, melee.out);
    blade.update(dt, melee, player.dashing, calm);
    if (rifle.root.visible || blade.root.visible) { renderer.clearDepth(); renderer.render(stage.scene, stage.camera); }
    hud(vfov);
  }
}

showLabels(); showWeapon(); document.body.dataset.mode = cfg.mode;
preview();
requestAnimationFrame(frame);
if (import.meta.env.DEV) window.game = { player, targets, camera, renderer, scene, cfg, EYE, get gun() { return gun; }, get run() { return run; }, get melee() { return melee; }, get rifle() { return rifle; }, stage, models, recoil, blades };

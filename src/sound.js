// All sounds are synthesised, so there are no files to load.
let ctx; let out; let bus; let noise; let volume = 0.6;

export function unlock() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12;
  out = ctx.createGain(); out.gain.value = volume ** 2; out.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function setVolume(v) { volume = v; if (out) out.gain.value = v ** 2; }

function env(at, peak, decay) {
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  g.connect(bus ?? out); return g;
}
function hiss(delay, peak, decay, type, from, to = from, Q = 0.7) {
  const at = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = Q;
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + decay);
  s.connect(f).connect(env(at, peak, decay)); s.start(at, Math.random()); s.stop(at + decay + 0.05);
}
function tone(delay, peak, decay, from, to = from, type = 'sine') {
  const at = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + decay);
  o.connect(env(at, peak, decay)); o.start(at); o.stop(at + decay + 0.05);
}
const click = (t, f = 2600, v = 0.25) => { hiss(t, v, 0.035, 'bandpass', f, f * 0.7, 2.5); tone(t, v * 0.25, 0.03, f * 0.4); };

const SOUNDS = {
  fire() {
    hiss(0, 1.1, 0.09, 'highpass', 900); hiss(0, 1.3, 0.34, 'lowpass', 5200, 260);
    tone(0, 1.1, 0.2, 170, 38); hiss(0.05, 0.3, 1.1, 'lowpass', 1300, 180);
    click(0.4, 2300); click(0.6, 1700); click(0.78, 1900); click(1.02, 2700);
  },
  burst() { // one assault rifle round
    hiss(0, 0.6, 0.05, 'highpass', 1500); hiss(0, 0.75, 0.13, 'lowpass', 4200, 420); tone(0, 0.65, 0.09, 210, 62);
  },
  snap() { // one Wildcat round, lighter because they come so fast
    hiss(0, 0.42, 0.035, 'highpass', 2200); hiss(0, 0.5, 0.075, 'lowpass', 5200, 700); tone(0, 0.45, 0.055, 290, 95);
  },
  tick() { tone(0, 0.22, 0.04, 950, 760, 'triangle'); },
  tickHead() { tone(0, 0.3, 0.07, 1975); },
  hit() { tone(0, 0.4, 0.07, 950, 700, 'triangle'); hiss(0, 0.25, 0.04, 'bandpass', 1800); },
  head() { tone(0, 0.5, 0.28, 1975); tone(0, 0.3, 0.2, 2960); hiss(0, 0.3, 0.03, 'highpass', 4000); },
  kill() { tone(0.05, 0.34, 0.12, 660, 660, 'triangle'); tone(0.13, 0.36, 0.24, 990, 990, 'triangle'); },
  dry() { click(0, 3200, 0.3); },
  scope() { hiss(0, 0.07, 0.08, 'bandpass', 1500, 3200); },
  reload(total) { click(total * 0.17, 1500, 0.35); click(total * 0.64, 1900, 0.45); if (total > 2) click(total * 0.82, 2100); click(total * 0.93, 2800); },
  slide() { hiss(0, 0.32, 0.6, 'bandpass', 900, 350, 0.8); hiss(0, 0.2, 0.12, 'lowpass', 500); },
  swing() { hiss(0, 0.5, 0.2, 'bandpass', 700, 2600, 1.2); },
  chop() { hiss(0, 0.6, 0.3, 'bandpass', 380, 1500, 1.1); tone(0, 0.22, 0.24, 120, 70); },
  spin() { hiss(0, 0.55, 0.26, 'bandpass', 420, 1700, 1.1); hiss(0.26, 0.6, 0.32, 'bandpass', 480, 1900, 1.1); tone(0, 0.28, 0.45, 130, 65); },
  thud() { hiss(0, 0.6, 0.1, 'lowpass', 2600, 400); tone(0, 0.6, 0.16, 190, 55, 'triangle'); },
  slice() { hiss(0, 0.6, 0.09, 'highpass', 2400); tone(0, 0.4, 0.12, 300, 90, 'triangle'); },
  dash() { hiss(0, 0.6, 0.35, 'bandpass', 2200, 320, 0.7); tone(0, 0.3, 0.2, 190, 70); },
  launch() { hiss(0, 0.7, 0.55, 'bandpass', 420, 1900, 0.9); tone(0, 0.2, 0.35, 160, 420, 'triangle'); },
  escape() { tone(0, 0.35, 0.16, 330, 300, 'triangle'); tone(0.14, 0.35, 0.28, 247, 200, 'triangle'); },
  count() { tone(0, 0.25, 0.1, 520); },
  go() { tone(0, 0.32, 0.3, 1040); },
};
// Rifle sounds run on for over a second, so they get their own channel that can be cut short
const channels = {};
export function play(name, arg) {
  if (!ctx || volume <= 0) return;
  if (name === 'fire' || name === 'reload') { bus = channels[name] = ctx.createGain(); bus.connect(out); }
  if (name === 'launch' && ctx.createStereoPanner) { bus = ctx.createStereoPanner(); bus.pan.value = arg; bus.connect(out); }
  SOUNDS[name](arg); bus = null;
}
export function cut(...names) {
  for (const n of names) {
    const c = channels[n]; if (!c) continue;
    delete channels[n];
    c.gain.setTargetAtTime(0, ctx.currentTime, 0.008); // fast fade, so it doesn't pop
    setTimeout(() => c.disconnect(), 80);
  }
}

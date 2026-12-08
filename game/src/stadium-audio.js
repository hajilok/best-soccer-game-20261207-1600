// Procedural Web Audio stadium soundscape: continuous reactive crowd bed, kicks, crosses, slides, woodwork, net, whistles, goal roar.
export function createMatchAudio() {
  const s = { ctx: null, buf: null, muted: false, bed: null };
  return {
    unlock() { ensureAudioContext(s); }, isMuted() { return s.muted; },
    setMuted(v) { s.muted = Boolean(v); if (s.bed && s.ctx) s.bed.g.gain.setTargetAtTime(s.muted ? 0 : 0.035, s.ctx.currentTime, 0.08); },
    updateCrowdAmbience(e, a) { updateCrowdAmbience(s, e, a); }, playKickSound(k, i) { playKickSound(s, k, i); },
    playPostClang() { playPostClang(s); }, playNetRipple() { playNetRipple(s); },
    playCrowdGoalRoar(h) { playCrowdGoalRoar(s, h); }, playRefereeWhistle(k) { playRefereeWhistle(s, k); },
  };
}
export function updateCrowdAmbience(s, e, a) {
  if (!s.bed || !s.ctx) return; const t = s.ctx.currentTime;
  s.bed.g.gain.setTargetAtTime(s.muted || !a ? 0 : 0.025 + e * 0.085, t, 0.14); s.bed.f.frequency.setTargetAtTime(320 + e * 820, t, 0.14);
}
export function playKickSound(s, k = 'pass', iv = 0.7) {
  const ac = ensureAudioContext(s); if (!ac) return; const t = ac.currentTime;
  if (k === 'slide') { playFilteredNoise(ac, s.buf, t, 1600, 420, 1.1, 0.2 * iv, 0.32); return; }
  const o = ac.createOscillator(), g = ac.createGain(), f = ({ shot: 148, cross: 168, through: 174, tackle: 116, touch: 215 }[k] ?? 162) * (0.9 + iv * 0.25);
  o.type = k === 'shot' ? 'triangle' : 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  env(g, t, 0.008, (k === 'touch' ? 0.07 : 0.22) * (0.65 + iv * 0.55), k === 'shot' ? 0.17 : 0.11);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.19); if (s.buf && k !== 'touch') playFilteredNoise(ac, s.buf, t, k === 'shot' ? 1300 : 950, 900, 1.6, 0.14 * iv, 0.08);
}
export function playPostClang(s) {
  const ac = ensureAudioContext(s); if (!ac) return; const t = ac.currentTime;
  for (const f of [430, 685, 1140]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.11, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.48); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.5); }
}
export function playNetRipple(s) { const ac = ensureAudioContext(s); if (ac && s.buf) playFilteredNoise(ac, s.buf, ac.currentTime, 2200, 520, 1.3, 0.24, 0.34); }
export function playCrowdGoalRoar(s, h = true) {
  const ac = ensureAudioContext(s); if (!ac || !s.buf) return; const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = s.buf; src.loop = true; f.type = 'bandpass'; f.Q.value = 0.72; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(h ? 1240 : 880, t + 0.42); f.frequency.exponentialRampToValueAtTime(480, t + 2.3);
  env(g, t, 0.16, h ? 0.32 : 0.21, 2.5); src.connect(f).connect(g).connect(ac.destination); src.start(t); src.stop(t + 2.55); playFilteredNoise(ac, s.buf, t + 0.1, 3400, 900, 1.9, 0.1, 0.65);
  if (h) for (const [fq, d] of [[293.66, 0.08], [369.99, 0.12], [440, 0.16]]) { const o = ac.createOscillator(), og = ac.createGain(), lp = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = fq; lp.type = 'lowpass'; lp.frequency.value = 1080; env(og, t + d, 0.1, 0.048, 0.95); o.connect(lp).connect(og).connect(ac.destination); o.start(t + d); o.stop(t + d + 1); }
}
export function playRefereeWhistle(s, k = 'kickoff') {
  const ac = ensureAudioContext(s); if (!ac) return; const t0 = ac.currentTime;
  for (const [o, d] of k === 'fulltime' ? [[0, 0.22], [0.28, 0.22], [0.56, 0.56]] : k === 'halftime' ? [[0, 0.22], [0.3, 0.36]] : [[0, 0.3]]) {
    const c = ac.createOscillator(), lf = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain();
    c.frequency.value = 2860; lf.frequency.value = 34; lg.gain.value = 95; lf.connect(lg).connect(c.frequency); env(g, t0 + o, 0.02, 0.11, d);
    c.connect(g).connect(ac.destination); c.start(t0 + o); lf.start(t0 + o); c.stop(t0 + o + d + 0.02); lf.stop(t0 + o + d + 0.02);
  }
}
function ensureAudioContext(s) {
  if (s.muted) return null;
  if (!s.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; s.ctx = new AC(); const b = s.ctx.createBuffer(1, Math.floor(s.ctx.sampleRate * 2.2), s.ctx.sampleRate), ch = b.getChannelData(0); let l = 0; for (let i = 0; i < ch.length; i++) { l = (l + (Math.random() * 2 - 1) * 0.24) * 0.94; ch[i] = l * 2.2; } s.buf = b; }
  if (s.ctx.state === 'suspended') s.ctx.resume().catch(() => {});
  if (!s.bed && s.ctx && s.buf) { const src = s.ctx.createBufferSource(), f = s.ctx.createBiquadFilter(), g = s.ctx.createGain(); src.buffer = s.buf; src.loop = true; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.65; g.gain.value = 0.025; src.connect(f).connect(g).connect(s.ctx.destination); src.start(); s.bed = { src, f, g }; }
  return s.ctx;
}
function playFilteredNoise(ac, buf, t, f0, f1, q, amp, d) { const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = buf; f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d * 0.9); f.Q.value = q; env(g, t, 0.02, amp, d); src.connect(f).connect(g).connect(ac.destination); src.start(t); src.stop(t + d + 0.02); }
function env(g, t, a, v, d) { g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.001, t + d); }

// Procedural Web Audio stadium soundscape: continuous reactive crowd bed,
// leather kicks, lofted crosses, turf slide scrapes, woodwork clang, net swish, whistles, and goal roar.
export function createMatchAudio() {
  const s = { ctx: null, buf: null, muted: false, bed: null };
  return {
    unlock() { ensure(s); }, isMuted() { return s.muted; },
    setMuted(v) { s.muted = Boolean(v); if (s.bed && s.ctx) s.bed.g.gain.setTargetAtTime(s.muted ? 0 : 0.035, s.ctx.currentTime, 0.08); },
    updateCrowdAmbience(exc, act) { updateCrowdAmbience(s, exc, act); },
    playKickSound(k, i) { playKickSound(s, k, i); }, playPostClang() { playPostClang(s); },
    playNetRipple() { playNetRipple(s); }, playCrowdGoalRoar(h) { playCrowdGoalRoar(s, h); },
    playRefereeWhistle(k) { playRefereeWhistle(s, k); },
  };
}

export function updateCrowdAmbience(s, exc, act) {
  if (!s.bed || !s.ctx) return; const t = s.ctx.currentTime;
  s.bed.g.gain.setTargetAtTime(s.muted || !act ? 0 : 0.025 + exc * 0.085, t, 0.14);
  s.bed.f.frequency.setTargetAtTime(320 + exc * 820, t, 0.14);
}

export function playKickSound(s, kind = 'pass', inten = 0.7) {
  const ac = ensure(s); if (!ac) return; const t = ac.currentTime;
  if (kind === 'slide') { playNoise(ac, s.buf, t, 1600, 420, 1.1, 0.2 * inten, 0.32); return; }
  const o = ac.createOscillator(); const g = ac.createGain();
  const bf = { shot: 148, cross: 168, through: 174, tackle: 116, touch: 215 }[kind] ?? 162;
  o.type = kind === 'shot' ? 'triangle' : 'sine'; o.frequency.setValueAtTime(bf * (0.9 + inten * 0.25), t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime((kind === 'touch' ? 0.07 : 0.22) * (0.65 + inten * 0.55), t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'shot' ? 0.17 : 0.11));
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.19);
  if (s.buf && kind !== 'touch') playNoise(ac, s.buf, t, kind === 'shot' ? 1300 : 950, 900, 1.6, 0.14 * inten, 0.08);
}

export function playPostClang(s) {
  const ac = ensure(s); if (!ac) return; const t = ac.currentTime;
  for (const f of [430, 685, 1140]) { const o = ac.createOscillator(); const g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.11, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.48); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.5); }
}

export function playNetRipple(s) { const ac = ensure(s); if (ac && s.buf) playNoise(ac, s.buf, ac.currentTime, 2200, 520, 1.3, 0.24, 0.34); }

export function playCrowdGoalRoar(s, home = true) {
  const ac = ensure(s); if (!ac || !s.buf) return; const t = ac.currentTime;
  const src = ac.createBufferSource(); src.buffer = s.buf; src.loop = true;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(home ? 1240 : 880, t + 0.42); f.frequency.exponentialRampToValueAtTime(480, t + 2.3); f.Q.value = 0.72;
  const g = ac.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(home ? 0.32 : 0.21, t + 0.16); g.gain.setValueAtTime(home ? 0.26 : 0.16, t + 1); g.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
  src.connect(f).connect(g).connect(ac.destination); src.start(t); src.stop(t + 2.55);
  if (home) for (const [fq, d] of [[293.66, 0.08], [369.99, 0.12], [440, 0.16]]) {
    const o = ac.createOscillator(); const og = ac.createGain(); const lp = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = fq; lp.type = 'lowpass'; lp.frequency.value = 1080;
    og.gain.setValueAtTime(0.001, t + d); og.gain.linearRampToValueAtTime(0.048, t + d + 0.1); og.gain.exponentialRampToValueAtTime(0.0008, t + d + 0.95);
    o.connect(lp).connect(og).connect(ac.destination); o.start(t + d); o.stop(t + d + 1);
  }
}

export function playRefereeWhistle(s, kind = 'kickoff') {
  const ac = ensure(s); if (!ac) return; const t0 = ac.currentTime;
  const pat = kind === 'fulltime' ? [[0, 0.22], [0.28, 0.22], [0.56, 0.56]] : kind === 'halftime' ? [[0, 0.22], [0.3, 0.36]] : [[0, 0.3]];
  for (const [off, dur] of pat) {
    const c = ac.createOscillator(); const lfo = ac.createOscillator(); const lg = ac.createGain(); const g = ac.createGain();
    c.frequency.value = 2860; lfo.frequency.value = 34; lg.gain.value = 95; lfo.connect(lg).connect(c.frequency);
    g.gain.setValueAtTime(0.001, t0 + off); g.gain.linearRampToValueAtTime(0.11, t0 + off + 0.02); g.gain.setValueAtTime(0.1, t0 + off + dur - 0.04); g.gain.exponentialRampToValueAtTime(0.001, t0 + off + dur);
    c.connect(g).connect(ac.destination); c.start(t0 + off); lfo.start(t0 + off); c.stop(t0 + off + dur + 0.02); lfo.stop(t0 + off + dur + 0.02);
  }
}

function ensure(s) {
  if (s.muted) return null;
  if (!s.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; s.ctx = new AC(); s.buf = buildNoise(s.ctx, 2.2); }
  if (s.ctx.state === 'suspended') s.ctx.resume().catch(() => {});
  if (!s.bed && s.ctx && s.buf) s.bed = startBed(s.ctx, s.buf);
  return s.ctx;
}

function buildNoise(ac, secs) { const b = ac.createBuffer(1, Math.floor(ac.sampleRate * secs), ac.sampleRate); const ch = b.getChannelData(0); let l = 0; for (let i = 0; i < ch.length; i++) { l = (l + (Math.random() * 2 - 1) * 0.24) * 0.94; ch[i] = l * 2.2; } return b; }
function startBed(ac, buf) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.65; const g = ac.createGain(); g.gain.value = 0.025; s.connect(f).connect(g).connect(ac.destination); s.start(); return { s, f, g }; }
function playNoise(ac, buf, t, f0, f1, q, amp, dur) { const s = ac.createBufferSource(); s.buffer = buf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9); f.Q.value = q; const g = ac.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(amp, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + dur + 0.02); }

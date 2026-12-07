// Offline procedural Web Audio synthesizer: leather kicks, referee pea-whistle, crowd goal roar,
// net ripple, woodwork clang, and near-miss gasp. Zero external URLs; headless-safe no-op.
import { clamp } from './config.js';

export function createMatchAudio() {
  const a = {
    _ctx: null, _master: null, _noiseBuffer: null, _muted: false,
    unlock() {
      try {
        const ctx = ensureAudioGraph(a);
        if (!ctx) return false;
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
        return true;
      } catch { return false; }
    },
    setMuted(m) {
      a._muted = Boolean(m);
      try { if (a._ctx && a._master) a._master.gain.setTargetAtTime(a._muted ? 1e-4 : 0.82, a._ctx.currentTime, 0.015); } catch {}
    },
    isMuted: () => a._muted,
    playKickSound: (k, p) => playKickSound(a, k, p),
    playRefereeWhistle: (pat) => playRefereeWhistle(a, pat),
    playCrowdGoalRoar: (home) => playCrowdGoalRoar(a, home),
    playNetRipple: () => playNetRipple(a),
    playPostClang: () => playPostClang(a),
    playCrowdGasp: () => playCrowdGasp(a),
  };
  return a;
}

export function playKickSound(audio, kind = 'pass', power = 0.6) {
  const r = getReady(audio); if (!r) return;
  try {
    const now = r.ctx.currentTime; const p = clamp(Number.isFinite(power) ? power : 0.6, 0, 1);
    const pr = KICK_PROFILES[kind] || KICK_PROFILES.pass;
    const pk = pr.bg + pr.pg * p;
    sweepTone(r.ctx, r.master, 'sine', pr.sHz + pr.pHz * p, pr.eHz, now, pr.tDur, pk);
    if (pr.bHz > 0) sweepTone(r.ctx, r.master, 'triangle', pr.bHz + p * 45, 68, now, 0.075, pk * 0.42);
    bandNoise(r.ctx, r.master, r.buf, now, pr.nDur, pr.nHz + p * 460, kind === 'tackle' ? 320 : pr.nHz + p * 460, pr.nQ, pk * 0.56, 0.17);
  } catch {}
}

export function playRefereeWhistle(audio, pattern = 'kickoff') {
  const r = getReady(audio); if (!r) return;
  try {
    const now = r.ctx.currentTime;
    for (const [off, dur, amp] of (WHISTLE_PATTERNS[pattern] || WHISTLE_PATTERNS.kickoff)) whistleBlast(r.ctx, r.master, r.buf, now + off, dur, amp);
  } catch {}
}

export function playCrowdGoalRoar(audio, isHomeGoal = true) {
  const r = getReady(audio); if (!r) return;
  try {
    const now = r.ctx.currentTime; const dur = isHomeGoal ? 3.2 : 2.35; const pk = isHomeGoal ? 0.52 : 0.34;
    bandNoise(r.ctx, r.master, r.buf, now, dur, 340, isHomeGoal ? 680 : 560, 0.85, pk, 0, 0.24);
    bandNoise(r.ctx, r.master, r.buf, now, dur * 0.95, 1120, isHomeGoal ? 1880 : 1520, 1.35, pk * 0.62, 1.13, 0.2);
    const lp = r.ctx.createBiquadFilter(); const g = r.ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(isHomeGoal ? 880 : 720, now);
    g.gain.setValueAtTime(1e-4, now); g.gain.linearRampToValueAtTime(isHomeGoal ? 0.048 : 0.028, now + 0.34);
    g.gain.exponentialRampToValueAtTime(1e-4, now + dur * 0.88);
    lp.connect(g); g.connect(r.master);
    (isHomeGoal ? [220, 277.18, 329.63] : [196, 293.66]).forEach((hz, i) => {
      const o = r.ctx.createOscillator(); o.type = i === 0 ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(hz, now); o.detune.setValueAtTime((i - 1) * 9, now);
      o.connect(lp); o.start(now); o.stop(now + dur * 0.92);
    });
  } catch {}
}

export function playNetRipple(audio) {
  const r = getReady(audio); if (!r) return;
  try {
    const now = r.ctx.currentTime;
    for (const [o, s, e, d, g, bo] of [[0, 2550, 1120, 0.11, 0.26, 0.25], [0.05, 2100, 920, 0.12, 0.2, 0.89], [0.105, 1680, 780, 0.13, 0.13, 1.62]]) {
      bandNoise(r.ctx, r.master, r.buf, now + o, d, s, e, 2.2, g, bo, 0.009);
    }
    sweepTone(r.ctx, r.master, 'triangle', 255, 132, now, 0.075, 0.095);
  } catch {}
}

export function playPostClang(audio) {
  const r = getReady(audio); if (!r) return;
  try {
    const now = r.ctx.currentTime;
    for (const [f, d, g, t] of POST_PARTIALS) sweepTone(r.ctx, r.master, t, f * 1.015, f, now, d, g);
    sweepTone(r.ctx, r.master, 'sine', 188, 106, now, 0.09, 0.24);
    bandNoise(r.ctx, r.master, r.buf, now, 0.032, 2850, 2850, 1.6, 0.32, 0.51, 0.002);
  } catch {}
}

export function playCrowdGasp(audio) {
  const r = getReady(audio); if (!r) return;
  try {
    const now = r.ctx.currentTime;
    bandNoise(r.ctx, r.master, r.buf, now, 0.82, 520, 880, 2.5, 0.34, 0.42, 0.075);
    bandNoise(r.ctx, r.master, r.buf, now, 0.74, 1120, 1680, 3.1, 0.22, 1.78, 0.075);
  } catch {}
}

const KICK_PROFILES = {
  pass: { sHz: 132, pHz: 28, eHz: 52, tDur: 0.085, nHz: 1450, nQ: 1.6, nDur: 0.04, bg: 0.28, pg: 0.22, bHz: 0 },
  through: { sHz: 142, pHz: 36, eHz: 48, tDur: 0.11, nHz: 1820, nQ: 1.85, nDur: 0.055, bg: 0.36, pg: 0.25, bHz: 195 },
  shot: { sHz: 158, pHz: 46, eHz: 40, tDur: 0.135, nHz: 1380, nQ: 1.35, nDur: 0.068, bg: 0.52, pg: 0.34, bHz: 228 },
  tackle: { sHz: 108, pHz: 22, eHz: 36, tDur: 0.12, nHz: 860, nQ: 0.9, nDur: 0.135, bg: 0.36, pg: 0.24, bHz: 0 },
};
const WHISTLE_PATTERNS = { kickoff: [[0, 0.42, 0.92]], restart: [[0, 0.22, 0.78]], halftime: [[0, 0.24, 0.86], [0.34, 0.56, 0.96]], fulltime: [[0, 0.22, 0.86], [0.32, 0.22, 0.9], [0.64, 0.78, 1]] };
const POST_PARTIALS = [[312, 0.62, 0.32, 'sine'], [858, 0.42, 0.22, 'triangle'], [1682, 0.24, 0.14, 'sine'], [2784, 0.12, 0.075, 'sine']];

function ensureAudioGraph(a) {
  if (!a) return null; if (a._ctx) return a._ctx;
  const Ctor = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  if (!Ctor) return null;
  const ctx = new Ctor(); const master = ctx.createGain();
  master.gain.setValueAtTime(a._muted ? 1e-4 : 0.82, ctx.currentTime); master.connect(ctx.destination);
  const len = Math.max(1, Math.floor((ctx.sampleRate || 44100) * 3.5));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate || 44100);
  const ch = buf.getChannelData(0); let s = 0x51a7f3c9;
  for (let i = 0; i < len; i += 1) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; ch[i] = (s / 0xffffffff) * 2 - 1; }
  a._ctx = ctx; a._master = master; a._noiseBuffer = buf; return ctx;
}

const getReady = (a) => (!a || a._muted || !a._ctx || a._ctx.state !== 'running' || !a._master || !a._noiseBuffer) ? null : { ctx: a._ctx, master: a._master, buf: a._noiseBuffer };

function sweepTone(ctx, master, type, sHz, eHz, now, dur, pk) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(sHz, now); o.frequency.exponentialRampToValueAtTime(Math.max(20, eHz), now + dur);
  g.gain.setValueAtTime(1e-4, now); g.gain.linearRampToValueAtTime(pk, now + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, now + dur + 0.02);
  o.connect(g); g.connect(master); o.start(now); o.stop(now + dur + 0.03);
}

function bandNoise(ctx, master, buf, now, dur, sHz, eHz, q, pk, off, atk = 0.004) {
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter(); const g = ctx.createGain();
  bp.type = 'bandpass'; bp.frequency.setValueAtTime(sHz, now);
  if (eHz !== sHz) bp.frequency.exponentialRampToValueAtTime(Math.max(80, eHz), now + dur);
  bp.Q.setValueAtTime(q, now);
  g.gain.setValueAtTime(1e-4, now); g.gain.linearRampToValueAtTime(pk, now + atk); g.gain.exponentialRampToValueAtTime(1e-4, now + dur);
  src.connect(bp); bp.connect(g); g.connect(master);
  src.start(now, buf.duration > 0 ? off % buf.duration : 0); src.stop(now + dur + 0.03);
}

function whistleBlast(ctx, master, buf, t0, dur, amp) {
  const stop = t0 + dur + 0.05;
  const o1 = ctx.createOscillator(); const o2 = ctx.createOscillator(); const lfo = ctx.createOscillator();
  const lA = ctx.createGain(); const lP = ctx.createGain(); const tr = ctx.createGain(); const env = ctx.createGain();
  o1.frequency.setValueAtTime(2835, t0); o1.frequency.linearRampToValueAtTime(2790, t0 + dur);
  o2.frequency.setValueAtTime(2992, t0); o2.frequency.linearRampToValueAtTime(2945, t0 + dur);
  lfo.frequency.setValueAtTime(34, t0); lA.gain.setValueAtTime(0.18, t0); lP.gain.setValueAtTime(44, t0); tr.gain.setValueAtTime(0.82, t0);
  const pk = 0.24 * clamp(amp, 0.2, 1);
  env.gain.setValueAtTime(1e-4, t0); env.gain.linearRampToValueAtTime(pk, t0 + 0.014);
  env.gain.setValueAtTime(pk * 0.94, t0 + Math.max(0.02, dur - 0.032)); env.gain.exponentialRampToValueAtTime(1e-4, t0 + dur + 0.025);
  lfo.connect(lA); lA.connect(tr.gain); lfo.connect(lP); lP.connect(o1.frequency); lP.connect(o2.frequency);
  o1.connect(tr); o2.connect(tr); tr.connect(env); env.connect(master);
  o1.start(t0); o2.start(t0); lfo.start(t0); o1.stop(stop); o2.stop(stop); lfo.stop(stop);
  bandNoise(ctx, master, buf, t0, dur + 0.02, 3450, 3450, 3.2, 0.055 * amp, 0.31, 0.015);
}

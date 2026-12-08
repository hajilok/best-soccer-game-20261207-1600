// Stadium crowd simulation, 3D confetti & camera flashes, turf-spray particles, and 11x7 spring goal nets.
import { PITCH_DIMENSIONS as P, getClubSpec, clamp } from './config.js';

export function createStadiumCrowd(rng) {
  return { excitement: 0.26, goalSurge: 0, scoringTeam: null, wavePhase: 0, ledScroll: 0, nets: { west: mkNet(), east: mkNet() }, confetti: [], flashes: [], turfParticles: [], ambientSeed: rng ? rng.next() : 0.42 };
}

export function impulseGoalNet(net, iy, iz, spd) {
  const cx = clamp((iy + P.goalHalfWidth) / (P.goalHalfWidth * 2), 0, 1) * (net.cols - 1);
  const cy = clamp(iz / P.goalHeight, 0, 1) * (net.rows - 1);
  const imp = clamp(spd * 0.16, 2.2, 7.2);
  for (let r = 0; r < net.rows; r++) for (let c = 0; c < net.cols; c++) {
    const d = Math.hypot((c - cx) / 2.2, (r - cy) / 1.8);
    if (d < 2.6) { const w = Math.exp(-d * d * 0.72); const i = r * net.cols + c; net.velocities[i] += imp * w * 2.5; net.displacements[i] = clamp(net.displacements[i] + imp * w * 0.22, 0, 1.9); }
  }
  net.impactTimer = 1.65;
}

export function triggerGoalLineEruption(cr, sTeam, side, iy, iz, rng, match = null) {
  cr.excitement = cr.goalSurge = 1; cr.scoringTeam = sTeam;
  if (cr.nets[side]) impulseGoalNet(cr.nets[side], iy, iz, 38);
  const pal = [...getClubSpec(sTeam === 'home' ? (match?.homeClub ?? 'solaris') : (match?.awayClub ?? 'borealis')).crowdBias, '#FFFFFF'];
  const gx = side === 'east' ? P.halfLength + 1.5 : -P.halfLength - 1.5;
  const R = (a, b) => (rng ? rng.range(a, b) : (a + b) * 0.5);
  for (let i = 0; i < 160; i++) {
    const eb = i < 95;
    cr.confetti.push({ x: eb ? gx + R(-10, 10) : R(-48, 48), y: eb ? R(-26, 26) : R(-44, -34), z: eb ? R(4, 15) : R(8, 22), vx: (side === 'east' ? -1 : 1) * R(0.5, 5.5) + R(-3, 3), vy: R(-3.2, 3.2), vz: R(1.2, 6.2), rot: R(0, 6.28), spin: R(-7, 7), scale: R(0.55, 1.05), color: pal[i % pal.length], life: R(2.2, 3.8) });
  }
  if (cr.confetti.length > 300) cr.confetti.splice(0, cr.confetti.length - 300);
  for (let i = 0; i < 42; i++) cr.flashes.push({ x: i % 3 ? R(-54, 54) : (side === 'east' ? 64 : -64) + R(-4, 6), y: i % 3 ? R(-56, -42) : R(-28, 28), z: R(4.5, 17.5), life: R(0.28, 0.78), maxLife: 0.78 });
}

export function triggerNearMissReaction(cr, attTeam, inten = 0.72, rng = null) {
  cr.excitement = Math.max(cr.excitement, inten); cr.scoringTeam = attTeam;
  for (let i = 0; i < 12; i++) cr.flashes.push({ x: rng ? rng.range(-52, 52) : (i - 6) * 8, y: rng ? rng.range(-54, -43) : -47, z: rng ? rng.range(5, 16) : 9, life: 0.35, maxLife: 0.35 });
}

export function spawnTurfBurst(cr, wx, wy, dvx, dvy, count = 12, rng = null) {
  const cols = ['#22C55E', '#15803D', '#4ADE80', '#713F12', '#A3E635']; const R = (a, b) => (rng ? rng.range(a, b) : (a + b) * 0.5);
  for (let i = 0; i < count; i++) cr.turfParticles.push({ x: wx + R(-0.35, 0.35), y: wy + R(-0.35, 0.35), z: 0.14, vx: dvx + R(-3.6, 3.6), vy: dvy + R(-3.6, 3.6), vz: R(2.6, 6.4), rot: R(0, 6.28), scale: R(0.14, 0.28), color: cols[i % 5], life: R(0.35, 0.75), maxLife: 0.75 });
  if (cr.turfParticles.length > 150) cr.turfParticles.splice(0, cr.turfParticles.length - 150);
}

export function stepCrowdAtmosphere(cr, match, dt, rng) {
  cr.wavePhase += dt * (1.75 + cr.excitement * 4.4); cr.ledScroll = (cr.ledScroll + dt * (cr.goalSurge > 0.1 ? 0.55 : 0.14)) % 1;
  const tgt = clamp(0.24 + clamp((Math.abs(match.ball.x) - 24) / 28, 0, 1) * 0.42 + (match.ball.kind === 'shot' ? 0.3 : 0) + (match.phase === 'goal_celebration' ? 0.78 : 0), 0.2, 1);
  cr.excitement += (tgt - cr.excitement) * Math.min(1, dt * 3); cr.goalSurge = Math.max(0, cr.goalSurge - dt * 0.28);
  stepNet(cr.nets.west, dt); stepNet(cr.nets.east, dt);
  const stepP = (arr, g, dg, fl, rk) => {
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= g * dt; p.vx *= dg; p.vy *= dg; p.rot += (p.spin ?? rk) * dt;
      if (p.z < fl) { p.z = fl; p.vx *= 0.55; p.vy *= 0.55; p.vz = 0; } if ((p.life -= dt) <= 0) arr.splice(i, 1);
    }
  };
  stepP(cr.confetti, 4.2, Math.exp(-0.9 * dt), 0.08, 0); stepP(cr.turfParticles, 16.5, 1, 0.05, 9);
  for (let i = cr.flashes.length - 1; i >= 0; i--) if ((cr.flashes[i].life -= dt) <= 0) cr.flashes.splice(i, 1);
  if (rng && cr.excitement > 0.52 && cr.flashes.length < 18 && rng.next() < dt * 7) cr.flashes.push({ x: rng.range(-52, 52), y: rng.range(-54, -42), z: rng.range(5, 16), life: 0.28, maxLife: 0.28 });
}

const mkNet = () => ({ cols: 11, rows: 7, displacements: new Float32Array(77), velocities: new Float32Array(77), impactTimer: 0 });
function stepNet(net, dt) {
  if (net.impactTimer > 0) net.impactTimer = Math.max(0, net.impactTimer - dt);
  const { cols: C, rows: R, displacements: d, velocities: v } = net;
  for (let r = 1; r < R - 1; r++) for (let c = 1; c < C - 1; c++) { const i = r * C + c; v[i] = (v[i] + (((d[i - 1] + d[i + 1] + d[i - C] + d[i + C]) * 0.25 - d[i]) * 94 - d[i] * 34) * dt) * Math.exp(-4.4 * dt); }
  for (let i = 0; i < d.length; i++) d[i] = clamp(d[i] + v[i] * dt, -0.32, 1.95);
}

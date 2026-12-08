// Stadium crowd simulation, 3D foil confetti, endline pyro spark fountains, bokeh flashes, turf spray, and 11x7 spring goal nets.
import { PITCH_DIMENSIONS as P, getClubSpec, clamp } from './match-rules.js';

export function createStadiumCrowd(rng) {
  return { excitement: 0.28, goalSurge: 0, scoringTeam: null, wavePhase: 0, ledScroll: 0, nets: { west: createGoalNetState(), east: createGoalNetState() }, confetti: [], flashes: [], pyro: [], turfParticles: [], ambientSeed: rng ? rng.next() : 0.42 };
}

export function impulseGoalNet(net, iy, iz, spd) {
  const cx = clamp((iy + P.goalHalfWidth) / (P.goalHalfWidth * 2), 0, 1) * (net.cols - 1);
  const cy = clamp(iz / P.goalHeight, 0, 1) * (net.rows - 1);
  const imp = clamp(spd * 0.2, 2.8, 8.6);
  for (let r = 0; r < net.rows; r++) for (let c = 0; c < net.cols; c++) {
    const d = Math.hypot((c - cx) / 2.3, (r - cy) / 1.9);
    if (d < 2.8) { const w = Math.exp(-d * d * 0.68); const i = r * net.cols + c; net.velocities[i] += imp * w * 2.8; net.displacements[i] = clamp(net.displacements[i] + imp * w * 0.28, 0, 2.25); }
  }
  net.impactTimer = 1.85;
}

export function triggerGoalLineEruption(cr, sTeam, side, iy, iz, rng, match = null) {
  cr.excitement = cr.goalSurge = 1; cr.scoringTeam = sTeam; if (cr.nets[side]) impulseGoalNet(cr.nets[side], iy, iz, 42);
  const pal = [...getClubSpec(sTeam === 'home' ? (match?.homeClub ?? 'solaris') : (match?.awayClub ?? 'borealis')).crowdBias, '#FFFFFF'], gx = side === 'east' ? P.halfLength + 1.8 : -P.halfLength - 1.8, R = (a, b) => (rng ? rng.range(a, b) : (a + b) / 2);
  for (let i = 0; i < 180; i++) { const eb = i < 110; cr.confetti.push({ x: eb ? gx + R(-11, 10) : R(-48, 48), y: eb ? R(-26, 26) : R(-42, -30), z: eb ? R(4.5, 16) : R(8, 22), vx: (side === 'east' ? -1 : 1) * R(0.6, 5.8) + R(-3, 3), vy: R(-3.2, 3.2), vz: R(1.4, 6.4), rot: R(0, 6.28), spin: R(-7, 7), scale: R(0.65, 1.15), color: pal[i % pal.length], life: R(2.4, 4) }); }
  if (cr.confetti.length > 320) cr.confetti.splice(0, cr.confetti.length - 320);
  const px = side === 'east' ? 58.6 : -58.6, pc = ['#FFF7D6', '#FDE047', '#FB923C', '#F97316', '#EF4444'];
  for (const py of [-14.5, -7.8, 7.8, 14.5]) for (let k = 0; k < 24; k++) cr.pyro.push({ x: px + R(-0.5, 0.5), y: py + R(-0.5, 0.5), z: 1.3 + R(0, 0.6), vx: (side === 'east' ? -1 : 1) * R(0.4, 3.4) + R(-1.2, 1.2), vy: R(-2.2, 2.2), vz: R(6.5, 16.5), scale: R(0.42, 0.95), color: pc[k % 5], life: R(0.45, 1.25), maxLife: 1.25 });
  if (cr.pyro.length > 160) cr.pyro.splice(0, cr.pyro.length - 160);
  for (let i = 0; i < 36; i++) cr.flashes.push({ x: i % 3 ? R(-54, 54) : (side === 'east' ? 64 : -64) + R(-4, 6), y: i % 3 ? R(-56, -42) : R(-28, 28), z: R(4.5, 17.5), life: R(0.28, 0.78), maxLife: 0.78 });
}

export function triggerNearMissReaction(cr, attTeam, inten = 0.72, rng = null) {
  cr.excitement = Math.max(cr.excitement, inten); cr.scoringTeam = attTeam;
  for (let i = 0; i < 12; i++) cr.flashes.push({ x: rng ? rng.range(-52, 52) : (i - 6) * 8, y: rng ? rng.range(-54, -43) : -47, z: rng ? rng.range(5, 16) : 9, life: 0.35, maxLife: 0.35 });
}

export function spawnTurfBurst(cr, wx, wy, dvx, dvy, count = 14, rng = null) {
  const cols = ['#22C55E', '#15803D', '#4ADE80', '#5C4024', '#86EFAC']; const R = (a, b) => (rng ? rng.range(a, b) : (a + b) * 0.5);
  for (let i = 0; i < count; i++) cr.turfParticles.push({ x: wx + R(-0.32, 0.32), y: wy + R(-0.32, 0.32), z: 0.1, vx: dvx + R(-3.2, 3.2), vy: dvy + R(-3.2, 3.2), vz: R(2.2, 5.4), rot: R(0, 6.28), scale: R(0.28, 0.62), color: cols[i % 5], life: R(0.32, 0.68), maxLife: 0.68 });
  if (cr.turfParticles.length > 150) cr.turfParticles.splice(0, cr.turfParticles.length - 150);
}

export function stepCrowdAtmosphere(cr, match, dt, rng) {
  cr.wavePhase += dt * (1.75 + cr.excitement * 4.4); cr.ledScroll = (cr.ledScroll + dt * (cr.goalSurge > 0.1 ? 0.55 : 0.14)) % 1;
  const tgt = clamp(0.26 + clamp((Math.abs(match.ball.x) - 24) / 28, 0, 1) * 0.42 + (match.ball.kind === 'shot' ? 0.3 : 0) + (match.phase === 'goal_celebration' ? 0.78 : 0), 0.22, 1);
  cr.excitement += (tgt - cr.excitement) * Math.min(1, dt * 3); cr.goalSurge = Math.max(0, cr.goalSurge - dt * 0.28);
  stepNet(cr.nets.west, dt); stepNet(cr.nets.east, dt);
  stepParticles(cr.confetti, 4.2, Math.exp(-0.9 * dt), 0.08, 0, dt);
  stepParticles(cr.pyro, 9.5, Math.exp(-0.55 * dt), 0.2, 4, dt);
  stepParticles(cr.turfParticles, 16.5, 1, 0.04, 9, dt);
  for (let i = cr.flashes.length - 1; i >= 0; i--) if ((cr.flashes[i].life -= dt) <= 0) cr.flashes.splice(i, 1);
  if (rng && cr.excitement > 0.52 && cr.flashes.length < 16 && rng.next() < dt * 6) cr.flashes.push({ x: rng.range(-52, 52), y: rng.range(-54, -42), z: rng.range(5, 16), life: 0.28, maxLife: 0.28 });
}

function createGoalNetState() { return { cols: 11, rows: 7, displacements: new Float32Array(77), velocities: new Float32Array(77), impactTimer: 0 }; }
function stepParticles(arr, g, dg, fl, rk, dt) {
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= g * dt; p.vx *= dg; p.vy *= dg; p.rot = (p.rot ?? 0) + (p.spin ?? rk) * dt;
    if (p.z < fl) { p.z = fl; p.vx *= 0.55; p.vy *= 0.55; p.vz = 0; } if ((p.life -= dt) <= 0) arr.splice(i, 1);
  }
}
function stepNet(net, dt) {
  if (net.impactTimer > 0) net.impactTimer = Math.max(0, net.impactTimer - dt);
  const { cols: C, rows: R, displacements: d, velocities: v } = net;
  for (let r = 1; r < R - 1; r++) for (let c = 1; c < C - 1; c++) { const i = r * C + c; v[i] = (v[i] + (((d[i - 1] + d[i + 1] + d[i - C] + d[i + C]) * 0.25 - d[i]) * 94 - d[i] * 34) * dt) * Math.exp(-4.2 * dt); }
  for (let i = 0; i < d.length; i++) d[i] = clamp(d[i] + v[i] * dt, -0.35, 2.25);
}

// Stadium crowd atmosphere, damped spring-mass goal nets, camera flashes, and goal-line confetti.
import { PITCH_DIMENSIONS, clamp } from './config.js';

export function createStadiumCrowd(rng) {
  const crowd = {
    spectators: [], nets: { west: createGoalNetGrid('west'), east: createGoalNetGrid('east') },
    flashes: [], confetti: [], excitement: 0.18, eruptionTimer: 0, eruptionSide: null, wavePhase: 0,
    _flashAcc: 0, _surgeTimer: 0, _surgeTeam: null, _fxSeed: (rng?.int ? rng.int(1, 0x7fffffff) : 0x243f6a88) >>> 0,
  };
  populateStandSpectators(crowd.spectators, resolveRng(rng, crowd));
  return crowd;
}

export function stepCrowdAtmosphere(crowd, match, dt, rng) {
  if (!crowd) return;
  const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
  if (safeDt <= 0) return;
  const rand = resolveRng(rng, crowd);

  crowd.wavePhase = (crowd.wavePhase + safeDt * (1.85 + crowd.excitement * 2.95)) % (Math.PI * 2000);
  if (crowd.eruptionTimer > 0 && (crowd.eruptionTimer = Math.max(0, crowd.eruptionTimer - safeDt)) === 0) crowd.eruptionSide = null;
  if (crowd._surgeTimer > 0 && (crowd._surgeTimer = Math.max(0, crowd._surgeTimer - safeDt)) === 0) crowd._surgeTeam = null;

  const ball = match?.ball;
  const absX = ball ? Math.abs(ball.x) : 0;
  let target = 0.18 + 0.08 * clamp(absX / 30, 0, 1);
  if (absX > 30) target += clamp((absX - 30) / 22.5, 0, 1) * 0.56 + clamp((Math.hypot(ball.vx, ball.vy) - 18) / 18, 0, 1) * 0.16;
  if (crowd._surgeTimer > 0) target = Math.max(target, 0.78);
  if (crowd.eruptionTimer > 0 || match?.phase === 'goal_celebration') target = 1.0;
  crowd.excitement += (clamp(target, 0, 1) - crowd.excitement) * Math.min(1, safeDt * (target > crowd.excitement ? 4.4 : 1.15));

  const erupting = crowd.eruptionTimer > 0; const surging = crowd._surgeTimer > 0;
  for (const s of crowd.spectators) {
    const aff = crowd.eruptionSide === 'away' ? 1 - s.homeBias : s.homeBias;
    let pt = crowd.excitement * (0.78 + 0.22 * Math.sin(s.phase));
    if (erupting) pt = aff > 0.5 ? 0.92 + 0.08 * aff : 0.24;
    else if (surging) pt = Math.max(pt, 0.52 + 0.44 * (crowd._surgeTeam === 'away' ? 1 - s.homeBias : s.homeBias));
    s.excitement += (clamp(pt, 0.08, 1) - s.excitement) * Math.min(1, safeDt * 5.2);
    const wave = Math.sin(crowd.wavePhase - s.x * 0.082 + s.y * 0.025 + s.phase * 0.45);
    const bounce = Math.sin(crowd.wavePhase * (1.65 + s.excitement * 2.1) + s.phase);
    s.jumpOffset = Math.max(0, bounce) * (erupting && aff > 0.5 ? 0.48 + 0.42 * s.excitement : 0.04 + 0.34 * s.excitement * s.excitement);
    s.armRaise += (clamp(s.excitement * 0.85 + Math.max(0, wave) * (0.15 + s.excitement * 0.3), 0, 1) - s.armRaise) * Math.min(1, safeDt * 6.5);
    s.scarfAngle = Math.sin(crowd.wavePhase * (1.2 + s.excitement * 2.5) + s.phase * 1.7) * (0.28 + s.excitement * 1.02);
  }

  crowd._flashAcc += safeDt * (1.35 + crowd.excitement * 5.2 + (crowd.eruptionTimer > 0.5 ? 12.5 : 0));
  while (crowd._flashAcc >= 1) {
    crowd._flashAcc -= 1;
    spawnStandFlash(crowd, rand, erupting && crowd.eruptionSide ? (crowd.eruptionSide === 'home' ? 'east' : 'west') : null);
  }
  crowd.flashes = crowd.flashes.filter((f) => (f.life -= safeDt) > 0);

  const hDrag = Math.exp(-1.35 * safeDt); const vBlend = Math.min(1, 3.6 * safeDt);
  let cw = 0;
  for (const p of crowd.confetti) {
    if ((p.life -= safeDt) <= 0) continue;
    p.vz -= 5.4 * safeDt; if (p.vz < -2.35) p.vz += (-2.35 - p.vz) * vBlend;
    p.vx = (p.vx + Math.sin(crowd.wavePhase * 2.5 + p.angle * 1.25) * 1.85 * safeDt) * hDrag;
    p.vy = (p.vy + Math.cos(crowd.wavePhase * 2.0 + p.angle * 0.9) * 1.45 * safeDt) * hDrag;
    p.x += p.vx * safeDt; p.y += p.vy * safeDt; p.z = Math.max(0.05, p.z + p.vz * safeDt);
    if (p.z <= 0.05) { p.vz = 0; p.vx *= 0.84; p.vy *= 0.84; p.spin *= 0.8; }
    p.angle += p.spin * safeDt;
    crowd.confetti[cw++] = p;
  }
  crowd.confetti.length = cw;
  stepGoalNet(crowd.nets.west, safeDt); stepGoalNet(crowd.nets.east, safeDt);
}

export function triggerGoalLineEruption(crowd, scoringTeam, goalSide, impactY, impactZ, rng) {
  if (!crowd) return;
  const rand = resolveRng(rng, crowd);
  const team = scoringTeam === 'away' ? 'away' : 'home';
  const side = goalSide === 'west' ? 'west' : 'east';
  crowd.eruptionTimer = 3.6; crowd.eruptionSide = team; crowd.excitement = 1.0;
  if (crowd.nets?.[side]) injectNetImpulse(crowd.nets[side], impactY, impactZ, 1.65);
  for (let i = 0; i < 44; i += 1) spawnStandFlash(crowd, rand, i < 28 ? side : null, true);
  spawnStandConfetti(crowd, team, side, rand, 105);
}

export function triggerNearMissReaction(crowd, attackingTeam, intensity = 0.75) {
  if (!crowd) return;
  const amp = clamp(intensity, 0.2, 1.0); const team = attackingTeam === 'away' ? 'away' : 'home';
  const rand = resolveRng(null, crowd);
  crowd.excitement = clamp(Math.max(crowd.excitement + 0.34 * amp, 0.62 + 0.3 * amp), 0, 1);
  crowd._surgeTimer = Math.max(crowd._surgeTimer || 0, 1.15 + 0.55 * amp); crowd._surgeTeam = team;
  for (const s of crowd.spectators) {
    s.excitement = Math.max(s.excitement, clamp(0.48 + 0.45 * amp * (team === 'away' ? 1 - s.homeBias : s.homeBias), 0, 1));
    s.armRaise = Math.max(s.armRaise, clamp(0.42 + 0.42 * amp, 0, 1));
  }
  for (let i = 0; i < 8; i += 1) spawnStandFlash(crowd, rand, i < 5 ? (team === 'home' ? 'east' : 'west') : null, false);
}

export function injectNetImpulse(net, impactY, impactZ, strength = 1.0) {
  if (!net?.displacements) return;
  const { cols, rows } = net;
  const cy = clamp(impactY ?? 0, -PITCH_DIMENSIONS.goalHalfWidth, PITCH_DIMENSIONS.goalHalfWidth);
  const cz = clamp(impactZ ?? 1.5, 0, PITCH_DIMENSIONS.goalHeight);
  const amp = clamp(strength, 0.15, 2.5);
  const u = ((cy + PITCH_DIMENSIONS.goalHalfWidth) / (2 * PITCH_DIMENSIONS.goalHalfWidth)) * (cols - 1);
  const v = (cz / PITCH_DIMENSIONS.goalHeight) * (rows - 1);
  net.impactY = cy; net.impactZ = cz; net.impactTimer = Math.max(net.impactTimer || 0, 1.4);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const w = Math.exp(-((c - u) ** 2 + (r - v) ** 2) / 2.25) * (c === 0 || c === cols - 1 ? 0.22 : 1) * (r === 0 || r === rows - 1 ? 0.28 : 1);
      if (w > 0.008) {
        const i = r * cols + c;
        net.displacements[i] = clamp(net.displacements[i] + amp * 0.52 * w, -1.6, 2.4);
        net.velocities[i] = clamp(net.velocities[i] + amp * 8.6 * w, -16, 22);
      }
    }
  }
}

const HOME_SHIRTS = ['#F6B71D', '#F6B71D', '#C81D25', '#C81D25', '#FB8500', '#FFF3D1', '#1F2937'];
const HOME_SCARVES = ['#F6B71D', '#C81D25', '#FFD166', '#B91C1C'];
const AWAY_SHIRTS = ['#F4F7FA', '#F4F7FA', '#1D4ED8', '#1D4ED8', '#38BDF8', '#334155'];
const AWAY_SCARVES = ['#F4F7FA', '#1D4ED8', '#60A5FA', '#E2E8F0'];
const SKIN_TONES = ['#F4CEB2', '#ECC09B', '#DFAA84', '#C98A5B', '#A86E48', '#8D5838'];
const HOME_CONFETTI = ['#F6B71D', '#FFD166', '#C81D25', '#FB8500', '#FFF3D1'];
const AWAY_CONFETTI = ['#F4F7FA', '#1D4ED8', '#38BDF8', '#60A5FA', '#93C5FD'];

function createGoalNetGrid(side) {
  return { side, cols: 9, rows: 5, displacements: new Float32Array(45), velocities: new Float32Array(45), _accel: new Float32Array(45), impactTimer: 0, impactY: 0, impactZ: 1.5 };
}

function populateStandSpectators(list, rand) {
  const pushFan = (x, y, z, stand, homeBias, isHome) => list.push({
    x, y, z, stand, homeBias, shirtColor: rand.pick(isHome ? HOME_SHIRTS : AWAY_SHIRTS),
    scarfColor: rand.pick(isHome ? HOME_SCARVES : AWAY_SCARVES), skinTone: rand.pick(SKIN_TONES),
    phase: rand.range(0, Math.PI * 2), jumpOffset: 0, scarfAngle: 0, armRaise: 0, excitement: 0.15,
  });
  for (let r = 0; r < 5; r += 1) for (let c = 0; c < 94; c += 1) {
    const x = clamp(-63 + (c / 93) * 126 + rand.range(-0.28, 0.28), -64, 64);
    const home = x < 0 ? rand.next() < 0.96 : x <= 20 ? rand.next() < 0.78 : rand.next() < 0.1;
    pushFan(x, clamp(-37.2 - r * 2.5 + rand.range(-0.3, 0.3), -48.5, -36.6), 1.05 + (r / 4) * 6.5, 'north', home ? rand.range(0.68, 1) : rand.range(0, 0.32), home);
  }
  for (let r = 0; r < 2; r += 1) for (let c = 0; c < 70; c += 1) {
    const x = clamp(-55 + (c / 69) * 110 + rand.range(-0.32, 0.32), -56, 56);
    const home = x < 0 ? rand.next() < 0.96 : x <= 20 ? rand.next() < 0.78 : rand.next() < 0.1;
    pushFan(x, clamp(37.9 + r * 2.4 + rand.range(-0.28, 0.28), 37.2, 41.2), 0.85 + r * 1.15, 'south', home ? rand.range(0.68, 1) : rand.range(0, 0.32), home);
  }
  for (const side of ['west', 'east']) {
    const s = side === 'east' ? 1 : -1; const isH = side === 'west';
    for (let r = 0; r < 3; r += 1) for (let c = 0; c < 40; c += 1) {
      pushFan(clamp(s * (58 + r * 3.8) + rand.range(-0.35, 0.35), -68, 68), clamp(-28 + (c / 39) * 56 + rand.range(-0.32, 0.32), -29, 29), 1.2 + r * 2.1, side, isH ? rand.range(0.84, 1) : rand.range(0, 0.16), isH);
    }
  }
}

function stepGoalNet(net, dt) {
  if (!net?.displacements) return;
  const { cols, rows, displacements: d, velocities: v, _accel: a } = net;
  if (net.impactTimer > 0) net.impactTimer = Math.max(0, net.impactTimer - dt);
  const sdt = dt * 0.5;
  for (let s = 0; s < 2; s += 1) {
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
      const i = r * cols + c; const edge = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
      const lap = (c > 0 ? d[i - 1] : 0) + (c < cols - 1 ? d[i + 1] : 0) + (r > 0 ? d[i - cols] : 0) + (r < rows - 1 ? d[i + cols] : 0) - 4 * d[i];
      a[i] = -(edge ? 115 : 42) * d[i] + (edge ? 22 : 36) * lap - (edge ? 8.4 : 4.5) * v[i];
    }
    for (let i = 0; i < d.length; i += 1) {
      let nv = v[i] + a[i] * sdt; let nd = d[i] + nv * sdt;
      if (Math.abs(nd) < 1e-4 && Math.abs(nv) < 1e-4) { nd = 0; nv = 0; }
      v[i] = clamp(nv, -20, 20); d[i] = clamp(nd, -1.8, 2.4);
    }
  }
}

function spawnStandFlash(crowd, rand, focusSide = null, high = false) {
  let x; let y; let z;
  if ((focusSide === 'west' || focusSide === 'east') && rand.next() < 0.72) {
    const s = focusSide === 'east' ? 1 : -1;
    if (rand.next() < 0.62) { x = s * rand.range(57, 64); y = rand.range(-25, 25); z = rand.range(1.6, 4.6); }
    else { x = s * rand.range(14, 58); y = rand.range(-47, -37); z = rand.range(1.8, 7.2); }
  } else { x = rand.range(-56, 56); y = rand.range(-47, -37); z = rand.range(1.5, 7.2); }
  const ml = high ? rand.range(0.24, 0.55) : rand.range(0.14, 0.28);
  if (crowd.flashes.length >= 96) crowd.flashes.shift();
  crowd.flashes.push({ x, y, z, life: ml, maxLife: ml, radius: high ? rand.range(2.2, 4.2) : rand.range(1.4, 2.8) });
}

function spawnStandConfetti(crowd, team, goalSide, rand, count) {
  const pal = team === 'away' ? AWAY_CONFETTI : HOME_CONFETTI;
  const s = goalSide === 'west' ? -1 : 1;
  for (let i = 0; i < count; i += 1) {
    let x; let y; let z; let vx; let vy; let vz;
    if (i < count * 0.55) { x = rand.range(-48, 56); y = rand.range(-45, -34.8); z = rand.range(2.4, 7.2); vx = rand.range(-3, 3); vy = rand.range(1.2, 4.8); vz = rand.range(5.5, 12.2); }
    else if (i < count * 0.85) { x = s * rand.range(56.8, 64.5); y = (rand.next() < 0.5 ? -1 : 1) * rand.range(8.5, 27); z = rand.range(1.8, 5.2); vx = -s * rand.range(0.5, 3.2); vy = rand.range(-3, 3); vz = rand.range(5.8, 12.5); }
    else { x = rand.range(-46, 50); y = rand.range(35.5, 41); z = rand.range(1.2, 2.8); vx = rand.range(-2.8, 2.8); vy = rand.range(-3.6, -1); vz = rand.range(5.8, 11.4); }
    const ml = rand.range(2.4, 4.2);
    if (crowd.confetti.length >= 220) crowd.confetti.shift();
    crowd.confetti.push({ x, y, z, vx, vy, vz, color: rand.pick(pal), size: rand.range(0.28, 0.62), spin: rand.range(-9, 9), angle: rand.range(0, Math.PI * 2), life: ml, maxLife: ml });
  }
}

function resolveRng(rng, crowd) {
  if (rng?.next && rng?.range && rng?.int && rng?.pick) return rng;
  const next = () => ((crowd._fxSeed = (Math.imul(crowd._fxSeed || 0x243f6a88, 1664525) + 1013904223) >>> 0) / 0x100000000);
  return { next, range: (a, b) => a + (b - a) * next(), int: (a, b) => a + Math.floor(next() * (b - a + 1)), pick: (arr) => arr[Math.floor(next() * arr.length)] };
}

// 3D soccer ball physics: passes, through-balls, lofted crosses, rising curved shots, and spring-net impact.
import { BALL_PHYSICS as B, PITCH_DIMENSIONS as P, clamp } from './config.js';
import { impulseGoalNet } from './crowd-sim.js';

export function createBall() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null, lastTouchTeam: null, lastTouchPlayerId: null, lastTouchName: '', passTargetId: null, kind: 'idle', pickupCooldown: 0, rollAngle: 0, rollAxisX: 0, rollAxisY: 1, airPeakZ: 0, launchSpeedKmh: 0, trail: [] };
}

export function resetBallAt(b, x, y, z = 0) {
  Object.assign(b, { x, y, z, vx: 0, vy: 0, vz: 0, spin: 0, ownerId: null, passTargetId: null, kind: 'idle', pickupCooldown: 0, airPeakZ: 0, launchSpeedKmh: 0, trail: [] });
}

const aimA = (dx, dy, acc, k, rng) => Math.atan2(dy, dx) + (1 - acc) * k * (rng ? rng.range(-1, 1) : 0);

export function kickGroundPass(b, pas, tx, ty, pw, acc, tid = null, rng = null) {
  const dx = tx - pas.x; const dy = ty - pas.y; const d = Math.hypot(dx, dy) || 1;
  const a = aimA(dx, dy, acc, 0.14, rng); const s = clamp(B.passMinSpeed + pw * (B.passMaxSpeed - B.passMinSpeed) + d * 0.2, B.passMinSpeed, B.passMaxSpeed);
  launchBall(b, pas, Math.cos(a) * s, Math.sin(a) * s, 0.45 + pw * 0.65, (a - Math.atan2(dy, dx)) * 1.1, 'pass', tid, 0.17);
}

export function kickThroughBall(b, pas, tx, ty, pw, acc, tid = null, rng = null) {
  const dx = tx - pas.x; const dy = ty - pas.y; const d = Math.hypot(dx, dy) || 1;
  const a = aimA(dx, dy, acc, 0.15, rng); const s = clamp(B.passMinSpeed + 4.5 + pw * (B.throughMaxSpeed - B.passMinSpeed - 4.5) + d * 0.18, 19.5, B.throughMaxSpeed);
  launchBall(b, pas, Math.cos(a) * s, Math.sin(a) * s, 1.3 + pw * 2.2, (dy > 0 ? 1 : -1) * 0.55, 'through', tid, 0.2);
}

export function kickLoftedCross(b, pas, tx, ty, pw, acc, tid = null, rng = null) {
  const dx = tx - pas.x; const dy = ty - pas.y; const d = Math.hypot(dx, dy) || 1;
  const a = aimA(dx, dy, acc, 0.16, rng); const s = clamp(B.crossMinSpeed + pw * (B.crossMaxSpeed - B.crossMinSpeed) + d * 0.14, B.crossMinSpeed, B.crossMaxSpeed);
  const vz = B.crossMinVz + clamp(pw * 0.7 + d * 0.014, 0, 1) * (B.crossMaxVz - B.crossMinVz);
  launchBall(b, pas, Math.cos(a) * s, Math.sin(a) * s, vz, (pas.y >= 0 ? -1 : 1) * (1.2 + pw * 1.3), 'cross', tid, 0.24);
}

export function kickRisingShot(b, sh, dx, dy, ch, curl, acc, rng = null, volley = false) {
  const a = aimA(dx, dy, acc, 0.22, rng); const c = clamp(ch, 0.18, 1);
  const s = B.shotMinSpeed + c * (B.shotMaxSpeed - B.shotMinSpeed) + (volley ? 4.2 : 0);
  const vz = B.shotMinVz + Math.pow(c, 0.88) * (B.shotMaxVz - B.shotMinVz) + (volley ? 0.65 : 0);
  launchBall(b, sh, Math.cos(a) * s, Math.sin(a) * s, vz, clamp(curl, -1.2, 1.2) * (1.6 + c * 2.2), 'shot', null, 0.25);
}

export function stepBallPhysics(b, dt, nets = null, allowScore = true) {
  const ev = { goal: null, outOfBounds: null, postHit: false, netHit: false, bounced: false };
  if (b.pickupCooldown > 0) b.pickupCooldown = Math.max(0, b.pickupCooldown - dt);
  if (b.ownerId !== null) {
    b.z = Math.max(0, b.z - dt * 12); b.vz = 0; b.airPeakZ = 0;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0.2) { b.rollAngle += (sp * dt) / B.radius; b.rollAxisX = -b.vy / sp; b.rollAxisY = b.vx / sp; }
    if (b.trail.length > 4) b.trail.splice(0, b.trail.length - 4);
    return ev;
  }
  const px = b.x; const py = b.y; const h = Math.hypot(b.vx, b.vy);
  if (Math.abs(b.spin) > 0.05 && h > 2.5) {
    const k = b.spin * B.magnusFactor * (b.z > 0.12 ? 1.18 : 0.48) * dt * 0.12;
    b.vx += -b.vy * k; b.vy += b.vx * k; b.spin *= Math.exp(-0.72 * dt);
  }
  const dg = Math.exp(-(b.z > 0.08 ? B.airDrag : B.turfDrag) * dt);
  b.vx *= dg; b.vy *= dg; b.vz -= B.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.z > b.airPeakZ) b.airPeakZ = b.z;
  if (b.z <= 0) { b.z = 0; if (b.vz < -2.2) { b.vz = -b.vz * B.bounceRestitution; b.vx *= 0.92; b.vy *= 0.92; ev.bounced = true; } else b.vz = 0; }
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 0.15) { b.rollAngle += (sp * dt) / B.radius; b.rollAxisX = -b.vy / sp; b.rollAxisY = b.vx / sp; }
  else if (b.z <= 0.02) { b.vx = b.vy = 0; b.kind = 'idle'; }

  if (sp < 4.5 && b.z < 0.25) { if (b.trail.length) b.trail.shift(); }
  else {
    const last = b.trail[b.trail.length - 1];
    if (!last || Math.hypot(b.x - last.x, b.y - last.y, b.z - last.z) > 0.72) {
      b.trail.push({ x: b.x, y: b.y, z: b.z, kind: b.kind }); if (b.trail.length > B.trailMaxPoints) b.trail.shift();
    }
  }
  resolvePosts(b, ev); resolveBounds(b, px, py, nets, allowScore, ev);
  return ev;
}

function launchBall(b, k, vx, vy, vz, spin, kind, tid, cd) {
  const l = Math.hypot(vx, vy) || 1;
  Object.assign(b, {
    ownerId: null, lastTouchTeam: k.team, lastTouchPlayerId: k.id, lastTouchName: k.name, passTargetId: tid, kind, pickupCooldown: cd,
    x: k.x + (vx / l) * 1.15, y: k.y + (vy / l) * 1.15, z: Math.max(b.z, 0.2), vx, vy, vz, spin, airPeakZ: Math.max(b.z, 0.2),
    launchSpeedKmh: Math.round(Math.hypot(vx, vy, vz) * 3.1),
    trail: [{ x: k.x + (vx / l) * 0.9, y: k.y + (vy / l) * 0.9, z: Math.max(b.z, 0.2), kind }],
  });
}

function resolvePosts(b, ev) {
  const { halfLength: hl, goalHalfWidth: gw, goalHeight: gh } = P; const r = B.radius + 0.16;
  for (const sx of [-1, 1]) {
    const gx = sx * hl;
    for (const sy of [-1, 1]) {
      const py = sy * gw; const dx = b.x - gx; const dy = b.y - py; const d = Math.hypot(dx, dy);
      if (d < r && b.z <= gh + 0.2) {
        const nx = dx / (d || 1); const ny = dy / (d || 1); b.x = gx + nx * r; b.y = py + ny * r;
        const dot = b.vx * nx + b.vy * ny; if (dot < 0) { b.vx = (b.vx - 1.75 * dot * nx) * 0.84; b.vy = (b.vy - 1.75 * dot * ny) * 0.84; ev.postHit = true; }
      }
    }
    if (Math.abs(b.x - gx) < r && Math.abs(b.y) <= gw + 0.16 && Math.abs(b.z - gh) < r) { b.vx *= -0.72; b.vz = Math.abs(b.vz) * 0.65 + 2.2; b.x = gx - sx * (r + 0.08); ev.postHit = true; }
  }
}

function resolveBounds(b, px, py, nets, allowScore, ev) {
  const { halfLength: hl, halfWidth: hw, goalHalfWidth: gw, goalHeight: gh, goalDepth: gd } = P;
  const inM = Math.abs(b.y) < gw - B.radius * 0.45 && b.z < gh;
  if (allowScore && inM) {
    if (px <= hl && b.x > hl + B.radius * 0.35) { ev.goal = { scoringTeam: 'home', goalSide: 'east', impactY: b.y, impactZ: b.z }; if (nets) { impulseGoalNet(nets.east, b.y, b.z, Math.hypot(b.vx, b.vy)); ev.netHit = true; } return; }
    if (px >= -hl && b.x < -hl - B.radius * 0.35) { ev.goal = { scoringTeam: 'away', goalSide: 'west', impactY: b.y, impactZ: b.z }; if (nets) { impulseGoalNet(nets.west, b.y, b.z, Math.hypot(b.vx, b.vy)); ev.netHit = true; } return; }
  }
  if (!allowScore && Math.abs(b.x) > hl) {
    const bk = hl + gd - B.radius;
    if (Math.abs(b.x) > bk) { b.x = Math.sign(b.x) * bk; b.vx *= -0.18; b.vy *= 0.42; b.vz *= 0.35; if (nets) { impulseGoalNet(nets[b.x > 0 ? 'east' : 'west'], b.y, b.z, 15); ev.netHit = true; } }
    if (Math.abs(b.y) > gw - B.radius) { b.y = Math.sign(b.y) * (gw - B.radius); b.vy *= -0.3; }
    if (b.z > gh - B.radius) { b.z = gh - B.radius; b.vz = -Math.abs(b.vz) * 0.25; }
    return;
  }
  if (Math.abs(b.y) > hw + 0.5) { ev.outOfBounds = { kind: 'throw_in', x: clamp(px, -hl + 2.5, hl - 2.5), y: Math.sign(b.y) * (hw - 0.35), team: b.lastTouchTeam === 'home' ? 'away' : 'home' }; return; }
  if (Math.abs(b.x) > hl + 0.5 && !inM) {
    const e = b.x > 0; const def = e ? 'away' : 'home'; const att = e ? 'home' : 'away';
    ev.outOfBounds = b.lastTouchTeam === def ? { kind: 'corner', team: att, x: e ? hl - 0.6 : -hl + 0.6, y: b.y >= 0 ? hw - 0.6 : -hw + 0.6 } : { kind: 'goal_kick', team: def, x: e ? hl - 5.2 : -hl + 5.2, y: clamp(b.y * 0.25, -4.5, 4.5) };
  }
}

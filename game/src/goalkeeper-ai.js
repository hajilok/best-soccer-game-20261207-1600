// Goalkeeper AI: shot-line interception, full-stretch 3D horizontal dives, parries, and distribution.
import { PITCH_DIMENSIONS as P, PLAYER_PHYSICS as PP, clamp } from './match-rules.js';
import { kickGroundPass, kickLoftedCross } from './ball-physics.js';
import { steerPlayerToward } from './player-physics.js';

export function stepGoalkeeperAI(gk, b, dir, dt, m, findPassFn, audio) {
  const gx = -dir * (P.halfLength - 2.6); const gL = -dir * P.halfLength;
  if (gk.diveTimer > 0) {
    gk.diveTimer = Math.max(0, gk.diveTimer - dt);
    gk.y = clamp(gk.y + gk.diveDir * 8.2 * dt, -P.goalHalfWidth - 0.8, P.goalHalfWidth + 0.8);
    gk.facing = dir > 0 ? 0 : Math.PI; return null;
  }
  if (b.ownerId === gk.id) {
    if ((gk.holdTimer += dt) > 0.55) {
      gk.holdTimer = 0; const ms = m.players.filter((p) => p.team === gk.team), os = m.players.filter((p) => p.team !== gk.team), t = findPassFn(gk, ms, os, gk.x + dir * 32, gk.y * 0.4, false);
      if (t) (Math.hypot(t.targetX - gk.x, t.targetY - gk.y) > 28 ? kickLoftedCross : kickGroundPass)(b, gk, t.targetX, t.targetY, 0.64, 0.94, t.receiver.id);
      else kickGroundPass(b, gk, gk.x + dir * 24, 0, 0.64, 0.9, null);
      gk.kickAnim = 0.26; audio?.playKickSound('pass', 0.72);
    }
    return null;
  }
  const inc = b.ownerId === null && (dir > 0 ? b.vx < -5.5 : b.vx > 5.5) && Math.abs(b.x - gL) < 38;
  let ty = clamp(b.y * 0.54, -P.goalHalfWidth + 0.9, P.goalHalfWidth - 0.9);
  if (inc) {
    const tti = (gL - b.x) / (b.vx || -dir);
    if (tti > 0 && tti < 1.25) {
      ty = clamp(b.y + b.vy * tti, -P.goalHalfWidth + 0.45, P.goalHalfWidth - 0.45);
      if (tti < 0.46 && Math.abs(ty - gk.y) > 1.75) { gk.diveTimer = 0.78; gk.diveDuration = 0.78; gk.diveDir = Math.sign(ty - gk.y) || 1; }
    }
  }
  steerPlayerToward(gk, gx, ty, dt, inc, false, 0.4); gk.facing = Math.atan2(b.y - gk.y, b.x - gk.x);
  if (b.ownerId === null && b.pickupCooldown <= 0 && b.z < 2.65 && Math.hypot(b.x - gk.x, b.y - gk.y) < (gk.diveTimer > 0 ? 3.2 : 2.35)) {
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 23 && b.kind === 'shot') {
      b.vx = dir * (12 + sp * 0.22); b.vy = (b.y >= gk.y ? 1 : -1) * 11; b.vz = Math.max(3.6, b.vz * 0.4 + 2.8);
      Object.assign(b, { kind: 'parry', lastTouchTeam: gk.team, lastTouchPlayerId: gk.id, lastTouchName: gk.name, pickupCooldown: 0.28 });
      audio?.playKickSound('tackle', 0.9); return 'parry';
    }
    Object.assign(b, { ownerId: gk.id, lastTouchTeam: gk.team, lastTouchPlayerId: gk.id, lastTouchName: gk.name, kind: 'dribble', vx: 0, vy: 0, vz: 0, z: 0 });
    gk.holdTimer = 0; audio?.playKickSound('touch', 0.4); return 'catch';
  }
  return null;
}

// Goalkeeper AI: shot-line interception, full-stretch 3D horizontal dives, parries, and distribution.
import { PITCH_DIMENSIONS as P, clamp } from './config.js';
import { kickGroundPass } from './ball-physics.js';
import { steerPlayerToward } from './player-physics.js';

export function stepGoalkeeperAI(gk, b, dir, dt, m, findPassFn, audio) {
  const { halfLength: hl, goalHalfWidth: gw } = P; const gx = -dir * (hl - 2.3);
  if (gk.diveTimer > 0) {
    gk.diveTimer = Math.max(0, gk.diveTimer - dt); gk.x += gk.vx * dt; gk.y += gk.vy * dt;
    const dmp = Math.pow(0.9, dt * 60); gk.vx *= dmp; gk.vy *= dmp;
    if (b.ownerId === null && b.pickupCooldown <= 0 && Math.hypot(b.x - gk.x, b.y - gk.y) < 1.92 && b.z < 2.22) {
      if (Math.hypot(b.vx, b.vy) > 22 && b.z > 1.25) {
        Object.assign(b, { vx: dir * (8.2 + Math.abs(b.vx) * 0.24), vy: (b.y >= gk.y ? 1 : -1) * (8.5 + Math.abs(b.vy) * 0.3), vz: 4.1, pickupCooldown: 0.24, kind: 'save', lastTouchTeam: gk.team, lastTouchPlayerId: gk.id, lastTouchName: gk.name });
        return 'parry';
      }
      Object.assign(b, { ownerId: gk.id, vx: 0, vy: 0, vz: 0, kind: 'held', lastTouchTeam: gk.team, lastTouchPlayerId: gk.id, lastTouchName: gk.name });
      return 'catch';
    }
    return null;
  }
  if (b.ownerId === null && (b.kind === 'shot' || b.kind === 'cross') && Math.sign(b.vx) === -dir && Math.abs(b.vx) > 11.5) {
    const t = (gx - b.x) / (b.vx || -dir);
    if (t > 0.04 && t < 0.74) {
      const dy = clamp(b.y + b.vy * t, -gw - 0.45, gw + 0.45) - gk.y;
      if (Math.abs(dy) > 1 && Math.abs(dy) < 5.7) { gk.diveDir = Math.sign(dy); gk.diveTimer = gk.diveDuration = 0.8; gk.vx = 0; gk.vy = gk.diveDir * Math.min(11.6, Math.abs(dy) * 2.15 + 4.4); gk.facing = Math.atan2(gk.vy, dir * 0.35); return 'dive'; }
    }
  }
  let tx = -dir * (hl - 2 - clamp(4.6 - Math.abs(b.x - gx) * 0.06, 0.8, 4.2));
  let ty = clamp(b.y * 0.44, -gw + 0.72, gw - 0.72);
  if (Math.abs(b.x + dir * hl) < 9.5 && Math.abs(b.y) < 10.5 && b.ownerId === null && b.z < 1.6) { tx = clamp(b.x, -hl + 1.5, hl - 1.5); ty = clamp(b.y, -10, 10); }
  steerPlayerToward(gk, tx, ty, dt, false, false, 1); gk.facing = Math.atan2(b.y - gk.y, b.x - gk.x);
  if (b.ownerId === gk.id) {
    if ((gk.holdTimer += dt) > 0.65) {
      const t = findPassFn(gk, m.players.filter((p) => p.team === gk.team), m.players.filter((p) => p.team !== gk.team), gk.x + dir * 24, gk.y * 0.6, false);
      kickGroundPass(b, gk, t ? t.targetX : gk.x + dir * 26, t ? t.targetY : clamp(gk.y + 8, -20, 20), 0.72, 0.96, t?.receiver.id ?? null);
      m.stats[gk.team].passesAttempted += 1; gk.holdTimer = 0; if (audio) audio.playKickSound('pass', 0.72);
    }
  } else gk.holdTimer = 0;
  return null;
}

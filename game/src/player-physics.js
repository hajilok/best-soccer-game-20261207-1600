// Player kinematics, fatigue-scaled turning, standing & sliding tackles, aerial volleys/headers, and body separation.
import { PITCH_DIMENSIONS as P, PLAYER_PHYSICS as PP, STAMINA_RULES as SR, clamp } from './match-rules.js';
import { applyPressingExertion, getStaminaAccuracyFactor, getStaminaSpeedScale, updatePlayerStamina } from './stamina.js';
import { kickRisingShot } from './ball-physics.js';
import { spawnTurfBurst } from './crowd-sim.js';

export function steerPlayerToward(p, tx, ty, dt, wantsSprint, isPressing, tacF = 1) {
  if (p.slideTimer > 0) { p.slideTimer = Math.max(0, p.slideTimer - dt); const dg = Math.exp(-3.4 * dt); p.vx *= dg; p.vy *= dg; p.x = clamp(p.x + p.vx * dt, -P.halfLength - 0.8, P.halfLength + 0.8); p.y = clamp(p.y + p.vy * dt, -P.halfWidth - 0.8, P.halfWidth + 0.8); return; }
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), spr = wantsSprint && d > 2.2 && p.stamina > SR.exhaustedThreshold && p.slideRecovery <= 0;
  const maxS = PP.baseSpeed * p.pace * getStaminaSpeedScale(p.stamina, spr) * (p.slideRecovery > 0 ? 0.58 : 1), ts = p.stamina < 30 ? 0.68 : 1;
  if (d > 0.45) { const des = Math.min(maxS, d * 4.2), b = Math.min(1, (PP.acceleration * ts * dt) / Math.max(1, maxS) * 2.4); p.vx += ((dx / d) * des - p.vx) * b; p.vy += ((dy / d) * des - p.vy) * b; }
  else { const dg = Math.exp(-PP.friction * dt); p.vx *= dg; p.vy *= dg; }
  p.x = clamp(p.x + p.vx * dt, -P.halfLength - 0.8, P.halfLength + 0.8); p.y = clamp(p.y + p.vy * dt, -P.halfWidth - 0.8, P.halfWidth + 0.8);
  const sp = Math.hypot(p.vx, p.vy); if (sp > 0.35) { p.facing = Math.atan2(p.vy, p.vx); p.stridePhase += sp * dt * 1.45; }
  p.isSprinting = spr; updatePlayerStamina(p, dt, spr, isPressing, sp / Math.max(1, PP.baseSpeed * p.pace), tacF);
}

export function executeStandingTackle(m, tk, audio) {
  if (tk.tackleCooldown > 0 || tk.slideTimer > 0) return false;
  tk.tackleCooldown = PP.tackleCooldown; tk.tackleAnim = 0.28; applyPressingExertion(tk, SR.tackleCost);
  const car = m.players.find((p) => p.id === m.ball.ownerId) ?? null;
  if (car && car.team !== tk.team && Math.hypot(car.x - tk.x, car.y - tk.y) <= PP.tackleRadius) {
    m.resolveStandingTackle(tk, car, false); audio?.playKickSound('tackle', 0.75); return true;
  }
  return false;
}

export function executeSlidingTackle(m, tk, rng, audio) {
  if (tk.tackleCooldown > 0 || tk.slideTimer > 0 || tk.stamina < SR.exhaustedThreshold) return false;
  const dx = m.ball.x - tk.x; const dy = m.ball.y - tk.y; const d = Math.hypot(dx, dy);
  const ang = d > 0.4 ? Math.atan2(dy, dx) : tk.facing;
  tk.facing = ang; tk.vx = Math.cos(ang) * PP.slideSpeed; tk.vy = Math.sin(ang) * PP.slideSpeed;
  tk.slideTimer = PP.slideDuration; tk.slideRecovery = PP.slideDuration + PP.slideRecovery; tk.tackleCooldown = PP.tackleCooldown * 1.45;
  applyPressingExertion(tk, SR.slideCost); spawnTurfBurst(m.crowd, tk.x, tk.y, -tk.vx * 0.28, -tk.vy * 0.28, 20, rng);
  audio?.playKickSound('slide', 0.9); return true;
}

export function resolveAerialStrike(m, p, ax, ay, ch, rng, audio) {
  const b = m.ball; if (b.ownerId !== null || b.z < 0.85 || b.z > 3.6 || Math.hypot(b.x - p.x, b.y - p.y) > 3.4) return false;
  const hd = b.z > 2.15; p.jumpTimer = 0.42; p.kickAnim = hd ? 0 : 0.3;
  const bonus = m.passChain.team === p.team ? Math.min(0.18, Math.max(0, m.passChain.count - 1) * 0.06) : 0;
  kickRisingShot(b, p, ax - p.x, ay - p.y, Math.max(0.55, ch), (p.y >= 0 ? -0.6 : 0.6), getStaminaAccuracyFactor(p.stamina, bonus), rng, true);
  m.stats[p.team].shots += 1; if ((p.team === 'home' ? ax > p.x : ax < p.x) && Math.abs(ay) < P.goalHalfWidth + 1.8) m.stats[p.team].shotsOnTarget += 1;
  m.hitStopTimer = 0.032; spawnTurfBurst(m.crowd, p.x, p.y, 0, 0, 10, rng);
  audio?.playKickSound('shot', 0.95);
  m.eventToast = { type: 'aerial', text: `${hd ? 'POWER HEADER' : 'FIRST-TIME VOLLEY'} · #${p.number} ${p.name.toUpperCase()}!`, team: p.team, timer: 2.6, maxTimer: 2.6 };
  return true;
}

export function separatePlayers(players) {
  const md = PP.radius * 1.85;
  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
    const a = players[i]; const b = players[j]; const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy);
    if (d > 0.001 && d < md) { const pu = (md - d) * 0.42; const nx = dx / d; const ny = dy / d; a.x -= nx * pu; a.y -= ny * pu; b.x += nx * pu; b.y += ny * pu; }
  }
}

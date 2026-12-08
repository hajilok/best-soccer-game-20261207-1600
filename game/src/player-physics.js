// Player kinematics, standing & sliding tackles, aerial volleys/headers, and body separation.
import { PITCH_DIMENSIONS as P, PLAYER_PHYSICS as PP, STAMINA_RULES, clamp } from './config.js';
import { kickRisingShot } from './ball-physics.js';
import { applyPressingExertion, canBurstSprint, getStaminaAccuracyFactor, getStaminaSpeedScale, updatePlayerStamina } from './stamina.js';
import { spawnTurfBurst } from './crowd-sim.js';

export function steerPlayerToward(p, tx, ty, dt, wantsSprint, isPressing, tacF = 1) {
  if (p.slideTimer > 0) {
    p.slideTimer = Math.max(0, p.slideTimer - dt); const dg = Math.exp(-3.4 * dt); p.vx *= dg; p.vy *= dg;
    p.x = clamp(p.x + p.vx * dt, -P.halfLength - 0.8, P.halfLength + 0.8); p.y = clamp(p.y + p.vy * dt, -P.halfWidth - 0.8, P.halfWidth + 0.8);
    p.isSprinting = false; return;
  }
  const dx = tx - p.x; const dy = ty - p.y; const dist = Math.hypot(dx, dy);
  const spr = wantsSprint && canBurstSprint(p) && dist > 1.4 && p.slideRecovery <= 0;
  const base = (p.role === 'GK' ? PP.gkSpeed : PP.baseSpeed) * (p.pace ?? 1);
  const maxS = base * getStaminaSpeedScale(p.stamina, spr) * (p.slideRecovery > 0 ? 0.58 : 1);
  if (dist > 0.32) {
    const sp = Math.min(maxS, dist * 4.5); const b = Math.min(1, (PP.acceleration * dt / Math.max(1, maxS)) * 2.2);
    p.vx += ((dx / dist) * sp - p.vx) * b; p.vy += ((dy / dist) * sp - p.vy) * b; p.facing = Math.atan2(p.vy, p.vx);
  } else { const d = Math.exp(-PP.friction * dt); p.vx *= d; p.vy *= d; }
  p.x = clamp(p.x + p.vx * dt, -P.halfLength - 0.8, P.halfLength + 0.8);
  p.y = clamp(p.y + p.vy * dt, -P.halfWidth - 0.8, P.halfWidth + 0.8);
  const spd = Math.hypot(p.vx, p.vy); p.stridePhase += spd * dt * 1.45; p.isSprinting = spr;
  updatePlayerStamina(p, dt, spr, isPressing, clamp(spd / base, 0, 1.4), tacF);
}

export function executeStandingTackle(m, tk, audio) {
  if (tk.tackleCooldown > 0 || tk.slideTimer > 0) return false;
  tk.tackleCooldown = PP.tackleCooldown; tk.tackleAnim = 0.28; applyPressingExertion(tk, STAMINA_RULES.tackleCost);
  tk.vx = Math.cos(tk.facing) * 12.6; tk.vy = Math.sin(tk.facing) * 12.6;
  const car = m.players.find((pl) => pl.id === m.ball.ownerId) ?? null;
  if (car && car.team !== tk.team && Math.hypot(car.x - tk.x, car.y - tk.y) < PP.tackleRadius) {
    m.resolveStandingTackle(tk, car, false); if (audio) audio.playKickSound('tackle', 0.72); return true;
  }
  return false;
}

export function executeSlidingTackle(m, tk, rng, audio) {
  if (tk.tackleCooldown > 0 || tk.slideTimer > 0 || tk.slideRecovery > 0) return false;
  tk.slideTimer = PP.slideDuration; tk.slideRecovery = PP.slideDuration + PP.slideRecovery;
  tk.tackleCooldown = PP.tackleCooldown * 1.5; tk.tackleAnim = PP.slideDuration; applyPressingExertion(tk, STAMINA_RULES.slideCost);
  const dx = Math.cos(tk.facing); const dy = Math.sin(tk.facing); tk.vx = dx * PP.slideSpeed; tk.vy = dy * PP.slideSpeed;
  spawnTurfBurst(m.crowd, tk.x, tk.y, -dx * 3.5, -dy * 3.5, 16, rng); if (audio) audio.playKickSound('slide', 0.85);
  return true;
}

export function resolveAerialStrike(m, p, ax, ay, ch, rng, audio) {
  const { ball } = m;
  if (ball.ownerId !== null || ball.z < 0.85 || ball.z > 2.95 || Math.hypot(ball.x - p.x, ball.y - p.y) > 3.25) return false;
  const hd = ball.z > 1.55; p.jumpTimer = 0.42; p.kickAnim = hd ? 0.18 : 0.34;
  const dx = ax - p.x; const dy = ay - p.y;
  kickRisingShot(ball, p, dx, dy, Math.max(0.55, ch), (p.y > 0 ? -0.5 : 0.5) * (hd ? 0.35 : 0.85), getStaminaAccuracyFactor(p.stamina) * (hd ? 0.94 : 0.98), rng, true);
  if (hd) ball.vz = Math.min(ball.vz, 4.4);
  m.stats[p.team].shots += 1;
  if (Math.sign(dx) === (p.team === 'home' ? 1 : -1) && Math.abs(ay) < P.goalHalfWidth + 2.2) m.stats[p.team].shotsOnTarget += 1;
  spawnTurfBurst(m.crowd, p.x, p.y, -dx * 0.08, -dy * 0.08, 10, rng); if (audio) audio.playKickSound('shot', 0.9);
  return true;
}

export function separatePlayers(players) {
  const minD = PP.radius * 1.92;
  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
    const a = players[i]; const b = players[j]; const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy);
    if (d > 0.001 && d < minD) { const f = (minD - d) * 0.5 / d; a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f; }
  }
}

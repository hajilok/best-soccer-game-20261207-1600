// Sprint stamina depletion, pressing fatigue, recovery, and pace/accuracy scaling.
import { PLAYER_PHYSICS as PP, STAMINA_RULES as SR, clamp } from './match-rules.js';

export function updatePlayerStamina(p, dt, isSprinting, isPressing, spdRatio, tacF = 1) {
  let d = 0;
  if (isSprinting && spdRatio > 0.25) d -= SR.sprintDrainPerSec * tacF * dt;
  else if (isPressing) d -= SR.pressDrainPerSec * tacF * dt;
  else if (spdRatio < 0.2) d += SR.idleRegenPerSec * dt;
  else d += SR.jogRegenPerSec * dt;
  p.stamina = clamp(p.stamina + d, 0, SR.max);
  p.fatigueFlash = p.stamina < 24 ? Math.min(1, p.fatigueFlash + dt * 3) : Math.max(0, p.fatigueFlash - dt * 3);
}

export function canBurstSprint(p) { return p.stamina > SR.exhaustedThreshold; }

export function getStaminaSpeedScale(stamina, isSprinting) {
  const r = clamp(stamina / SR.max, 0, 1);
  const f = SR.lowStaminaSpeedFloor + (1 - SR.lowStaminaSpeedFloor) * Math.pow(r, 0.72);
  if (!isSprinting || stamina <= SR.exhaustedThreshold) return f;
  return f * (1 + (PP.sprintMultiplier - 1) * clamp((stamina - SR.exhaustedThreshold) / 38, 0.2, 1));
}

export function getStaminaAccuracyFactor(stamina, rhythmBonus = 0) {
  const base = SR.lowStaminaAccuracyFloor + (1 - SR.lowStaminaAccuracyFloor) * Math.pow(clamp(stamina / SR.max, 0, 1), 0.6);
  return clamp(base + rhythmBonus, 0.55, 1.0);
}

export function applyPressingExertion(p, cost = SR.tackleCost) { p.stamina = Math.max(0, p.stamina - cost); }

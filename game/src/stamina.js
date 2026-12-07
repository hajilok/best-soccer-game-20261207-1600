// Sprint stamina depletion, tactical pressing fatigue, regeneration, and touch/pace scaling.
import { STAMINA_RULES, clamp } from './config.js';

export function updatePlayerStamina(p, dt, isSprinting, isPressing, speedRatio, tacticFactor = 1.0) {
  if (p.role === 'GK') { p.stamina = Math.min(STAMINA_RULES.max, p.stamina + STAMINA_RULES.idleRegenPerSec * dt); return; }
  if (isSprinting && speedRatio > 0.25 && p.stamina > 0.5) {
    p.stamina = Math.max(0, p.stamina - STAMINA_RULES.sprintDrainPerSec * tacticFactor * (0.75 + 0.25 * speedRatio) * dt);
    p.fatigueFlash = Math.min(1, p.fatigueFlash + dt * 2.5);
  } else if (isPressing && speedRatio > 0.35) {
    p.stamina = Math.max(0, p.stamina - STAMINA_RULES.pressDrainPerSec * tacticFactor * dt);
    p.fatigueFlash = Math.max(0, p.fatigueFlash - dt * 1.5);
  } else {
    const regen = speedRatio > 0.65 ? STAMINA_RULES.jogRegenPerSec : speedRatio > 0.18 ? STAMINA_RULES.walkRegenPerSec : STAMINA_RULES.idleRegenPerSec;
    p.stamina = Math.min(STAMINA_RULES.max, p.stamina + regen * dt);
    p.fatigueFlash = Math.max(0, p.fatigueFlash - dt * 2.2);
  }
}

export function canBurstSprint(p) {
  return p.stamina > STAMINA_RULES.exhaustedThreshold;
}

export function getStaminaSpeedScale(stamina, isSprinting) {
  const r = clamp(stamina / STAMINA_RULES.max, 0, 1);
  const base = STAMINA_RULES.minSpeedFactor + (1 - STAMINA_RULES.minSpeedFactor) * Math.sqrt(r);
  return isSprinting && stamina > STAMINA_RULES.exhaustedThreshold ? base * (1 + (STAMINA_RULES.maxSprintMultiplier - 1) * (0.35 + 0.65 * r)) : base;
}

export function getStaminaAccuracyFactor(stamina) {
  const r = clamp(stamina / STAMINA_RULES.max, 0, 1);
  return r >= 0.4 ? 1.0 : 0.72 + 0.7 * r;
}

export function applyPressingExertion(p, cost = STAMINA_RULES.tackleCost) {
  p.stamina = Math.max(0, p.stamina - cost);
}

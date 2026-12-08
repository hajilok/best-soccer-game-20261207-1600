// Sprint stamina depletion, pressing fatigue, regeneration, and pace/accuracy scaling.
import { PLAYER_PHYSICS, STAMINA_RULES as SR, clamp } from './config.js';

export function updatePlayerStamina(p, dt, isSprinting, isPressing, spdRatio, tacF = 1) {
  if (p.role === 'GK') { p.stamina = Math.min(SR.max, p.stamina + SR.idleRegenPerSec * dt); return; }
  if (isSprinting && spdRatio > 0.25 && p.stamina > 0.5) {
    p.stamina = Math.max(0, p.stamina - SR.sprintDrainPerSec * tacF * (0.75 + 0.25 * spdRatio) * dt);
    p.fatigueFlash = Math.min(1, p.fatigueFlash + dt * 2.5);
  } else if (isPressing && spdRatio > 0.35) {
    p.stamina = Math.max(0, p.stamina - SR.pressDrainPerSec * tacF * dt);
    p.fatigueFlash = Math.max(0, p.fatigueFlash - dt * 1.5);
  } else {
    const reg = spdRatio > 0.65 ? SR.jogRegenPerSec : spdRatio > 0.18 ? SR.jogRegenPerSec * 1.55 : SR.idleRegenPerSec;
    p.stamina = Math.min(SR.max, p.stamina + reg * dt); p.fatigueFlash = Math.max(0, p.fatigueFlash - dt * 2.2);
  }
}

export function canBurstSprint(p) { return p.stamina > SR.exhaustedThreshold; }

export function getStaminaSpeedScale(stamina, isSprinting) {
  const r = clamp(stamina / SR.max, 0, 1);
  const base = SR.lowStaminaSpeedFloor + (1 - SR.lowStaminaSpeedFloor) * Math.sqrt(r);
  return isSprinting && stamina > SR.exhaustedThreshold ? base * (1 + (PLAYER_PHYSICS.sprintMultiplier - 1) * (0.35 + 0.65 * r)) : base;
}

export function getStaminaAccuracyFactor(stamina) {
  const r = clamp(stamina / SR.max, 0, 1);
  return r >= 0.4 ? 1 : SR.lowStaminaAccuracyFloor + (1 - SR.lowStaminaAccuracyFloor) * (r / 0.4);
}

export function applyPressingExertion(p, cost = SR.tackleCost) { p.stamina = Math.max(0, p.stamina - cost); }

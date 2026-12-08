// 3D Broadcast Camera Director & Instant Goal Replay ring buffer.
import { MATCH_CLOCK, clamp } from './config.js';

export const CAMERA_MODES = ['broadcast', 'dynamic', 'end-to-end'];

export function createCameraDirector() {
  return { mode: 'broadcast', posX: 0, posY: 38.8, posZ: 88, lookX: 0, lookY: 2.8, lookZ: -7.2, fov: 38, shake: 0, replayBuffer: [], replayActive: false, replayIndex: 0, replayTimer: 0, replayGoalSide: 'east', replayFrame: null };
}

export function cycleCameraMode(c) { return (c.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(c.mode) + 1) % CAMERA_MODES.length]); }

export function recordReplayFrame(c, m) {
  if (c.replayActive) return;
  const b = m.ball;
  c.replayBuffer.push({
    ball: { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, rollAngle: b.rollAngle, rollAxisX: b.rollAxisX, rollAxisY: b.rollAxisY, kind: b.kind, trail: b.trail.map((pt) => ({ ...pt })) },
    players: m.players.map((p) => ({ id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, stridePhase: p.stridePhase, kickAnim: p.kickAnim, tackleAnim: p.tackleAnim, slideTimer: p.slideTimer, jumpTimer: p.jumpTimer, diveTimer: p.diveTimer, diveDuration: p.diveDuration, diveDir: p.diveDir, celebratePhase: p.celebratePhase, isSprinting: p.isSprinting, stamina: p.stamina })),
  });
  if (c.replayBuffer.length > 150) c.replayBuffer.shift();
}

export function startGoalReplay(c, side) {
  if (c.replayBuffer.length < 24) return false;
  c.replayActive = true; c.replayGoalSide = side; c.replayIndex = Math.max(0, c.replayBuffer.length - 78);
  c.replayTimer = MATCH_CLOCK.replayDurationSeconds; c.replayFrame = c.replayBuffer[Math.floor(c.replayIndex)]; return true;
}

export function skipGoalReplay(c) { c.replayActive = false; c.replayTimer = 0; c.replayFrame = null; }

export function stepCameraDirector(c, m, dt) {
  if (c.shake > 0) c.shake = Math.max(0, c.shake - dt * 2.4);
  if (c.replayActive && c.replayBuffer.length) {
    c.replayIndex += dt * 60 * 0.44; c.replayTimer -= dt;
    const i = clamp(Math.floor(c.replayIndex), 0, c.replayBuffer.length - 1); c.replayFrame = c.replayBuffer[i];
    const b = c.replayFrame.ball; const s = c.replayGoalSide === 'east' ? 1 : -1;
    lerpCam(c, s * 20 + b.x * 0.35, 12.5, clamp(b.y * 0.45 + 31.5, 22, 42), s * 44, 1.8 + b.z * 0.35, b.y * 0.35, 34, dt * 4.5);
    if (c.replayTimer <= 0 || i >= c.replayBuffer.length - 1) skipGoalReplay(c);
    return;
  }
  let px = 0; let py = 38.8; let pz = 88; let lx = 0; let ly = 2.8; let lz = -7.2; let fov = 38;
  if (m.phase === 'kickoff_menu') { const o = Math.sin(m.elapsedRealSeconds * 0.22) * 7.5; px = o; py = 39; pz = 88; lx = o * 0.22; ly = 3; lz = -7.4; }
  else if (m.phase === 'fulltime') { const o = Math.sin(m.elapsedRealSeconds * 0.26) * 8; px = o; py = 28; pz = 70; lx = o * 0.2; ly = 3.2; lz = -6.5; fov = 37; }
  else if (m.phase === 'goal_celebration') { const s = m.goalBanner?.goalSide === 'west' ? -1 : 1; px = s * 24.5; py = 13.2; pz = 33.5; lx = s * 44.5; ly = 2.2; lz = clamp(m.ball.y * 0.3, -5, 5); fov = 35; }
  else if (m.phase === 'set_piece' && m.pendingRestart?.kind === 'corner') { const r = m.pendingRestart; const s = r.x > 0 ? 1 : -1; px = s * 26; py = 24; pz = 48; lx = s * 43; ly = 1.5; lz = clamp(r.y * 0.35, -10, 10); fov = 34; }
  else if (c.mode === 'end-to-end') { px = clamp(m.ball.x - 36, -68, 22); py = 22.5; pz = clamp(m.ball.y * 0.52, -16, 16); lx = clamp(m.ball.x + 18, -32, 52); ly = 1.2; lz = clamp(m.ball.y * 0.45, -14, 14); fov = 38; }
  else if (c.mode === 'dynamic') { const fx = clamp(m.ball.x * 0.68, -26, 26); const fy = clamp(m.ball.y * 0.32, -9, 9); const z = m.ball.kind === 'shot' ? 6.5 : 0; px = fx * 0.85; py = 28.5 - z * 0.45; pz = 58 - z * 0.75 + fy * 0.4; lx = fx; ly = 1.1; lz = fy - 2; fov = 33; }
  else { const fx = clamp(m.ball.x * 0.16, -6, 6); const fy = clamp(m.ball.y * 0.12, -3, 3); px = fx * 0.85; pz = 88 + fy * 0.22; lx = fx; ly = 2.8; lz = fy - 7.2; }
  lerpCam(c, px, py, pz, lx, ly, lz, fov, dt * 4.2);
}

function lerpCam(c, px, py, pz, lx, ly, lz, fov, a) {
  const k = Math.min(1, a);
  c.posX += (px - c.posX) * k; c.posY += (py - c.posY) * k; c.posZ += (pz - c.posZ) * k;
  c.lookX += (lx - c.lookX) * k; c.lookY += (ly - c.lookY) * k; c.lookZ += (lz - c.lookZ) * k; c.fov += (fov - c.fov) * k;
}

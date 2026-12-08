// 3D Broadcast Camera Director: Broadcast Wide, Dynamic Tele, End-to-End Pro, Goal Cam, Trophy Finale, and Instant Replay.
import { MATCH_CLOCK, clamp } from './match-rules.js';

export const CAMERA_MODES = ['broadcast', 'dynamic', 'end-to-end'];

export function createCameraDirector() {
  return { mode: 'broadcast', posX: 0, posY: 35.8, posZ: 81.0, lookX: 0, lookY: 1.4, lookZ: -2.2, fov: 39.2, shake: 0, replayBuffer: [], replayActive: false, replayIndex: 0, replayTimer: 0, replayGoalSide: 'east', replayFrame: null };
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
    const b = c.replayFrame.ball, s = c.replayGoalSide === 'east' ? 1 : -1;
    interpolateCamera(c, s * 20 + b.x * 0.35, 11.8, clamp(b.y * 0.45 + 31.5, 22, 42), s * 44, 2 + b.z * 0.35, b.y * 0.35, 35, dt * 4.5);
    if (c.replayTimer <= 0 || i >= c.replayBuffer.length - 1) skipGoalReplay(c);
    return;
  }
  let px = 0, py = 35.8, pz = 81.0, lx = 0, ly = 1.4, lz = -2.2, fov = 39.2;
  if (m.phase === 'kickoff_menu') { const o = Math.sin(m.elapsedRealSeconds * 0.22) * 7.5; px = o; py = 36.2; pz = 81.8; lx = o * 0.22; ly = 1.6; lz = -2.8; }
  else if (m.phase === 'fulltime') { const o = Math.sin(m.elapsedRealSeconds * 0.24) * 4.5; px = -14 + o; py = 10.2; pz = 33.5; lx = 10.5; ly = 3; lz = -6; fov = 38; }
  else if (m.phase === 'goal_celebration') { const s = m.goalBanner?.goalSide === 'west' ? -1 : 1; px = s * 24.5; py = 11.2; pz = 33; lx = s * 44.5; ly = 3.1; lz = clamp(m.ball.y * 0.3, -5, 5); fov = 36; }
  else if (m.phase === 'set_piece' && m.pendingRestart?.kind === 'corner') { const r = m.pendingRestart, s = r.x > 0 ? 1 : -1; px = s * 26; py = 23; pz = 47; lx = s * 43; ly = 1.6; lz = clamp(r.y * 0.35, -10, 10); fov = 35; }
  else if (c.mode === 'end-to-end') { px = clamp(m.ball.x - 36, -68, 22); py = 22; pz = clamp(m.ball.y * 0.52, -16, 16); lx = clamp(m.ball.x + 18, -32, 52); ly = 1.2; lz = clamp(m.ball.y * 0.45, -14, 14); fov = 38; }
  else if (c.mode === 'dynamic') { const fx = clamp(m.ball.x * 0.72, -24, 24), fy = clamp(m.ball.y * 0.32, -9, 9), z = m.ball.kind === 'shot' ? 6.5 : 0; px = fx * 0.85; py = 21.5 - z * 0.4; pz = 46 - z * 0.7 + fy * 0.4; lx = fx; ly = 1.6; lz = fy - 1.8; fov = 34; }
  else { const fx = clamp(m.ball.x * 0.14, -5.5, 5.5), fy = clamp(m.ball.y * 0.12, -2.8, 2.8); px = fx * 0.85; pz = 81.0 + fy * 0.2; lx = fx; ly = 1.4; lz = fy - 2.2; }
  interpolateCamera(c, px, py, pz, lx, ly, lz, fov, dt * 4.2);
}

function interpolateCamera(c, px, py, pz, lx, ly, lz, fov, a) {
  const k = Math.min(1, a);
  c.posX += (px - c.posX) * k; c.posY += (py - c.posY) * k; c.posZ += (pz - c.posZ) * k;
  c.lookX += (lx - c.lookX) * k; c.lookY += (ly - c.lookY) * k; c.lookZ += (lz - c.lookZ) * k; c.fov += (fov - c.fov) * k;
}

// Match state machine: squads, 90:00 clock, set pieces, player control, stats, camera, and full-time.
import { BALL_PHYSICS, CLUBS, FORMATIONS, MATCH_CLOCK, PITCH_DIMENSIONS, PLAYER_PHYSICS, STAMINA_RULES, TACTIC_MODES, clamp } from './config.js';
import { createBall, kickGroundPass, kickRisingShot, kickThroughBall, resetBallAt, stepBallPhysics } from './ball.js';
import { createStadiumCrowd, stepCrowdAtmosphere, triggerGoalLineEruption, triggerNearMissReaction } from './crowd.js';
import { applyPressingExertion, getStaminaAccuracyFactor, getStaminaSpeedScale, updatePlayerStamina } from './stamina.js';
import { findBestPassTarget, stepTeamAI } from './tactics.js';

export function createMatchState(rng, opts = {}) {
  const hf = opts.homeFormation ?? '2-3-1'; const af = opts.awayFormation ?? '2-3-1';
  const match = {
    phase: opts.startInMenu ? 'kickoff_menu' : 'playing', clockMinutes: 0, half: 1, elapsedRealSeconds: 0,
    score: { home: 0, away: 0 }, homeFormation: hf, awayFormation: af,
    homeTactic: opts.homeTactic ?? 'balanced', awayTactic: opts.awayTactic ?? 'balanced',
    players: [...buildSquad(CLUBS.home, hf), ...buildSquad(CLUBS.away, af)],
    ball: createBall(), crowd: createStadiumCrowd(rng), controlledId: 'home-9',
    secondManPressActive: false, secondPressPlayerId: null, triggeredRunId: null, triggeredRunTimer: 0,
    pressAssignments: new Map(), pressTrap: null, tacticalOverlay: true, wideCameraLocked: false,
    aimWorldX: 16, aimWorldY: 0, passPreview: null, chargeKind: null, chargeTime: 0, chargeRatio: 0,
    lastPowerDisplay: null, goalBanner: null, eventToast: null, phaseTimer: 0, pendingRestart: null,
    passChain: { team: null, count: 0 }, goalEvents: [],
    stats: {
      home: { possessionTicks: 1, shots: 0, shotsOnTarget: 0, passesAttempted: 0, passesCompleted: 0, pressRecoveries: 0 },
      away: { possessionTicks: 1, shots: 0, shotsOnTarget: 0, passesAttempted: 0, passesCompleted: 0, pressRecoveries: 0 },
    },
    camera: { focusX: 0, focusY: 0, zoom: 1.0, targetFocusX: 0, targetFocusY: 0, targetZoom: 1.0, shake: 0 },
    uiHitboxes: [], onGoalkeeperSave: null, resolveStandingTackle: null,
  };
  match.onGoalkeeperSave = (gk, act) => {
    triggerNearMissReaction(match.crowd, gk.team === 'home' ? 'away' : 'home', 0.85);
    recordMatchEvent(match, 'save', act === 'parry' ? `DIVING PARRY BY ${gk.name.toUpperCase()}!` : `SAFE HANDS — ${gk.name.toUpperCase()}`, gk.team);
  };
  match.resolveStandingTackle = (tackler, victim) => {
    tackler.tackleAnim = 0.28;
    const dx = victim.x - tackler.x; const dy = victim.y - tackler.y; const len = Math.hypot(dx, dy) || 1;
    Object.assign(match.ball, { ownerId: tackler.id, lastTouchTeam: tackler.team, lastTouchPlayerId: tackler.id, lastTouchName: tackler.name, kind: 'dribble', pickupCooldown: 0.22 });
    victim.vx += (dx / len) * 2.4; victim.vy += (dy / len) * 2.4;
    match.stats[tackler.team].pressRecoveries += 1; match.passChain = { team: tackler.team, count: 0 };
    if (tackler.team === 'home') { match.controlledId = tackler.id; recordMatchEvent(match, 'press', `PRESS RECOVERY — #${tackler.number} ${tackler.name.toUpperCase()}`, 'home'); }
  };
  placeKickoffPositions(match, 'home');
  return match;
}

export function stepMatchSimulation(match, controls, dt, rng, audio = null) {
  match.elapsedRealSeconds += dt;
  for (const p of match.players) {
    if (p.kickAnim > 0) p.kickAnim = Math.max(0, p.kickAnim - dt);
    if (p.tackleAnim > 0) p.tackleAnim = Math.max(0, p.tackleAnim - dt);
    if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    if (match.phase === 'goal_celebration' || match.phase === 'fulltime') p.celebratePhase += dt * 7.5;
  }
  if (match.triggeredRunTimer > 0 && (match.triggeredRunTimer = Math.max(0, match.triggeredRunTimer - dt)) === 0) match.triggeredRunId = null;
  if (match.eventToast && (match.eventToast.timer -= dt) <= 0) match.eventToast = null;
  if (match.lastPowerDisplay && (match.lastPowerDisplay.timer -= dt) <= 0) match.lastPowerDisplay = null;
  if (match.phase === 'paused') return;

  if (match.phase !== 'playing') {
    stepNonPlayingPhase(match, dt, rng, audio);
    return;
  }

  const prev = match.clockMinutes;
  match.clockMinutes = Math.min(MATCH_CLOCK.fullMatchMinutes, match.clockMinutes + dt * MATCH_CLOCK.matchMinutesPerRealSecond);
  if (match.half === 1 && prev < MATCH_CLOCK.halfMatchMinutes && match.clockMinutes >= MATCH_CLOCK.halfMatchMinutes) {
    match.clockMinutes = MATCH_CLOCK.halfMatchMinutes; match.phase = 'halftime'; match.phaseTimer = MATCH_CLOCK.halftimeBannerSeconds;
    if (audio) audio.playRefereeWhistle('halftime');
    recordMatchEvent(match, 'half', 'HALF TIME — 45:00', 'home');
    return;
  }
  if (match.clockMinutes >= MATCH_CLOCK.fullMatchMinutes) { finishMatchFullTime(match, audio, rng); return; }

  const owner = getById(match, match.ball.ownerId);
  const passInFlight = !owner && match.ball.lastTouchTeam === 'home' && match.ball.passTargetId !== null;
  if (!passInFlight && (!owner || owner.team === 'away')) {
    const active = getById(match, match.controlledId);
    if (active && Math.hypot(active.x - match.ball.x, active.y - match.ball.y) > 22) switchDefender(match);
  }

  updateControlledPlayer(match, controls, dt, rng, audio);
  stepTeamAI(match, dt, rng, audio);
  separatePlayers(match.players);
  updateBallOwnership(match, dt, audio);

  const ev = stepBallPhysics(match.ball, dt, match.crowd.nets, true);
  if (ev.postHit) {
    if (audio) audio.playPostClang();
    triggerNearMissReaction(match.crowd, match.ball.lastTouchTeam ?? 'home', 1.0);
    match.camera.shake = 0.55; recordMatchEvent(match, 'post', 'OFF THE WOODWORK!', match.ball.lastTouchTeam ?? 'home');
  }
  if (ev.netHit && audio) audio.playNetRipple();
  if (ev.goal) { handleGoalScored(match, ev.goal, rng, audio); return; }
  if (ev.outOfBounds) {
    const o = ev.outOfBounds;
    triggerSetPieceRestart(match, o.kind, o.team ?? (match.ball.lastTouchTeam === 'home' ? 'away' : 'home'), o.x, o.y);
    return;
  }
  stepCrowdAtmosphere(match.crowd, match, dt, rng);
  updateBroadcastCamera(match, dt);
}

export function placeKickoffPositions(match, kickoffTeam) {
  for (const team of ['home', 'away']) {
    const form = FORMATIONS[team === 'home' ? match.homeFormation : match.awayFormation] ?? FORMATIONS['2-3-1'];
    const dir = team === 'home' ? 1 : -1;
    match.players.filter((p) => p.team === team).forEach((p, idx) => {
      const slot = form.slots[idx] ?? form.slots[form.slots.length - 1];
      let x = slot.ax * dir * (PITCH_DIMENSIONS.halfLength - 9);
      let y = slot.ay * (PITCH_DIMENSIONS.halfWidth - 6);
      x = dir > 0 ? Math.min(-3.5, x) : Math.max(3.5, x);
      if (p.role === 'ST') { x = -dir * (team === kickoffTeam ? 1.4 : 11.2); y = 0; }
      else if (p.role === 'GK') { x = -dir * (PITCH_DIMENSIONS.halfLength - 3.6); y = 0; }
      Object.assign(p, { x, y, vx: 0, vy: 0, facing: dir > 0 ? 0 : Math.PI, diveTimer: 0, kickAnim: 0, tackleAnim: 0, makingRun: false });
    });
  }
  resetBallAt(match.ball, 0, 0);
  const st = match.players.find((p) => p.team === kickoffTeam && p.role === 'ST');
  if (st) Object.assign(match.ball, { ownerId: st.id, lastTouchTeam: kickoffTeam, lastTouchPlayerId: st.id, lastTouchName: st.name, kind: 'dribble' });
  match.controlledId = 'home-9'; match.chargeKind = null; match.chargeTime = 0; match.chargeRatio = 0;
  match.pressTrap = null; match.passChain = { team: kickoffTeam, count: 0 };
}

export function triggerSetPieceRestart(match, kind, team, spotX, spotY) {
  match.phase = 'set_piece'; match.phaseTimer = MATCH_CLOCK.setPieceDelaySeconds;
  match.pendingRestart = { kind, team, x: spotX, y: spotY }; match.pressTrap = null;
  resetBallAt(match.ball, spotX, spotY);
  recordMatchEvent(match, 'restart', `${kind === 'corner' ? 'CORNER KICK' : kind === 'goal_kick' ? 'GOAL KICK' : 'THROW-IN'} · ${CLUBS[team].name}`, team);
}

export function recordMatchEvent(match, type, text, team = 'home') {
  match.eventToast = { type, text, team, timer: 2.75, maxTimer: 2.75 };
}

export function finishMatchFullTime(match, audio, rng = null) {
  match.phase = 'fulltime'; match.clockMinutes = MATCH_CLOCK.fullMatchMinutes; match.half = 2;
  match.chargeKind = null; match.chargeTime = 0; match.chargeRatio = 0; match.pressTrap = null;
  Object.assign(match.camera, { targetFocusX: 0, targetFocusY: 0, targetZoom: 1.0 });
  if (match.score.home >= match.score.away) {
    triggerGoalLineEruption(match.crowd, 'home', 'west', 0, 1.5, rng);
    match.crowd.nets.west.impactTimer = 0;
    match.crowd.nets.west.displacements.fill(0);
    match.crowd.nets.west.velocities.fill(0);
  }
  if (audio) audio.playRefereeWhistle('fulltime');
}

// --- Internal match phase, control, collision & camera helpers ---
const getById = (m, id) => m.players.find((p) => p.id === id) ?? null;

function buildSquad(club, formationKey) {
  const form = FORMATIONS[formationKey] ?? FORMATIONS['2-3-1'];
  const dir = club.id === 'home' ? 1 : -1;
  return club.roster.map((m, i) => {
    const s = form.slots[i] ?? form.slots[form.slots.length - 1];
    const x = s.ax * dir * (PITCH_DIMENSIONS.halfLength - 8.5) * (s.role === 'GK' ? 1 : 0.72);
    const y = s.ay * (PITCH_DIMENSIONS.halfWidth - 6);
    return {
      ...m, id: `${club.id}-${m.number}`, team: club.id, x, y, vx: 0, vy: 0, anchorX: x, anchorY: y,
      facing: dir > 0 ? 0 : Math.PI, stamina: STAMINA_RULES.max, fatigueFlash: 0, isSprinting: false,
      makingRun: false, runTargetX: x, runTargetY: y, pressRole: null, markTargetId: null,
      stridePhase: i * 0.9, kickAnim: 0, tackleAnim: 0, tackleCooldown: 0,
      diveTimer: 0, diveDuration: 0.78, diveDir: 0, holdTimer: 0, aiDecisionTimer: 0.4 + i * 0.08, celebratePhase: 0,
    };
  });
}

function stepNonPlayingPhase(match, dt, rng, audio) {
  if (match.phase === 'goal_celebration') stepBallPhysics(match.ball, dt, match.crowd.nets, false);
  stepCrowdAtmosphere(match.crowd, match, dt, rng);
  updateBroadcastCamera(match, dt);
  if (match.phase === 'kickoff_menu' || match.phase === 'fulltime') return;
  match.phaseTimer -= dt;
  if (match.phaseTimer > 0) return;

  if (match.phase === 'halftime') {
    match.half = 2; placeKickoffPositions(match, 'away'); match.phase = 'playing';
    if (audio) audio.playRefereeWhistle('kickoff');
    recordMatchEvent(match, 'half', 'SECOND HALF KICKOFF', 'home');
  } else if (match.phase === 'goal_celebration') {
    const conceded = match.goalBanner?.scoringTeam === 'home' ? 'away' : 'home';
    match.goalBanner = null; placeKickoffPositions(match, conceded); match.phase = 'playing';
    if (audio) audio.playRefereeWhistle('kickoff');
  } else if (match.phase === 'set_piece' && match.pendingRestart) {
    const { team, x, y, kind } = match.pendingRestart;
    const taker = match.players.filter((p) => p.team === team && (kind === 'goal_kick' ? p.role === 'GK' : p.role !== 'GK'))
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (taker) {
      taker.x = clamp(x - (team === 'home' ? 1.2 : -1.2), -PITCH_DIMENSIONS.halfLength + 1.5, PITCH_DIMENSIONS.halfLength - 1.5);
      taker.y = clamp(y, -PITCH_DIMENSIONS.halfWidth + 1.2, PITCH_DIMENSIONS.halfWidth - 1.2);
      Object.assign(match.ball, { ownerId: taker.id, lastTouchTeam: team, lastTouchPlayerId: taker.id, lastTouchName: taker.name, kind: 'dribble' });
      if (team === 'home' && taker.role !== 'GK') match.controlledId = taker.id;
    }
    match.pendingRestart = null; match.phase = 'playing';
    if (audio) audio.playRefereeWhistle('restart');
  }
}

function handleGoalScored(match, goal, rng, audio) {
  const { scoringTeam, goalSide, impactY, impactZ } = goal;
  match.score[scoringTeam] += 1;
  const sc = getById(match, match.ball.lastTouchPlayerId) ?? match.players.find((p) => p.team === scoringTeam && p.role === 'ST');
  const minute = clamp(Math.ceil(match.clockMinutes), 1, 90);
  const shotStyle = match.ball.airPeakZ > 1.75 ? 'RISING TOP CORNER' : Math.abs(match.ball.spin) > 1.4 ? 'CURLED FINISH' : 'CLINICAL STRIKE';
  const evt = { team: scoringTeam, minute, scorerName: sc?.name ?? 'Striker', scorerNumber: sc?.number ?? 9, shotStyle };
  match.goalEvents.push(evt);
  match.goalBanner = { scoringTeam, goalSide, ...evt };
  match.phase = 'goal_celebration'; match.phaseTimer = MATCH_CLOCK.goalCelebrationSeconds; match.camera.shake = 0.82;
  triggerGoalLineEruption(match.crowd, scoringTeam, goalSide, impactY, impactZ, rng);
  if (audio) { audio.playNetRipple(); audio.playCrowdGoalRoar(scoringTeam === 'home'); }
}

function switchDefender(match, excludeId = null) {
  let best = null; let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== 'home' || p.role === 'GK' || p.id === excludeId) continue;
    const d = Math.hypot(p.x - match.ball.x, p.y - match.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) match.controlledId = best.id;
}

function updateControlledPlayer(match, c, dt, rng, audio) {
  const p = getById(match, match.controlledId) ?? match.players.find((pl) => pl.team === 'home' && pl.role !== 'GK');
  if (!p) return;
  const { ball } = match; const hasBall = ball.ownerId === p.id;
  const home = match.players.filter((pl) => pl.team === 'home');
  const away = match.players.filter((pl) => pl.team === 'away');
  const tactic = TACTIC_MODES[match.homeTactic] ?? TACTIC_MODES.balanced;

  if (c.tacticChoice) { match.homeTactic = c.tacticChoice; recordMatchEvent(match, 'tactic', `TACTIC: ${TACTIC_MODES[c.tacticChoice].label}`, 'home'); }
  if (c.toggleOverlay) match.tacticalOverlay = !match.tacticalOverlay;
  if (c.toggleCamera) match.wideCameraLocked = !match.wideCameraLocked;
  if (c.switchOrRun) {
    if (hasBall) {
      const runner = home.filter((m) => m.id !== p.id && m.role !== 'GK')
        .sort((a, b) => ((b.x - p.x) + (['ST', 'LW', 'RW'].includes(b.role) ? 14 : 0) + b.stamina * 0.1) - ((a.x - p.x) + (['ST', 'LW', 'RW'].includes(a.role) ? 14 : 0) + a.stamina * 0.1))[0];
      if (runner) { match.triggeredRunId = runner.id; match.triggeredRunTimer = 2.6; recordMatchEvent(match, 'run', `OVERLAP RUN — #${runner.number} ${runner.name.toUpperCase()}`, 'home'); }
    } else switchDefender(match, p.id);
  }
  match.secondManPressActive = !hasBall && Boolean(c.secondPress);

  const mag = Math.hypot(c.moveX, c.moveY);
  const sprinting = Boolean(c.sprint) && mag > 0.15 && p.stamina > STAMINA_RULES.exhaustedThreshold;
  const maxBase = PLAYER_PHYSICS.baseSpeed * p.pace * (hasBall ? PLAYER_PHYSICS.dribbleSpeedFactor : 1);
  const maxSpeed = maxBase * getStaminaSpeedScale(p.stamina, sprinting);
  if (mag > 0.08) {
    const b = Math.min(1, (PLAYER_PHYSICS.acceleration * dt / Math.max(1, maxSpeed)) * 2.5);
    p.vx += ((c.moveX / mag) * maxSpeed - p.vx) * b; p.vy += ((c.moveY / mag) * maxSpeed - p.vy) * b;
    p.facing = Math.atan2(p.vy, p.vx);
  } else { const d = Math.exp(-PLAYER_PHYSICS.friction * dt); p.vx *= d; p.vy *= d; }

  p.x = clamp(p.x + p.vx * dt, -PITCH_DIMENSIONS.halfLength - 0.8, PITCH_DIMENSIONS.halfLength + 0.8);
  p.y = clamp(p.y + p.vy * dt, -PITCH_DIMENSIONS.halfWidth - 0.8, PITCH_DIMENSIONS.halfWidth + 0.8);
  const spd = Math.hypot(p.vx, p.vy);
  p.stridePhase += spd * dt * 1.48; p.isSprinting = sprinting;
  updatePlayerStamina(p, dt, sprinting, !hasBall && c.secondPress, spd / maxBase, tactic.staminaFactor);

  match.aimWorldX = c.pointerActive ? c.aimX : p.x + Math.cos(p.facing) * 24;
  match.aimWorldY = c.pointerActive ? c.aimY : p.y + Math.sin(p.facing) * 24;
  match.passPreview = hasBall ? findBestPassTarget(p, home, away, match.aimWorldX, match.aimWorldY, Boolean(c.throughHeld)) : null;

  if (!hasBall) {
    match.chargeKind = null; match.chargeTime = 0; match.chargeRatio = 0;
    if (c.tackleTap && p.tackleCooldown <= 0) {
      p.tackleCooldown = PLAYER_PHYSICS.tackleCooldown; p.tackleAnim = 0.28;
      applyPressingExertion(p, STAMINA_RULES.tackleCost);
      p.vx = Math.cos(p.facing) * 12.5; p.vy = Math.sin(p.facing) * 12.5;
      const car = getById(match, ball.ownerId);
      if (car?.team === 'away' && Math.hypot(car.x - p.x, car.y - p.y) < PLAYER_PHYSICS.tackleRadius) {
        match.resolveStandingTackle(p, car); if (audio) audio.playKickSound('tackle', 0.7);
      }
    }
    return;
  }

  const act = c.shootHeld ? 'shot' : c.throughHeld ? 'through' : c.passHeld ? 'pass' : null;
  if (act) {
    if (match.chargeKind !== act) { match.chargeKind = act; match.chargeTime = 0; }
    const maxSec = act === 'shot' ? 0.82 : 0.52;
    match.chargeTime = Math.min(maxSec, match.chargeTime + dt);
    match.chargeRatio = clamp(match.chargeTime / maxSec, 0.14, 1.0);
  } else if (match.chargeKind) {
    const kind = match.chargeKind; const ch = Math.max(0.24, match.chargeRatio); const acc = getStaminaAccuracyFactor(p.stamina);
    p.kickAnim = 0.28; match.lastPowerDisplay = { kind, ratio: ch, timer: 1.4 };
    if (kind === 'shot') {
      const dx = match.aimWorldX - p.x; const dy = match.aimWorldY - p.y;
      const curl = mag > 0.15 ? Math.sin(Math.atan2(c.moveY || 1e-4, c.moveX || 1) - Math.atan2(dy, dx)) * 0.9 : (p.y > 3 ? -0.55 : p.y < -3 ? 0.55 : 0.2);
      kickRisingShot(ball, p, dx, dy, ch, curl, acc, rng);
      match.stats.home.shots += 1;
      if (dx > 0 && Math.abs(match.aimWorldY) < PITCH_DIMENSIONS.goalHalfWidth + 1.8) match.stats.home.shotsOnTarget += 1;
    } else {
      const prev = findBestPassTarget(p, home, away, match.aimWorldX, match.aimWorldY, kind === 'through');
      const tx = prev ? prev.targetX : match.aimWorldX; const ty = prev ? prev.targetY : match.aimWorldY;
      if (kind === 'through') kickThroughBall(ball, p, tx, ty, ch, acc, prev?.receiver.id ?? null, rng);
      else kickGroundPass(ball, p, tx, ty, ch, acc, prev?.receiver.id ?? null, rng);
      match.stats.home.passesAttempted += 1;
      if (prev) match.controlledId = prev.receiver.id;
    }
    if (audio) audio.playKickSound(kind, ch);
    match.chargeKind = null; match.chargeTime = 0; match.chargeRatio = 0;
  }
}

function updateBallOwnership(match, dt, audio) {
  const { ball, players } = match;
  if (ball.ownerId !== null) {
    const o = getById(match, ball.ownerId);
    if (o) {
      ball.x += (o.x + Math.cos(o.facing) * 1.05 - ball.x) * Math.min(1, dt * 22);
      ball.y += (o.y + Math.sin(o.facing) * 1.05 - ball.y) * Math.min(1, dt * 22);
      ball.vx = o.vx; ball.vy = o.vy; match.stats[o.team].possessionTicks += 1;
    } else ball.ownerId = null;
    return;
  }
  if (ball.pickupCooldown > 0 || ball.z > 1.95) return;
  let win = null; let bestD = PLAYER_PHYSICS.controlRadius;
  for (const p of players) {
    if (p.diveTimer > 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < (p.role === 'GK' ? PLAYER_PHYSICS.controlRadius * 1.18 : PLAYER_PHYSICS.controlRadius) && d < bestD && !(p.id === ball.lastTouchPlayerId && ball.trail.length < 7)) {
      bestD = d; win = p;
    }
  }
  if (!win) return;
  const completed = (ball.kind === 'pass' || ball.kind === 'through') && ball.lastTouchTeam === win.team && ball.lastTouchPlayerId !== win.id;
  const intercept = ball.lastTouchTeam && ball.lastTouchTeam !== win.team;
  Object.assign(ball, { ownerId: win.id, vx: win.vx, vy: win.vy, vz: 0, z: BALL_PHYSICS.radius, kind: 'dribble', passTargetId: null, lastTouchTeam: win.team, lastTouchPlayerId: win.id, lastTouchName: win.name });
  if (completed) {
    match.stats[win.team].passesCompleted += 1;
    match.passChain = match.passChain.team === win.team ? { team: win.team, count: match.passChain.count + 1 } : { team: win.team, count: 1 };
    if (win.team === 'home' && match.passChain.count >= 3) recordMatchEvent(match, 'pass', `FLUID MOVE · PASS CHAIN ×${match.passChain.count}`, 'home');
  } else if (intercept) {
    match.stats[win.team].pressRecoveries += 1; match.passChain = { team: win.team, count: 0 };
    if (win.team === 'home') recordMatchEvent(match, 'press', `INTERCEPTION — #${win.number} ${win.name.toUpperCase()}`, 'home');
    if (audio) audio.playKickSound('pass', 0.35);
  }
  if (win.team === 'home' && win.role !== 'GK') match.controlledId = win.id;
}

function separatePlayers(players) {
  const minD = PLAYER_PHYSICS.radius * 2.05;
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i]; const b = players[j]; const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minD) { const k = ((minD - d) * 0.5) / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
    }
  }
}

function updateBroadcastCamera(match, dt) {
  const { camera: cam, ball, phase } = match;
  if (phase === 'goal_celebration' && match.goalBanner) {
    cam.targetFocusX = (match.goalBanner.goalSide === 'east' ? 1 : -1) * 28; cam.targetFocusY = clamp(ball.y * 0.4, -10, 10); cam.targetZoom = 1.38;
  } else if (phase === 'fulltime' || phase === 'kickoff_menu') {
    cam.targetFocusX = 0; cam.targetFocusY = 0; cam.targetZoom = 1.0;
  } else if (!match.wideCameraLocked && ball.kind === 'shot' && Math.abs(ball.x) > 26 && Math.hypot(ball.vx, ball.vy) > 16) {
    cam.targetFocusX = clamp(ball.x * 0.5, -25, 25); cam.targetFocusY = clamp(ball.y * 0.24, -8, 8); cam.targetZoom = 1.22;
  } else {
    cam.targetFocusX = clamp(ball.x * 0.14, -7.2, 7.2); cam.targetFocusY = clamp(ball.y * 0.08, -2.5, 2.5); cam.targetZoom = 1.0;
  }
  const s = 1 - Math.exp(-dt * 4.4);
  cam.focusX += (cam.targetFocusX - cam.focusX) * s; cam.focusY += (cam.targetFocusY - cam.focusY) * s;
  cam.zoom += (cam.targetZoom - cam.zoom) * s; cam.shake = Math.max(0, cam.shake - dt * 2.8);
}

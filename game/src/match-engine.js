// Match state machine: 4 original clubs, 90:00 clock, interactive set pieces, slide tackles,
// aerial volleys/headers, instant goal replays, stats, Man of the Match, and rematch.
import { FORMATIONS, MATCH_CLOCK as MC, PITCH_DIMENSIONS as P, PLAYER_PHYSICS as PP, STAMINA_RULES as SR, TACTIC_MODES, getClubSpec, clamp } from './config.js';
import { createBall, kickGroundPass, kickLoftedCross, kickRisingShot, kickThroughBall, resetBallAt, stepBallPhysics } from './ball-physics.js';
import { executeSlidingTackle, executeStandingTackle, resolveAerialStrike, separatePlayers } from './player-physics.js';
import { createStadiumCrowd, spawnTurfBurst, stepCrowdAtmosphere, triggerGoalLineEruption, triggerNearMissReaction } from './crowd-sim.js';
import { getStaminaAccuracyFactor, getStaminaSpeedScale, updatePlayerStamina } from './stamina.js';
import { findBestPassTarget, stepTeamAI } from './tactics-ai.js';
import { createCameraDirector, cycleCameraMode, recordReplayFrame, skipGoalReplay, startGoalReplay, stepCameraDirector } from './camera-director.js';

const dist = Math.hypot;
const getById = (m, id) => m.players.find((p) => p.id === id) ?? null;
const mkStat = () => ({ possessionTicks: 1, shots: 0, shotsOnTarget: 0, passesAttempted: 0, passesCompleted: 0, pressRecoveries: 0, tacklesWon: 0 });

export function createMatchState(rng, opts = {}) {
  const hc = opts.homeClub ?? 'solaris'; const ac = opts.awayClub ?? 'borealis';
  const hf = opts.homeFormation ?? '2-3-1'; const af = opts.awayFormation ?? '2-3-1';
  const m = {
    phase: opts.startInMenu ? 'kickoff_menu' : 'playing', clockMinutes: 0, half: 1, elapsedRealSeconds: 0, hitStopTimer: 0,
    score: { home: 0, away: 0 }, homeClub: hc, awayClub: ac, stadiumTheme: opts.stadiumTheme ?? 'twilight',
    homeFormation: hf, awayFormation: af, homeTactic: opts.homeTactic ?? 'balanced', awayTactic: opts.awayTactic ?? 'balanced',
    players: [...buildSquad('home', hc, hf), ...buildSquad('away', ac, af)],
    ball: createBall(), crowd: createStadiumCrowd(rng), camera3d: createCameraDirector(), controlledId: 'home-9',
    secondManPressActive: false, secondPressPlayerId: null, triggeredRunId: null, triggeredRunTimer: 0,
    pressAssignments: new Map(), pressTrap: null, tacticalOverlay: true, aimWorldX: 16, aimWorldY: 0, passPreview: null,
    chargeKind: null, chargeTime: 0, chargeRatio: 0, lastPowerDisplay: null, goalBanner: null, eventToast: null,
    phaseTimer: 0, pendingRestart: null, passChain: { team: null, count: 0 }, goalEvents: [],
    stats: { home: mkStat(), away: mkStat() }, uiHitboxes: [], onGoalkeeperSave: null, resolveStandingTackle: null,
  };
  m.onGoalkeeperSave = (gk, act) => {
    triggerNearMissReaction(m.crowd, gk.team === 'home' ? 'away' : 'home', 0.85, rng);
    recordMatchEvent(m, 'save', `${act === 'parry' ? 'DIVING PARRY' : 'SAFE HANDS'} · ${gk.name.toUpperCase()}!`, gk.team);
  };
  m.resolveStandingTackle = (tk, vc, sl = false) => {
    tk.tackleAnim = 0.3; const dx = vc.x - tk.x; const dy = vc.y - tk.y; const l = dist(dx, dy) || 1;
    Object.assign(m.ball, { ownerId: tk.id, lastTouchTeam: tk.team, lastTouchPlayerId: tk.id, lastTouchName: tk.name, kind: 'dribble', pickupCooldown: 0.24 });
    vc.vx += (dx / l) * (sl ? 4.2 : 2.5); vc.vy += (dy / l) * (sl ? 4.2 : 2.5);
    m.stats[tk.team].pressRecoveries += 1; m.stats[tk.team].tacklesWon += 1; m.passChain = { team: tk.team, count: 0 };
    spawnTurfBurst(m.crowd, tk.x, tk.y, dx * 0.4, dy * 0.4, sl ? 16 : 9, rng);
    if (tk.team === 'home') { m.controlledId = tk.id; recordMatchEvent(m, 'press', `${sl ? 'SLIDE INTERCEPT' : 'PRESS RECOVERY'} · #${tk.number} ${tk.name.toUpperCase()}`, 'home'); }
  };
  placeKickoffPositions(m, 'home'); return m;
}

export function stepMatchSimulation(m, c, dt, rng, audio = null) {
  m.elapsedRealSeconds += dt;
  if (m.hitStopTimer > 0) { m.hitStopTimer = Math.max(0, m.hitStopTimer - dt); stepCameraDirector(m.camera3d, m, dt); return; }
  for (const p of m.players) {
    for (const k of ['kickAnim', 'tackleAnim', 'tackleCooldown', 'slideRecovery', 'jumpTimer']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    if (m.phase === 'goal_celebration' || m.phase === 'fulltime') p.celebratePhase += dt * 7.8;
  }
  if (m.triggeredRunTimer > 0 && (m.triggeredRunTimer = Math.max(0, m.triggeredRunTimer - dt)) === 0) m.triggeredRunId = null;
  if (m.eventToast && (m.eventToast.timer -= dt) <= 0) m.eventToast = null;
  if (m.lastPowerDisplay && (m.lastPowerDisplay.timer -= dt) <= 0) m.lastPowerDisplay = null;
  if (m.phase === 'paused') return;
  if (c.toggleCamera) recordMatchEvent(m, 'camera', `CAMERA · ${cycleCameraMode(m.camera3d).toUpperCase()}`, 'home');
  if (c.toggleOverlay) m.tacticalOverlay = !m.tacticalOverlay;

  if (m.phase !== 'playing') { stepNonPlaying(m, c, dt, rng, audio); audio?.updateCrowdAmbience(m.crowd.excitement, m.phase === 'goal_celebration'); return; }

  const prev = m.clockMinutes; m.clockMinutes = Math.min(MC.fullMatchMinutes, m.clockMinutes + dt * MC.matchMinutesPerRealSecond);
  if (m.half === 1 && prev < MC.halfMatchMinutes && m.clockMinutes >= MC.halfMatchMinutes) {
    m.clockMinutes = MC.halfMatchMinutes; m.phase = 'halftime'; m.phaseTimer = MC.halftimeBannerSeconds;
    audio?.playRefereeWhistle('halftime'); recordMatchEvent(m, 'half', 'HALF TIME — 45:00', 'home'); return;
  }
  if (m.clockMinutes >= MC.fullMatchMinutes) { finishMatchFullTime(m, audio, rng); return; }

  const ow = getById(m, m.ball.ownerId);
  if (!(!ow && m.ball.lastTouchTeam === 'home' && m.ball.passTargetId !== null) && (!ow || ow.team === 'away')) {
    const a = getById(m, m.controlledId); if (a && dist(a.x - m.ball.x, a.y - m.ball.y) > 22) switchDef(m);
  }
  updateControlled(m, c, dt, rng, audio); stepTeamAI(m, dt, rng, audio); checkSlideSteals(m, audio); separatePlayers(m.players); updateOwnership(m, dt, audio);
  const ev = stepBallPhysics(m.ball, dt, m.crowd.nets, true);
  if (ev.postHit) { audio?.playPostClang(); triggerNearMissReaction(m.crowd, m.ball.lastTouchTeam ?? 'home', 1, rng); m.camera3d.shake = 0.65; m.hitStopTimer = 0.032; recordMatchEvent(m, 'post', 'OFF THE WOODWORK!', m.ball.lastTouchTeam ?? 'home'); }
  if (ev.netHit) audio?.playNetRipple();
  recordReplayFrame(m.camera3d, m);
  if (ev.goal) { onGoal(m, ev.goal, rng, audio); return; }
  if (ev.outOfBounds) { const o = ev.outOfBounds; triggerSetPieceRestart(m, o.kind, o.team ?? (m.ball.lastTouchTeam === 'home' ? 'away' : 'home'), o.x, o.y); return; }
  stepCrowdAtmosphere(m.crowd, m, dt, rng); stepCameraDirector(m.camera3d, m, dt); audio?.updateCrowdAmbience(m.crowd.excitement, true);
}

export function placeKickoffPositions(m, koTeam) {
  for (const tm of ['home', 'away']) {
    const fm = FORMATIONS[tm === 'home' ? m.homeFormation : m.awayFormation] ?? FORMATIONS['2-3-1']; const d = tm === 'home' ? 1 : -1;
    m.players.filter((p) => p.team === tm).forEach((p, i) => {
      const sl = fm.slots[i] ?? fm.slots[fm.slots.length - 1];
      let x = d > 0 ? Math.min(-3.5, sl.ax * d * (P.halfLength - 9)) : Math.max(3.5, sl.ax * d * (P.halfLength - 9));
      let y = sl.ay * (P.halfWidth - 6);
      if (p.role === 'ST') { x = -d * (tm === koTeam ? 1.4 : 11.2); y = 0; } else if (p.role === 'GK') { x = -d * (P.halfLength - 3.4); y = 0; }
      Object.assign(p, { x, y, vx: 0, vy: 0, facing: d > 0 ? 0 : Math.PI, diveTimer: 0, kickAnim: 0, tackleAnim: 0, slideTimer: 0, slideRecovery: 0, jumpTimer: 0, makingRun: false });
    });
  }
  resetBallAt(m.ball, 0, 0);
  const st = m.players.find((p) => p.team === koTeam && p.role === 'ST');
  if (st) Object.assign(m.ball, { ownerId: st.id, lastTouchTeam: koTeam, lastTouchPlayerId: st.id, lastTouchName: st.name, kind: 'dribble' });
  m.controlledId = m.players.find((p) => p.team === 'home' && p.role === 'ST')?.id ?? 'home-9';
  m.chargeKind = null; m.chargeTime = m.chargeRatio = 0; m.pressTrap = null; m.passChain = { team: koTeam, count: 0 };
}

const nearTk = (m, tm, kind, x, y) => m.players.filter((p) => p.team === tm && (kind === 'goal_kick' ? p.role === 'GK' : p.role !== 'GK')).sort((a, b) => dist(a.x - x, a.y - y) - dist(b.x - x, b.y - y))[0];

export function triggerSetPieceRestart(m, kind, team, sx, sy) {
  const inter = team === 'home' && kind === 'corner';
  m.phase = 'set_piece'; m.phaseTimer = inter ? MC.setPieceMaxWait : MC.setPieceDelaySeconds;
  m.pendingRestart = { kind, team, x: sx, y: sy, interactive: inter }; m.pressTrap = null; resetBallAt(m.ball, sx, sy);
  const tk = nearTk(m, team, kind, sx, sy);
  if (tk) { tk.x = clamp(sx - (team === 'home' ? 1.1 : -1.1), -P.halfLength + 1.1, P.halfLength - 1.1); tk.y = clamp(sy, -P.halfWidth + 1, P.halfWidth - 1); tk.facing = Math.atan2(-sy, (team === 'home' ? 40 : -40) - sx); if (team === 'home' && tk.role !== 'GK') m.controlledId = tk.id; }
  recordMatchEvent(m, 'restart', `${kind === 'corner' ? 'CORNER KICK' : kind === 'goal_kick' ? 'GOAL KICK' : 'THROW-IN'} · ${getClubSpec(team === 'home' ? m.homeClub : m.awayClub).name}`, team);
}

export function recordMatchEvent(m, type, text, team = 'home') { m.eventToast = { type, text, team, timer: 2.8, maxTimer: 2.8 }; }

export function finishMatchFullTime(m, audio, rng = null) {
  m.phase = 'fulltime'; m.clockMinutes = MC.fullMatchMinutes; m.half = 2; m.chargeKind = null; m.chargeTime = m.chargeRatio = 0; m.pressTrap = null;
  skipGoalReplay(m.camera3d);
  if (m.score.home >= m.score.away) { triggerGoalLineEruption(m.crowd, 'home', 'west', 0, 1.5, rng, m); m.crowd.nets.west.impactTimer = 0; m.crowd.nets.west.displacements.fill(0); m.crowd.nets.west.velocities.fill(0); }
  audio?.playRefereeWhistle('fulltime');
}

function resumeKo(m, audio) {
  const co = m.goalBanner?.scoringTeam === 'home' ? 'away' : 'home'; m.goalBanner = null;
  placeKickoffPositions(m, co); m.phase = 'playing'; audio?.playRefereeWhistle('kickoff');
}

function buildSquad(side, cKey, fKey) {
  const fm = FORMATIONS[fKey] ?? FORMATIONS['2-3-1']; const d = side === 'home' ? 1 : -1;
  return getClubSpec(cKey).roster.map((m, i) => {
    const s = fm.slots[i] ?? fm.slots[fm.slots.length - 1];
    const x = s.ax * d * (P.halfLength - 8.5) * (s.role === 'GK' ? 1 : 0.72); const y = s.ay * (P.halfWidth - 6);
    return { ...m, id: `${side}-${m.number}`, team: side, clubKey: cKey, x, y, vx: 0, vy: 0, anchorX: x, anchorY: y, facing: d > 0 ? 0 : Math.PI, stamina: SR.max, fatigueFlash: 0, isSprinting: false, makingRun: false, runTargetX: x, runTargetY: y, pressRole: null, stridePhase: i * 0.9, kickAnim: 0, tackleAnim: 0, tackleCooldown: 0, slideTimer: 0, slideRecovery: 0, jumpTimer: 0, diveTimer: 0, diveDuration: 0.8, diveDir: 0, holdTimer: 0, aiDecisionTimer: 0.4 + i * 0.08, celebratePhase: 0 };
  });
}

function stepNonPlaying(m, c, dt, rng, audio) {
  if (m.phase === 'goal_celebration') stepBallPhysics(m.ball, dt, m.crowd.nets, false);
  stepCrowdAtmosphere(m.crowd, m, dt, rng); stepCameraDirector(m.camera3d, m, dt);
  if (m.phase === 'kickoff_menu' || m.phase === 'fulltime') return;
  if (m.phase === 'goal_replay') { if (c.confirmTap || c.uiClick || !m.camera3d.replayActive) { skipGoalReplay(m.camera3d); resumeKo(m, audio); } return; }
  if (m.phase === 'set_piece' && m.pendingRestart?.interactive) {
    m.aimWorldX = c.pointerActive ? c.aimX : P.halfLength - 11; m.aimWorldY = c.pointerActive ? c.aimY : 0;
    if (c.crossTap || c.passHeld || c.shootHeld || c.throughHeld || (m.phaseTimer -= dt) <= 0) {
      const tk = getById(m, m.controlledId) ?? m.players.find((p) => p.team === 'home' && p.role !== 'GK'); const st = m.players.find((p) => p.team === 'home' && p.role === 'ST');
      if (tk) { kickLoftedCross(m.ball, tk, clamp(m.aimWorldX, P.halfLength - 18, P.halfLength - 5), clamp(m.aimWorldY, -10, 10), 0.72, 0.96, st?.id ?? null, rng); tk.kickAnim = 0.3; m.stats.home.passesAttempted += 1; if (st) m.controlledId = st.id; audio?.playKickSound('cross', 0.78); }
      m.pendingRestart = null; m.phase = 'playing'; audio?.playRefereeWhistle('restart');
    }
    return;
  }
  if ((m.phaseTimer -= dt) > 0) return;
  if (m.phase === 'halftime') { m.half = 2; placeKickoffPositions(m, 'away'); m.phase = 'playing'; audio?.playRefereeWhistle('kickoff'); recordMatchEvent(m, 'half', 'SECOND HALF KICKOFF', 'home'); }
  else if (m.phase === 'goal_celebration') { if (startGoalReplay(m.camera3d, m.goalBanner?.goalSide ?? 'east')) m.phase = 'goal_replay'; else resumeKo(m, audio); }
  else if (m.phase === 'set_piece' && m.pendingRestart) {
    const { team, x, y, kind } = m.pendingRestart; const tk = nearTk(m, team, kind, x, y);
    if (tk) { Object.assign(m.ball, { ownerId: tk.id, lastTouchTeam: team, lastTouchPlayerId: tk.id, lastTouchName: tk.name, kind: 'dribble' }); if (team === 'home' && tk.role !== 'GK') m.controlledId = tk.id; }
    m.pendingRestart = null; m.phase = 'playing'; audio?.playRefereeWhistle('restart');
  }
}

function onGoal(m, g, rng, audio) {
  m.score[g.scoringTeam] += 1;
  const sc = getById(m, m.ball.lastTouchPlayerId) ?? m.players.find((p) => p.team === g.scoringTeam && p.role === 'ST');
  const kmh = clamp(m.ball.launchSpeedKmh || 96, 62, 128);
  const ev = { team: g.scoringTeam, minute: clamp(Math.ceil(m.clockMinutes), 1, 90), scorerName: sc?.name ?? 'Striker', scorerNumber: sc?.number ?? 9, shotStyle: `${m.ball.airPeakZ > 1.75 ? 'RISING TOP CORNER' : Math.abs(m.ball.spin) > 1.4 ? 'CURLED FINISH' : 'CLINICAL STRIKE'} · ${kmh} KM/H`, speedKmh: kmh };
  m.goalEvents.push(ev); m.goalBanner = { scoringTeam: g.scoringTeam, goalSide: g.goalSide, ...ev };
  m.phase = 'goal_celebration'; m.phaseTimer = MC.goalCelebrationSeconds; m.camera3d.shake = 0.85; m.hitStopTimer = 0.04;
  triggerGoalLineEruption(m.crowd, g.scoringTeam, g.goalSide, g.impactY, g.impactZ, rng, m);
  if (audio) { audio.playNetRipple(); audio.playCrowdGoalRoar(g.scoringTeam === 'home'); }
}

function switchDef(m, ex = null) {
  let b = null; let bd = Infinity;
  for (const p of m.players) { if (p.team !== 'home' || p.role === 'GK' || p.id === ex) continue; const d = Math.hypot(p.x - m.ball.x, p.y - m.ball.y); if (d < bd) { bd = d; b = p; } }
  if (b) m.controlledId = b.id;
}

function updateControlled(m, c, dt, rng, audio) {
  const p = getById(m, m.controlledId) ?? m.players.find((pl) => pl.team === 'home' && pl.role !== 'GK'); if (!p) return;
  const { ball } = m; const has = ball.ownerId === p.id;
  const home = m.players.filter((pl) => pl.team === 'home'); const away = m.players.filter((pl) => pl.team === 'away');
  const tac = TACTIC_MODES[m.homeTactic] ?? TACTIC_MODES.balanced;
  if (c.tacticChoice) { m.homeTactic = c.tacticChoice; recordMatchEvent(m, 'tactic', `TACTIC · ${TACTIC_MODES[c.tacticChoice].label}`, 'home'); }
  if (c.switchOrRun) {
    if (has) {
      const r = home.filter((x) => x.id !== p.id && x.role !== 'GK').sort((a, b) => ((b.x - p.x) + (['ST', 'LW', 'RW'].includes(b.role) ? 14 : 0) + b.stamina * 0.1) - ((a.x - p.x) + (['ST', 'LW', 'RW'].includes(a.role) ? 14 : 0) + a.stamina * 0.1))[0];
      if (r) { m.triggeredRunId = r.id; m.triggeredRunTimer = 2.8; recordMatchEvent(m, 'run', `1-2 OVERLAP · #${r.number} ${r.name.toUpperCase()}`, 'home'); }
    } else switchDef(m, p.id);
  }
  m.secondManPressActive = !has && Boolean(c.secondPress);
  if (p.slideTimer > 0) {
    p.slideTimer = Math.max(0, p.slideTimer - dt); const dg = Math.exp(-3.4 * dt); p.vx *= dg; p.vy *= dg;
    p.x = clamp(p.x + p.vx * dt, -P.halfLength - 0.8, P.halfLength + 0.8); p.y = clamp(p.y + p.vy * dt, -P.halfWidth - 0.8, P.halfWidth + 0.8);
    m.chargeKind = null; m.chargeTime = m.chargeRatio = 0; return;
  }
  const mag = Math.hypot(c.moveX, c.moveY); const jock = !has && Boolean(c.shootHeld);
  const spr = !jock && Boolean(c.sprint) && mag > 0.15 && p.stamina > SR.exhaustedThreshold && p.slideRecovery <= 0;
  const maxB = PP.baseSpeed * p.pace * (has ? PP.dribbleSpeedFactor : jock ? 0.78 : 1);
  const maxS = maxB * getStaminaSpeedScale(p.stamina, spr) * (p.slideRecovery > 0 ? 0.6 : 1);
  if (mag > 0.08) { const b = Math.min(1, (PP.acceleration * dt / Math.max(1, maxS)) * 2.5); p.vx += ((c.moveX / mag) * maxS - p.vx) * b; p.vy += ((c.moveY / mag) * maxS - p.vy) * b; p.facing = jock ? Math.atan2(ball.y - p.y, ball.x - p.x) : Math.atan2(p.vy, p.vx); }
  else { const d = Math.exp(-PP.friction * dt); p.vx *= d; p.vy *= d; if (jock) p.facing = Math.atan2(ball.y - p.y, ball.x - p.x); }
  p.x = clamp(p.x + p.vx * dt, -P.halfLength - 0.8, P.halfLength + 0.8); p.y = clamp(p.y + p.vy * dt, -P.halfWidth - 0.8, P.halfWidth + 0.8);
  const spd = Math.hypot(p.vx, p.vy); p.stridePhase += spd * dt * 1.48; p.isSprinting = spr;
  updatePlayerStamina(p, dt, spr, !has && (c.secondPress || jock), spd / maxB, tac.staminaFactor);
  m.aimWorldX = c.pointerActive ? c.aimX : p.x + Math.cos(p.facing) * 24; m.aimWorldY = c.pointerActive ? c.aimY : p.y + Math.sin(p.facing) * 24;
  m.passPreview = has ? findBestPassTarget(p, home, away, m.aimWorldX, m.aimWorldY, Boolean(c.throughHeld)) : null;

  if (!has) {
    m.chargeKind = null; m.chargeTime = m.chargeRatio = 0;
    if (c.shootHeld && ball.ownerId === null && ball.z >= 0.85 && resolveAerialStrike(m, p, m.aimWorldX, m.aimWorldY, 0.72, rng, audio)) return;
    if (c.slideTap) { executeSlidingTackle(m, p, rng, audio); return; }
    if (c.tackleTap) executeStandingTackle(m, p, audio);
    return;
  }
  const act = c.shootHeld ? 'shot' : c.crossHeld ? 'cross' : c.throughHeld ? 'through' : c.passHeld ? 'pass' : null;
  if (act) {
    if (m.chargeKind !== act) { m.chargeKind = act; m.chargeTime = 0; }
    const ms = act === 'shot' ? 0.82 : act === 'cross' ? 0.62 : 0.52;
    m.chargeTime = Math.min(ms, m.chargeTime + dt); m.chargeRatio = clamp(m.chargeTime / ms, 0.14, 1);
  } else if (m.chargeKind) {
    const k = m.chargeKind; const ch = Math.max(0.24, m.chargeRatio); const acc = getStaminaAccuracyFactor(p.stamina);
    p.kickAnim = 0.28; m.lastPowerDisplay = { kind: k, ratio: ch, timer: 1.45 };
    if (k === 'shot') {
      const dx = m.aimWorldX - p.x; const dy = m.aimWorldY - p.y;
      const cl = mag > 0.15 ? Math.sin(Math.atan2(c.moveY || 1e-4, c.moveX || 1) - Math.atan2(dy, dx)) * 0.9 : (p.y > 3 ? -0.55 : p.y < -3 ? 0.55 : 0.2);
      kickRisingShot(ball, p, dx, dy, ch, cl, acc, rng, false); m.stats.home.shots += 1;
      if (dx > 0 && Math.abs(m.aimWorldY) < P.goalHalfWidth + 1.8) m.stats.home.shotsOnTarget += 1;
      spawnTurfBurst(m.crowd, p.x, p.y, -dx * 0.08, -dy * 0.08, ch > 0.65 ? 14 : 7, rng); if (ch > 0.72) m.hitStopTimer = 0.028;
    } else {
      const pv = findBestPassTarget(p, home, away, m.aimWorldX, m.aimWorldY, k === 'through' || k === 'cross');
      const tx = pv ? pv.targetX : m.aimWorldX; const ty = pv ? pv.targetY : m.aimWorldY;
      if (k === 'cross') { kickLoftedCross(ball, p, tx, ty, ch, acc, pv?.receiver.id ?? null, rng); spawnTurfBurst(m.crowd, p.x, p.y, -(tx - p.x) * 0.06, -(ty - p.y) * 0.06, 8, rng); }
      else if (k === 'through') kickThroughBall(ball, p, tx, ty, ch, acc, pv?.receiver.id ?? null, rng);
      else kickGroundPass(ball, p, tx, ty, ch, acc, pv?.receiver.id ?? null, rng);
      m.stats.home.passesAttempted += 1; if (pv) m.controlledId = pv.receiver.id;
    }
    if (audio) audio.playKickSound(k, ch); m.chargeKind = null; m.chargeTime = m.chargeRatio = 0;
  }
}

function checkSlideSteals(m, audio) {
  const car = getById(m, m.ball.ownerId); if (!car) return;
  for (const p of m.players) if (p.slideTimer > 0 && p.team !== car.team && Math.hypot(p.x - car.x, p.y - car.y) < PP.slideRadius) { m.resolveStandingTackle(p, car, true); if (audio) audio.playKickSound('tackle', 0.85); break; }
}

function updateOwnership(m, dt, audio) {
  const { ball, players } = m;
  if (ball.ownerId !== null) {
    const o = getById(m, ball.ownerId);
    if (o) { ball.x += (o.x + Math.cos(o.facing) * 1.08 - ball.x) * Math.min(1, dt * 22); ball.y += (o.y + Math.sin(o.facing) * 1.08 - ball.y) * Math.min(1, dt * 22); ball.vx = o.vx; ball.vy = o.vy; m.stats[o.team].possessionTicks += 1; } else ball.ownerId = null;
    return;
  }
  if (ball.pickupCooldown > 0 || ball.z > 2) return;
  let win = null; let bd = PP.controlRadius;
  for (const p of players) { if (p.diveTimer > 0) continue; const d = Math.hypot(p.x - ball.x, p.y - ball.y); const r = p.slideTimer > 0 ? PP.slideRadius : p.id === ball.passTargetId ? PP.controlRadius * 1.28 : PP.controlRadius; if (d < r && d < bd) { bd = d; win = p; } }
  if (!win) return;
  const same = ball.lastTouchTeam === win.team;
  if (same && ['pass', 'through', 'cross'].includes(ball.kind) && ball.lastTouchPlayerId !== win.id) {
    m.stats[win.team].passesCompleted += 1;
    m.passChain = m.passChain.team === win.team ? { team: win.team, count: m.passChain.count + 1 } : { team: win.team, count: 1 };
    if (win.team === 'home' && m.passChain.count >= 3) recordMatchEvent(m, 'chain', `FLUID MOVE · PASS CHAIN ×${m.passChain.count}`, 'home');
  } else if (!same) {
    if (ball.lastTouchTeam) { m.stats[win.team].pressRecoveries += 1; if (win.team === 'home') recordMatchEvent(m, 'press', `PRESS INTERCEPT · #${win.number} ${win.name.toUpperCase()}`, 'home'); }
    m.passChain = { team: win.team, count: 0 };
  }
  Object.assign(ball, { ownerId: win.id, passTargetId: null, kind: 'dribble', lastTouchTeam: win.team, lastTouchPlayerId: win.id, lastTouchName: win.name, z: 0, vz: 0 });
  if (win.team === 'home' && win.role !== 'GK') m.controlledId = win.id;
  if (audio) audio.playKickSound('touch', 0.3);
}

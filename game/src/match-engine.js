// Match state machine: 90:00 clock, Pass-Chain Move Rhythm composure, set pieces, slide tackles,
// aerial volleys/headers, slow-mo goal replays, stats, Man of the Match, and rematch.
import { FORMATIONS, MATCH_CLOCK as MC, PITCH_DIMENSIONS as P, PLAYER_PHYSICS as PP, STAMINA_RULES as SR, TACTIC_MODES as TM, getClubSpec, clamp } from './match-rules.js';
import { createBall, kickGroundPass, kickLoftedCross, kickRisingShot, kickThroughBall, resetBallAt, stepBallPhysics } from './ball-physics.js';
import { executeSlidingTackle, executeStandingTackle, resolveAerialStrike, separatePlayers } from './player-physics.js';
import { createStadiumCrowd, spawnTurfBurst, stepCrowdAtmosphere, triggerGoalLineEruption, triggerNearMissReaction } from './crowd-sim.js';
import { getStaminaAccuracyFactor, getStaminaSpeedScale, updatePlayerStamina } from './stamina.js';
import { findBestPassTarget, stepTeamAI } from './tactics-ai.js';
import { createCameraDirector, cycleCameraMode, recordReplayFrame, skipGoalReplay, startGoalReplay, stepCameraDirector } from './camera-director.js';

export function createMatchState(rng, o = {}) {
  const hc = o.homeClub ?? 'solaris', ac = o.awayClub ?? 'borealis', hf = o.homeFormation ?? '2-3-1', af = o.awayFormation ?? '2-3-1';
  const m = {
    phase: o.startInMenu ? 'kickoff_menu' : 'playing', clockMinutes: 0, half: 1, elapsedRealSeconds: 0, hitStopTimer: 0, score: { home: 0, away: 0 },
    homeClub: hc, awayClub: ac, stadiumTheme: o.stadiumTheme ?? 'twilight', homeFormation: hf, awayFormation: af, homeTactic: o.homeTactic ?? 'balanced', awayTactic: o.awayTactic ?? 'balanced',
    players: [...createSquad('home', hc, hf), ...createSquad('away', ac, af)], ball: createBall(), crowd: createStadiumCrowd(rng), camera3d: createCameraDirector(),
    controlledId: 'home-9', secondManPressActive: false, secondPressPlayerId: null, triggeredRunId: null, triggeredRunTimer: 0, pressAssignments: new Map(), pressTrap: null, tacticalOverlay: true,
    aimWorldX: 16, aimWorldY: 0, passPreview: null, chargeKind: null, chargeTime: 0, chargeRatio: 0, lastPowerDisplay: null, goalBanner: null, eventToast: null, phaseTimer: 0, pendingRestart: null,
    passChain: { team: null, count: 0, rhythmBonus: 0 }, passChainTrail: [], lastPassOrigin: null, goalEvents: [], stats: { home: mkSt(), away: mkSt() }, uiHitboxes: [],
    onGoalkeeperSave: (gk, a) => { triggerNearMissReaction(m.crowd, gk.team === 'home' ? 'away' : 'home', 0.85, rng); recordMatchEvent(m, 'save', `${a === 'parry' ? 'DIVING PARRY' : 'SAFE HANDS'} · ${gk.name.toUpperCase()}!`, gk.team); },
    resolveStandingTackle: (tk, vc, sl = false) => {
      tk.tackleAnim = 0.3; const dx = vc.x - tk.x, dy = vc.y - tk.y, l = Math.hypot(dx, dy) || 1;
      setOwn(m.ball, tk); m.ball.pickupCooldown = 0.24; vc.vx += (dx / l) * (sl ? 4.2 : 2.5); vc.vy += (dy / l) * (sl ? 4.2 : 2.5);
      m.stats[tk.team].pressRecoveries++; m.stats[tk.team].tacklesWon++; clrCh(m, tk.team); spawnTurfBurst(m.crowd, tk.x, tk.y, dx * 0.4, dy * 0.4, sl ? 18 : 10, rng);
      if (tk.team === 'home') { m.controlledId = tk.id; recordMatchEvent(m, 'press', `${sl ? 'SLIDE INTERCEPT' : 'PRESS RECOVERY'} · #${tk.number} ${tk.name.toUpperCase()}`, 'home'); }
    },
  };
  placeKickoffPositions(m, 'home'); return m;
}

export function stepMatchSimulation(m, c, dt, rng, au = null) {
  m.elapsedRealSeconds += dt; const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  if (m.hitStopTimer > 0) { m.hitStopTimer = Math.max(0, m.hitStopTimer - dt); stepCameraDirector(m.camera3d, m, dt); return; }
  for (const p of m.players) { for (const k of ['kickAnim', 'tackleAnim', 'tackleCooldown', 'slideRecovery', 'jumpTimer']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt); if (m.phase === 'goal_celebration' || m.phase === 'fulltime') p.celebratePhase += dt * 7.8; }
  for (let i = m.passChainTrail.length - 1; i >= 0; i--) if ((m.passChainTrail[i].age += dt) > 7.5) m.passChainTrail.splice(i, 1);
  if (m.triggeredRunTimer > 0 && (m.triggeredRunTimer = Math.max(0, m.triggeredRunTimer - dt)) === 0) m.triggeredRunId = null;
  if (m.eventToast && (m.eventToast.timer -= dt) <= 0) m.eventToast = null;
  if (m.lastPowerDisplay && (m.lastPowerDisplay.timer -= dt) <= 0) m.lastPowerDisplay = null;
  if (m.phase === 'paused') return;
  if (c.toggleCamera) recordMatchEvent(m, 'camera', `CAMERA · ${cycleCameraMode(m.camera3d).toUpperCase()}`, 'home');
  if (c.toggleOverlay) m.tacticalOverlay = !m.tacticalOverlay;
  if (m.phase !== 'playing') { stepNonPlay(m, c, dt, rng, au); au?.updateCrowdAmbience(m.crowd.excitement, m.phase === 'goal_celebration'); return; }
  const pr = m.clockMinutes; m.clockMinutes = Math.min(MC.fullMatchMinutes, pr + dt * MC.matchMinutesPerRealSecond);
  if (m.half === 1 && pr < MC.halfMatchMinutes && m.clockMinutes >= MC.halfMatchMinutes) { m.clockMinutes = MC.halfMatchMinutes; m.phase = 'halftime'; m.phaseTimer = MC.halftimeBannerSeconds; au?.playRefereeWhistle('halftime'); recordMatchEvent(m, 'half', 'HALF TIME — 45:00', 'home'); return; }
  if (m.clockMinutes >= MC.fullMatchMinutes) { finishMatchFullTime(m, au, rng); return; }
  const ow = findPlayerById(m, m.ball.ownerId);
  if (!(!ow && m.ball.lastTouchTeam === 'home' && m.ball.passTargetId) && (!ow || ow.team === 'away')) { const a = findPlayerById(m, m.controlledId); if (a && dist(a, m.ball) > 22) switchDefender(m); }
  updateControlledPlayer(m, c, dt, rng, au); stepTeamAI(m, dt, rng, au);
  const car = findPlayerById(m, m.ball.ownerId); if (car) for (const p of m.players) if (p.slideTimer > 0 && p.team !== car.team && dist(p, car) < PP.slideRadius) { m.resolveStandingTackle(p, car, true); au?.playKickSound('tackle', 0.85); break; }
  separatePlayers(m.players); updateBallOwnership(m, dt, au);
  const ev = stepBallPhysics(m.ball, dt, m.crowd.nets, true);
  if (ev.postHit) { au?.playPostClang(); triggerNearMissReaction(m.crowd, m.ball.lastTouchTeam ?? 'home', 1, rng); m.camera3d.shake = 0.65; m.hitStopTimer = 0.032; recordMatchEvent(m, 'post', 'OFF THE WOODWORK!', m.ball.lastTouchTeam ?? 'home'); }
  if (ev.netHit) au?.playNetRipple();
  recordReplayFrame(m.camera3d, m);
  if (ev.goal) { onGoal(m, ev.goal, rng, au); return; }
  if (ev.outOfBounds) { const o = ev.outOfBounds; triggerSetPieceRestart(m, o.kind, o.team ?? (m.ball.lastTouchTeam === 'home' ? 'away' : 'home'), o.x, o.y); return; }
  stepCrowdAtmosphere(m.crowd, m, dt, rng); stepCameraDirector(m.camera3d, m, dt); au?.updateCrowdAmbience(m.crowd.excitement, true);
}

export function recordPassChainLink(m, tm, fx, fy, tx, ty) {
  const ct = m.passChain.team === tm ? m.passChain.count + 1 : 1, rb = clamp(Math.max(0, ct - 1) * 0.06, 0, 0.18);
  m.passChain = { team: tm, count: ct, rhythmBonus: rb };
  if (tm === 'home') {
    m.passChainTrail.push({ fromX: fx, fromY: fy, toX: tx, toY: ty, age: 0 }); if (m.passChainTrail.length > 4) m.passChainTrail.shift();
    if (ct >= 2) { for (const p of m.players) if (p.team === 'home' && p.role !== 'GK') p.stamina = Math.min(SR.max, p.stamina + 2.5); recordMatchEvent(m, 'chain', `PASS CHAIN ×${ct} · +${Math.round(rb * 100)}% COMPOSURE`, 'home'); }
  } else m.passChainTrail = [];
}

export function placeKickoffPositions(m, ko) {
  for (const tm of ['home', 'away']) {
    const fm = FORMATIONS[tm === 'home' ? m.homeFormation : m.awayFormation] ?? FORMATIONS['2-3-1'], d = tm === 'home' ? 1 : -1;
    m.players.filter((p) => p.team === tm).forEach((p, i) => {
      const sl = fm.slots[i] ?? fm.slots[fm.slots.length - 1];
      let x = d > 0 ? Math.min(-3.5, sl.ax * d * (P.halfLength - 9)) : Math.max(3.5, sl.ax * d * (P.halfLength - 9)), y = sl.ay * (P.halfWidth - 6);
      if (p.role === 'ST') { x = -d * (tm === ko ? 1.4 : 11.2); y = 0; } else if (p.role === 'GK') { x = -d * (P.halfLength - 3.4); y = 0; }
      Object.assign(p, { x, y, vx: 0, vy: 0, facing: d > 0 ? 0 : Math.PI, diveTimer: 0, kickAnim: 0, tackleAnim: 0, slideTimer: 0, slideRecovery: 0, jumpTimer: 0, makingRun: false });
    });
  }
  resetBallAt(m.ball, 0, 0); const st = m.players.find((p) => p.team === ko && p.role === 'ST'); if (st) setOwn(m.ball, st);
  m.controlledId = m.players.find((p) => p.team === 'home' && p.role === 'ST')?.id ?? 'home-9'; clrChg(m); m.pressTrap = null; clrCh(m, ko);
}

export function triggerSetPieceRestart(m, k, tm, sx, sy) {
  const iv = tm === 'home' && k === 'corner'; m.phase = 'set_piece'; m.phaseTimer = iv ? MC.setPieceMaxWait : MC.setPieceDelaySeconds;
  m.pendingRestart = { kind: k, team: tm, x: sx, y: sy, interactive: iv }; m.pressTrap = null; m.passChainTrail = []; resetBallAt(m.ball, sx, sy);
  const tk = nearTk(m, tm, k, sx, sy);
  if (tk) { tk.x = clamp(sx - (tm === 'home' ? 1.1 : -1.1), -P.halfLength + 1.1, P.halfLength - 1.1); tk.y = clamp(sy, -P.halfWidth + 1, P.halfWidth - 1); tk.facing = Math.atan2(-sy, (tm === 'home' ? 40 : -40) - sx); if (tm === 'home' && tk.role !== 'GK') m.controlledId = tk.id; }
  recordMatchEvent(m, 'restart', `${k === 'corner' ? 'CORNER KICK' : k === 'goal_kick' ? 'GOAL KICK' : 'THROW-IN'} · ${getClubSpec(tm === 'home' ? m.homeClub : m.awayClub).name}`, tm);
}

export function recordMatchEvent(m, type, text, team = 'home') { m.eventToast = { type, text, team, timer: 2.8, maxTimer: 2.8 }; }

export function finishMatchFullTime(m, au, rng = null) {
  m.phase = 'fulltime'; m.clockMinutes = MC.fullMatchMinutes; m.half = 2; clrChg(m); m.pressTrap = null; m.passChainTrail = [];
  skipGoalReplay(m.camera3d); const dr = m.score.home === m.score.away, wt = m.score.home > m.score.away ? 'home' : 'away';
  const clr = { vx: 0, vy: 0, diveTimer: 0, slideTimer: 0, slideRecovery: 0, kickAnim: 0, tackleAnim: 0, jumpTimer: 0, makingRun: false, isSprinting: false };
  const spots = [[-11.4, -2.4, 1.2, 1], [-8.2, -5.4, 1.3, 1.4], [-7.2, 3.8, 1.1, 2.1], [2.2, -5, 1.6, 1.2], [-5.4, -2.2, 1.4, 1.6], [3.4, 2.2, 1.7, 2.4], [-1.8, 4.4, 1.5, 0.9]];
  let wi = 0, li = 0;
  for (const p of m.players) {
    if (!dr && p.team === wt) { const [x, y, f, cp] = spots[wi++] ?? [-2.5, 5, 1.4, 1]; Object.assign(p, clr, { x, y, facing: f, celebratePhase: cp }); }
    else { const i = dr ? (p.team === 'home' ? wi++ : li++) : li++; Object.assign(p, clr, { x: dr ? (p.team === 'home' ? -1 : 1) * (4 + i * 2.2) : -20 - i * 2.4, y: -10 + i * 3.4, facing: 1.5, celebratePhase: 0 }); }
  }
  resetBallAt(m.ball, -26, -16, 0); Object.assign(m.camera3d, { posX: -12.5, posY: 9.8, posZ: 32, lookX: 6, lookY: 3.6, lookZ: -6.5, fov: 40, shake: 0 });
  if (!dr) {
    const pal = [...getClubSpec(wt === 'home' ? m.homeClub : m.awayClub).crowdBias, '#FFFFFF'], R = (a, b) => (rng ? rng.range(a, b) : (a + b) / 2);
    for (const s of ['west', 'east']) { triggerGoalLineEruption(m.crowd, wt, s, 0, 1.5, rng, m); m.crowd.nets[s].impactTimer = 0; m.crowd.nets[s].displacements.fill(0); m.crowd.nets[s].velocities.fill(0); }
    for (let i = 0; i < 120; i++) m.crowd.confetti.push({ x: R(-14, 8), y: R(-10, 10), z: R(6, 18), vx: R(-1.2, 1.2), vy: R(-1.2, 1.2), vz: R(0.4, 2.4), rot: R(0, 6.28), spin: R(-6, 6), scale: R(0.7, 1.2), color: pal[i % pal.length], life: R(2.6, 3.8) });
    for (const px of [-9.5, 4.5]) for (let k = 0; k < 20; k++) m.crowd.pyro.push({ x: px + R(-0.6, 0.6), y: -6.5 + R(-0.5, 0.5), z: 0.9 + R(0, 0.5), vx: R(-1.4, 1.4), vy: R(-1.2, 1.2), vz: R(5.5, 13), scale: R(0.5, 0.95), color: ['#FFF7D6', '#FDE047', '#FB923C'][k % 3], life: R(0.6, 1.2), maxLife: 1.2 });
    if (m.crowd.confetti.length > 320) m.crowd.confetti.splice(0, m.crowd.confetti.length - 320);
  }
  au?.playRefereeWhistle('fulltime');
}

function findPlayerById(m, id) { return m.players.find((p) => p.id === id) ?? null; }
function setOwn(b, p) { Object.assign(b, { ownerId: p.id, passTargetId: null, kind: 'dribble', lastTouchTeam: p.team, lastTouchPlayerId: p.id, lastTouchName: p.name }); }
function clrCh(m, tm) { m.passChain = { team: tm, count: 0, rhythmBonus: 0 }; m.passChainTrail = []; m.lastPassOrigin = null; }
function clrChg(m) { m.chargeKind = null; m.chargeTime = m.chargeRatio = 0; }
function clPos(p, dt) { p.x = clamp(p.x + p.vx * dt, -P.halfLength - 0.8, P.halfLength + 0.8); p.y = clamp(p.y + p.vy * dt, -P.halfWidth - 0.8, P.halfWidth + 0.8); }
function mkSt() { return { possessionTicks: 1, shots: 0, shotsOnTarget: 0, passesAttempted: 0, passesCompleted: 0, pressRecoveries: 0, tacklesWon: 0 }; }
function nearTk(m, tm, k, x, y) { return m.players.filter((p) => p.team === tm && (k === 'goal_kick' ? p.role === 'GK' : p.role !== 'GK')).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; }
function resKo(m, a) { const co = m.goalBanner?.scoringTeam === 'home' ? 'away' : 'home'; m.goalBanner = null; placeKickoffPositions(m, co); m.phase = 'playing'; a?.playRefereeWhistle('kickoff'); }

function createSquad(sd, ck, fk) {
  const fm = FORMATIONS[fk] ?? FORMATIONS['2-3-1'], d = sd === 'home' ? 1 : -1;
  return getClubSpec(ck).roster.map((m, i) => {
    const s = fm.slots[i] ?? fm.slots[fm.slots.length - 1], x = s.ax * d * (P.halfLength - 8.5) * (s.role === 'GK' ? 1 : 0.72), y = s.ay * (P.halfWidth - 6);
    return { ...m, id: `${sd}-${m.number}`, team: sd, clubKey: ck, x, y, vx: 0, vy: 0, anchorX: x, anchorY: y, facing: d > 0 ? 0 : Math.PI, stamina: SR.max, fatigueFlash: 0, isSprinting: false, makingRun: false, runTargetX: x, runTargetY: y, pressRole: null, stridePhase: i * 0.9, kickAnim: 0, tackleAnim: 0, tackleCooldown: 0, slideTimer: 0, slideRecovery: 0, jumpTimer: 0, diveTimer: 0, diveDuration: 0.8, diveDir: 0, holdTimer: 0, aiDecisionTimer: 0.4 + i * 0.08, celebratePhase: 0 };
  });
}

function stepNonPlay(m, c, dt, rng, au) {
  if (m.phase === 'goal_celebration') stepBallPhysics(m.ball, dt, m.crowd.nets, false);
  stepCrowdAtmosphere(m.crowd, m, dt, rng); stepCameraDirector(m.camera3d, m, dt);
  if (m.phase === 'kickoff_menu' || m.phase === 'fulltime') return;
  if (m.phase === 'goal_replay') { if (c.confirmTap || c.uiClick || !m.camera3d.replayActive) { skipGoalReplay(m.camera3d); resKo(m, au); } return; }
  if (m.phase === 'set_piece' && m.pendingRestart?.interactive) {
    m.aimWorldX = c.pointerActive ? c.aimX : P.halfLength - 11; m.aimWorldY = c.pointerActive ? c.aimY : 0;
    if (c.crossTap || c.passHeld || c.shootHeld || c.throughHeld || (m.phaseTimer -= dt) <= 0) {
      const tk = findPlayerById(m, m.controlledId) ?? m.players.find((p) => p.team === 'home' && p.role !== 'GK'), st = m.players.find((p) => p.team === 'home' && p.role === 'ST');
      if (tk) { m.lastPassOrigin = { x: tk.x, y: tk.y }; kickLoftedCross(m.ball, tk, clamp(m.aimWorldX, P.halfLength - 18, P.halfLength - 5), clamp(m.aimWorldY, -10, 10), 0.72, 0.96, st?.id ?? null, rng); tk.kickAnim = 0.3; m.stats.home.passesAttempted++; if (st) m.controlledId = st.id; au?.playKickSound('cross', 0.78); }
      m.pendingRestart = null; m.phase = 'playing'; au?.playRefereeWhistle('restart');
    }
    return;
  }
  if ((m.phaseTimer -= dt) > 0) return;
  if (m.phase === 'halftime') { m.half = 2; placeKickoffPositions(m, 'away'); m.phase = 'playing'; au?.playRefereeWhistle('kickoff'); recordMatchEvent(m, 'half', 'SECOND HALF KICKOFF', 'home'); }
  else if (m.phase === 'goal_celebration') { if (startGoalReplay(m.camera3d, m.goalBanner?.goalSide ?? 'east')) m.phase = 'goal_replay'; else resKo(m, au); }
  else if (m.phase === 'set_piece' && m.pendingRestart) {
    const { team, x, y, kind } = m.pendingRestart, tk = nearTk(m, team, kind, x, y);
    if (tk) { setOwn(m.ball, tk); if (team === 'home' && tk.role !== 'GK') m.controlledId = tk.id; }
    m.pendingRestart = null; m.phase = 'playing'; au?.playRefereeWhistle('restart');
  }
}

function onGoal(m, g, rng, au) {
  m.score[g.scoringTeam]++; const sc = findPlayerById(m, m.ball.lastTouchPlayerId) ?? m.players.find((p) => p.team === g.scoringTeam && p.role === 'ST'), kmh = clamp(m.ball.launchSpeedKmh || 98, 64, 128);
  const ev = { team: g.scoringTeam, minute: clamp(Math.ceil(m.clockMinutes), 1, 90), scorerName: sc?.name ?? 'Striker', scorerNumber: sc?.number ?? 9, shotStyle: `${m.ball.airPeakZ > 1.7 ? 'RISING TOP CORNER' : Math.abs(m.ball.spin) > 1.4 ? 'CURLED FINISH' : 'CLINICAL STRIKE'} · ${kmh} KM/H`, speedKmh: kmh };
  m.goalEvents.push(ev); m.goalBanner = { scoringTeam: g.scoringTeam, goalSide: g.goalSide, ...ev }; m.phase = 'goal_celebration'; m.phaseTimer = MC.goalCelebrationSeconds; m.camera3d.shake = 0.85; m.hitStopTimer = 0.04;
  triggerGoalLineEruption(m.crowd, g.scoringTeam, g.goalSide, g.impactY, g.impactZ, rng, m); if (au) { au.playNetRipple(); au.playCrowdGoalRoar(g.scoringTeam === 'home'); }
}

function switchDefender(m, ex = null) {
  let b = null, bd = Infinity;
  for (const p of m.players) { if (p.team !== 'home' || p.role === 'GK' || p.id === ex) continue; const d = Math.hypot(p.x - m.ball.x, p.y - m.ball.y); if (d < bd) { bd = d; b = p; } }
  if (b) m.controlledId = b.id;
}

function updateControlledPlayer(m, c, dt, rng, au) {
  const p = findPlayerById(m, m.controlledId) ?? m.players.find((pl) => pl.team === 'home' && pl.role !== 'GK'); if (!p) return;
  const { ball } = m, has = ball.ownerId === p.id, hm = m.players.filter((x) => x.team === 'home'), aw = m.players.filter((x) => x.team === 'away'), tac = TM[m.homeTactic] ?? TM.balanced;
  if (c.tacticChoice) { m.homeTactic = c.tacticChoice; recordMatchEvent(m, 'tactic', `TACTIC · ${TM[c.tacticChoice].label}`, 'home'); }
  if (c.switchOrRun) {
    if (has) { const r = hm.filter((x) => x.id !== p.id && x.role !== 'GK').sort((a, b) => ((b.x - p.x) + (['ST', 'LW', 'RW'].includes(b.role) ? 14 : 0) + b.stamina * 0.1) - ((a.x - p.x) + (['ST', 'LW', 'RW'].includes(a.role) ? 14 : 0) + a.stamina * 0.1))[0]; if (r) { m.triggeredRunId = r.id; m.triggeredRunTimer = 2.8; recordMatchEvent(m, 'run', `1-2 OVERLAP · #${r.number} ${r.name.toUpperCase()}`, 'home'); } }
    else switchDefender(m, p.id);
  }
  m.secondManPressActive = !has && Boolean(c.secondPress);
  if (p.slideTimer > 0) { p.slideTimer = Math.max(0, p.slideTimer - dt); const dg = Math.exp(-3.4 * dt); p.vx *= dg; p.vy *= dg; clPos(p, dt); clrChg(m); return; }
  const mag = Math.hypot(c.moveX, c.moveY), jk = !has && Boolean(c.shootHeld), spr = !jk && Boolean(c.sprint) && mag > 0.15 && p.stamina > SR.exhaustedThreshold && p.slideRecovery <= 0;
  const mb = PP.baseSpeed * p.pace * (has ? PP.dribbleSpeedFactor : jk ? 0.78 : 1), ms = mb * getStaminaSpeedScale(p.stamina, spr) * (p.slideRecovery > 0 ? 0.6 : 1);
  if (mag > 0.08) { const b = Math.min(1, (PP.acceleration * dt / Math.max(1, ms)) * 2.5); p.vx += ((c.moveX / mag) * ms - p.vx) * b; p.vy += ((c.moveY / mag) * ms - p.vy) * b; p.facing = jk ? Math.atan2(ball.y - p.y, ball.x - p.x) : Math.atan2(p.vy, p.vx); }
  else { const d = Math.exp(-PP.friction * dt); p.vx *= d; p.vy *= d; if (jk) p.facing = Math.atan2(ball.y - p.y, ball.x - p.x); }
  clPos(p, dt); const sp = Math.hypot(p.vx, p.vy); p.stridePhase += sp * dt * 1.48; p.isSprinting = spr;
  updatePlayerStamina(p, dt, spr, !has && (c.secondPress || jk), sp / mb, tac.staminaFactor);
  m.aimWorldX = c.pointerActive ? c.aimX : p.x + Math.cos(p.facing) * 24; m.aimWorldY = c.pointerActive ? c.aimY : p.y + Math.sin(p.facing) * 24;
  m.passPreview = has ? findBestPassTarget(p, hm, aw, m.aimWorldX, m.aimWorldY, Boolean(c.throughHeld)) : null;

  if (!has) { clrChg(m); if (c.shootHeld && !ball.ownerId && ball.z >= 0.85 && resolveAerialStrike(m, p, m.aimWorldX, m.aimWorldY, 0.72, rng, au)) return; if (c.slideTap) { executeSlidingTackle(m, p, rng, au); return; } if (c.tackleTap) executeStandingTackle(m, p, au); return; }
  const act = c.shootHeld ? 'shot' : c.crossHeld ? 'cross' : c.throughHeld ? 'through' : c.passHeld ? 'pass' : null;
  if (act) { if (m.chargeKind !== act) { m.chargeKind = act; m.chargeTime = 0; } const mx = act === 'shot' ? 0.82 : act === 'cross' ? 0.62 : 0.52; m.chargeTime = Math.min(mx, m.chargeTime + dt); m.chargeRatio = clamp(m.chargeTime / mx, 0.14, 1); }
  else if (m.chargeKind) {
    const k = m.chargeKind, ch = Math.max(0.24, m.chargeRatio), acc = getStaminaAccuracyFactor(p.stamina, m.passChain.team === 'home' ? m.passChain.rhythmBonus : 0);
    p.kickAnim = 0.28; m.lastPowerDisplay = { kind: k, ratio: ch, timer: 1.45 };
    if (k === 'shot') {
      const dx = m.aimWorldX - p.x, dy = m.aimWorldY - p.y, cl = mag > 0.15 ? Math.sin(Math.atan2(c.moveY || 1e-4, c.moveX || 1) - Math.atan2(dy, dx)) * 0.9 : (p.y > 3 ? -0.55 : p.y < -3 ? 0.55 : 0.2);
      kickRisingShot(ball, p, dx, dy, ch, cl, acc, rng, false); m.stats.home.shots++; if (dx > 0 && Math.abs(m.aimWorldY) < P.goalHalfWidth + 1.8) m.stats.home.shotsOnTarget++;
      spawnTurfBurst(m.crowd, p.x, p.y, -dx * 0.08, -dy * 0.08, ch > 0.65 ? 12 : 6, rng); if (ch > 0.72) m.hitStopTimer = 0.028;
    } else {
      const pv = findBestPassTarget(p, hm, aw, m.aimWorldX, m.aimWorldY, k === 'through' || k === 'cross'), tx = pv ? pv.targetX : m.aimWorldX, ty = pv ? pv.targetY : m.aimWorldY; m.lastPassOrigin = { x: p.x, y: p.y };
      if (k === 'cross') { kickLoftedCross(ball, p, tx, ty, ch, acc, pv?.receiver.id ?? null, rng); spawnTurfBurst(m.crowd, p.x, p.y, -(tx - p.x) * 0.06, -(ty - p.y) * 0.06, 8, rng); }
      else if (k === 'through') kickThroughBall(ball, p, tx, ty, ch, acc, pv?.receiver.id ?? null, rng); else kickGroundPass(ball, p, tx, ty, ch, acc, pv?.receiver.id ?? null, rng);
      m.stats.home.passesAttempted++; if (pv) m.controlledId = pv.receiver.id;
    }
    au?.playKickSound(k, ch); clrChg(m);
  }
}

function updateBallOwnership(m, dt, au) {
  const { ball, players } = m;
  if (ball.ownerId !== null) {
    const o = findPlayerById(m, ball.ownerId);
    if (o) { ball.x += (o.x + Math.cos(o.facing) * 1.08 - ball.x) * Math.min(1, dt * 22); ball.y += (o.y + Math.sin(o.facing) * 1.08 - ball.y) * Math.min(1, dt * 22); ball.vx = o.vx; ball.vy = o.vy; m.stats[o.team].possessionTicks++; } else ball.ownerId = null;
    return;
  }
  if (ball.pickupCooldown > 0 || ball.z > 2) return;
  let win = null, bd = PP.controlRadius;
  for (const p of players) { if (p.diveTimer > 0) continue; const d = Math.hypot(p.x - ball.x, p.y - ball.y), r = p.slideTimer > 0 ? PP.slideRadius : p.id === ball.passTargetId ? PP.controlRadius * 1.28 : PP.controlRadius; if (d < r && d < bd) { bd = d; win = p; } }
  if (!win) return;
  const same = ball.lastTouchTeam === win.team;
  if (same && ['pass', 'through', 'cross'].includes(ball.kind) && ball.lastTouchPlayerId !== win.id) { m.stats[win.team].passesCompleted++; const o = m.lastPassOrigin ?? { x: win.x - 10, y: win.y }; recordPassChainLink(m, win.team, o.x, o.y, win.x, win.y); }
  else if (!same) { if (ball.lastTouchTeam) { m.stats[win.team].pressRecoveries++; if (win.team === 'home') recordMatchEvent(m, 'press', `PRESS INTERCEPT · #${win.number} ${win.name.toUpperCase()}`, 'home'); } clrCh(m, win.team); }
  setOwn(ball, win); ball.z = ball.vz = 0; if (win.team === 'home' && win.role !== 'GK') m.controlledId = win.id; au?.playKickSound('touch', 0.3);
}

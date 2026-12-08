// Tactical AI engine: formation anchors, mid-pass off-ball runs, 1-2 overlaps,
// zonal pressing blocks with decaying press-trap zones, pass-lane scoring, and opponent playmaking.
import { FORMATIONS, PITCH_DIMENSIONS as P, PLAYER_PHYSICS as PP, TACTIC_MODES, clamp } from './config.js';
import { kickGroundPass, kickLoftedCross, kickRisingShot, kickThroughBall } from './ball-physics.js';
import { steerPlayerToward } from './player-physics.js';
import { stepGoalkeeperAI } from './goalkeeper-ai.js';
import { applyPressingExertion, getStaminaAccuracyFactor } from './stamina.js';

const dist = Math.hypot;

export function assignFormationAnchors(players, team, fKey, tKey, ball, hasPoss) {
  const form = FORMATIONS[fKey] ?? FORMATIONS['2-3-1']; const tac = TACTIC_MODES[tKey] ?? TACTIC_MODES.balanced;
  const dir = team === 'home' ? 1 : -1; const push = hasPoss ? tac.attackPush : tac.pressLineShift;
  players.forEach((p, i) => {
    const sl = form.slots[i] ?? form.slots[form.slots.length - 1];
    if (p.role === 'GK') { p.anchorX = -dir * (P.halfLength - 3.4); p.anchorY = clamp(ball.y * 0.24, -P.goalHalfWidth + 0.8, P.goalHalfWidth - 0.8); return; }
    const w = p.role === 'ST' ? 1.15 : (p.role === 'LW' || p.role === 'RW') ? 1 : p.role === 'CDM' ? 0.72 : 0.56;
    p.anchorX = clamp(sl.ax * dir * (P.halfLength - 6) + ball.x * 0.22 + dir * push * w, -P.halfLength + 6.5, P.halfLength - 6.5);
    p.anchorY = clamp(sl.ay * (P.halfWidth - 4.5) + ball.y * (p.role === 'LW' || p.role === 'RW' ? 0.14 : 0.22), -P.halfWidth + 3.2, P.halfWidth - 3.2);
  });
}

export function computeOffBallRun(p, car, opps, dir, trig) {
  const { halfLength: hl, halfWidth: hw } = P;
  if (!car || p.role === 'GK') return { x: p.anchorX, y: p.anchorY, makingRun: false };
  let oppX = dir * (hl - 12); let found = false;
  for (const o of opps) if (o.role !== 'GK' && (!found || (dir > 0 ? o.x > oppX : o.x < oppX))) { oppX = o.x; found = true; }
  if (trig) return { x: clamp(car.x + dir * 23, -hl + 7, hl - 5.5), y: clamp(p.anchorY + (p.y > 0 ? 3.5 : -3.5), -hw + 3.5, hw - 3.5), makingRun: true };
  if (p.role === 'ST') {
    const sx = clamp(oppX + dir * 3.8, -hl + 10, hl - 6.5);
    return { x: clamp(Math.max(dir * sx, dir * (car.x + dir * 14)) * dir, -hl + 8, hl - 6), y: clamp(car.y > 4 ? -6.5 : car.y < -4 ? 6.5 : (p.anchorY >= 0 ? 5.2 : -5.2), -14, 14), makingRun: p.stamina > 24 };
  }
  if (p.role === 'LW' || p.role === 'RW') {
    const ws = p.role === 'LW' ? -1 : 1; const bs = Math.sign(car.y) === ws;
    return { x: clamp(car.x + dir * (bs ? 16.5 : 13), -hl + 8, hl - 6.5), y: clamp(ws * (bs ? 22.5 : 15.5), -hw + 3, hw - 3), makingRun: dir * car.x > -18 && p.stamina > 30 };
  }
  if (p.role === 'CDM') return { x: clamp(car.x - dir * 10.5, -hl + 12, hl - 18), y: clamp(car.y * 0.35, -12, 12), makingRun: false };
  return { x: clamp(car.x - dir * 22, -hl + 10, dir > 0 ? 6 : -6), y: p.anchorY, makingRun: false };
}

export function computeZonalPress(players, opps, ball, team, tKey, ctrlId, secId) {
  const tac = TACTIC_MODES[tKey] ?? TACTIC_MODES.balanced; const dir = team === 'home' ? 1 : -1; const map = new Map();
  let pid = null; let pD = Infinity;
  for (const p of players) { if (p.role === 'GK' || p.id === ctrlId) continue; const d = dist(p.x - ball.x, p.y - ball.y); if (d < pD) { pD = d; pid = p.id; } }
  const car = opps.find((o) => o.id === ball.ownerId) ?? null;
  for (const p of players) {
    if (p.role === 'GK' || p.id === ctrlId) continue;
    if ((p.id === pid && (team === 'away' || secId === p.id || pD < tac.pressRadius * 0.58)) || p.id === secId) {
      const gx = -dir * P.halfLength - ball.x; const gy = -ball.y * 0.45; const l = dist(gx, gy) || 1;
      map.set(p.id, { x: ball.x + (gx / l) * 1.15, y: ball.y + (gy / l) * 1.15, role: 'press', sprint: p.stamina > 28 && pD < tac.pressRadius }); continue;
    }
    let mk = null; let bD = 18;
    for (const o of opps) { if (o.role === 'GK' || o.id === ball.ownerId) continue; const dz = dist(o.x - p.anchorX, o.y - p.anchorY); if (dz < bD) { bD = dz; mk = o; } }
    map.set(p.id, mk && car ? { x: clamp(mk.x * 0.72 + ball.x * 0.28 - dir * 1.6, -P.halfLength + 6, P.halfLength - 6), y: clamp(mk.y * 0.76 + ball.y * 0.24, -P.halfWidth + 2.5, P.halfWidth - 2.5), role: 'cover', markId: mk.id, sprint: false } : { x: p.anchorX, y: p.anchorY, role: 'hold', sprint: false });
  }
  return map;
}

export function findBestPassTarget(pas, mates, opps, ax, ay, thru = false) {
  const ad = dist(ax - pas.x, ay - pas.y) || 1; const anx = (ax - pas.x) / ad; const any = (ay - pas.y) / ad;
  const dir = pas.team === 'home' ? 1 : -1; let best = null; let bestS = -Infinity;
  for (const m of mates) {
    if (m.id === pas.id) continue;
    const tx = clamp(m.x + m.vx * (thru ? 0.62 : 0.24) + (thru ? dir * 6.8 : 0), -P.halfLength + 4.5, P.halfLength - 4.5);
    const ty = clamp(m.y + m.vy * (thru ? 0.62 : 0.24), -P.halfWidth + 2.8, P.halfWidth - 2.8);
    const d = dist(tx - pas.x, ty - pas.y); if (d < 4 || d > 58) continue;
    const al = ((tx - pas.x) / d) * anx + ((ty - pas.y) / d) * any; if (al < 0.2) continue;
    const cl = segClear(pas.x, pas.y, tx, ty, opps);
    const sc = al * 2.4 + Math.min(4.5, cl) * 0.34 + ((tx - pas.x) * dir) * (thru ? 0.048 : 0.018) - Math.abs(d - (thru ? 24 : 17)) * 0.015 - (m.role === 'GK' ? 0.55 : 0) + (m.makingRun ? 0.46 : 0);
    if (sc > bestS) { bestS = sc; best = { receiver: m, targetX: tx, targetY: ty, clearance: cl, quality: clamp((cl / 4.2) * 0.6 + al * 0.4, 0, 1), isThrough: thru }; }
  }
  return best;
}

export function stepTeamAI(match, dt, rng, audio) {
  const { ball, players } = match;
  const home = players.filter((p) => p.team === 'home'); const away = players.filter((p) => p.team === 'away');
  const owner = players.find((p) => p.id === ball.ownerId) ?? null;
  const hHas = owner ? owner.team === 'home' : ball.lastTouchTeam === 'home';
  const aHas = owner ? owner.team === 'away' : ball.lastTouchTeam === 'away';
  const vCar = owner ?? { x: ball.x, y: ball.y };

  assignFormationAnchors(home, 'home', match.homeFormation, match.homeTactic, ball, hHas);
  assignFormationAnchors(away, 'away', match.awayFormation, match.awayTactic, ball, aHas);
  match.secondPressPlayerId = !hHas && match.secondManPressActive ? (home.filter((p) => p.role !== 'GK' && p.id !== match.controlledId).sort((a, b) => dist(a.x - ball.x, a.y - ball.y) - dist(b.x - ball.x, b.y - ball.y))[0]?.id ?? null) : null;

  const hP = !hHas ? computeZonalPress(home, away, ball, 'home', match.homeTactic, match.controlledId, match.secondPressPlayerId) : new Map();
  const aP = !aHas ? computeZonalPress(away, home, ball, 'away', match.awayTactic, null, null) : new Map();
  match.pressAssignments = new Map([...hP.entries(), ...aP.entries()]);

  if (!hHas && owner?.team === 'away' && (match.homeTactic === 'high-press' || match.secondManPressActive)) {
    const prs = home.filter((p) => p.role !== 'GK').sort((a, b) => dist(a.x - owner.x, a.y - owner.y) - dist(b.x - owner.x, b.y - owner.y)).slice(0, 2).map((p) => p.id);
    match.pressTrap = { x: owner.x, y: owner.y, presserIds: prs, timer: 0.75, maxTimer: 0.75 };
  } else if (match.pressTrap && (match.pressTrap.timer = (match.pressTrap.timer ?? 0) - dt) <= 0) match.pressTrap = null;

  for (const t of ['home', 'away']) {
    const gk = players.find((p) => p.team === t && p.role === 'GK');
    const act = gk ? stepGoalkeeperAI(gk, ball, t === 'home' ? 1 : -1, dt, match, findBestPassTarget, audio) : null;
    if (act === 'parry' || act === 'catch') match.onGoalkeeperSave(gk, act);
  }
  const stepSide = (team, mates, opps, has, pMap, fFac, dir) => {
    for (const p of mates) {
      if (p.role === 'GK' || (team === 'home' && p.id === match.controlledId)) continue;
      p.makingRun = false; p.pressRole = null;
      if (team === 'away' && ball.ownerId === p.id) stepAwayBallCarrier(p, mates, opps, ball, match, dt, rng, audio);
      else if (ball.passTargetId === p.id && ball.ownerId === null) steerPlayerToward(p, ball.x + ball.vx * 0.22, ball.y + ball.vy * 0.22, dt, p.stamina > 25, false, fFac);
      else if (has) { const r = computeOffBallRun(p, vCar, opps, dir, team === 'home' && p.id === match.triggeredRunId && match.triggeredRunTimer > 0); p.makingRun = r.makingRun; p.runTargetX = r.x; p.runTargetY = r.y; steerPlayerToward(p, r.x, r.y, dt, r.makingRun && p.stamina > (dir > 0 ? 30 : 34), false, fFac); }
      else {
        const tk = pMap.get(p.id); p.pressRole = tk?.role ?? null;
        steerPlayerToward(p, tk ? tk.x : p.anchorX, tk ? tk.y : p.anchorY, dt, Boolean(tk?.sprint), tk?.role === 'press', fFac);
        if (team === 'away' && tk?.role === 'press' && owner?.team === 'home' && p.tackleCooldown <= 0 && dist(owner.x - p.x, owner.y - p.y) < PP.tackleRadius * 0.86 && rng.next() < 0.085) { p.tackleCooldown = PP.tackleCooldown * 1.4; applyPressingExertion(p, 5.5); match.resolveStandingTackle(p, owner, false); }
      }
    }
  };
  stepSide('home', home, away, hHas, hP, (TACTIC_MODES[match.homeTactic] ?? TACTIC_MODES.balanced).staminaFactor, 1);
  stepSide('away', away, home, aHas, aP, (TACTIC_MODES[match.awayTactic] ?? TACTIC_MODES.balanced).staminaFactor, -1);
}

function segClear(ax, ay, bx, by, opps) {
  const vx = bx - ax; const vy = by - ay; const l2 = vx * vx + vy * vy; if (l2 < 1) return 10;
  let m = 12; for (const o of opps) { const t = clamp(((o.x - ax) * vx + (o.y - ay) * vy) / l2, 0.08, 0.94); m = Math.min(m, dist(o.x - (ax + vx * t), o.y - (ay + vy * t))); }
  return m;
}

function stepAwayBallCarrier(car, mates, opps, ball, match, dt, rng, audio) {
  const { halfLength: hl, goalHalfWidth: gw } = P; car.aiDecisionTimer -= dt;
  const near = opps.filter((o) => o.role !== 'GK').map((o) => [o, dist(o.x - car.x, o.y - car.y)]).sort((a, b) => a[1] - b[1])[0];
  const nO = near?.[0] ?? null; const nD = near?.[1] ?? Infinity;
  if (car.aiDecisionTimer <= 0) {
    car.aiDecisionTimer = rng.range(0.45, 0.9);
    if (car.x < -hl + 23 && Math.abs(car.y) < 17.5) {
      const ay = (car.y > 0 ? -(gw - 1.1) : (gw - 1.1)) * rng.range(0.65, 0.95);
      const ch = clamp(0.48 + dist(-hl - car.x, -car.y) * 0.015 + rng.range(-0.08, 0.14), 0.35, 0.88);
      kickRisingShot(ball, car, -hl - car.x, ay - car.y, ch, Math.sign(-car.y) * rng.range(0.35, 0.85), getStaminaAccuracyFactor(car.stamina), rng, false);
      car.kickAnim = 0.28; match.stats.away.shots += 1; if (Math.abs(ay) < gw) match.stats.away.shotsOnTarget += 1; audio?.playKickSound('shot', ch); return;
    }
    if (car.x < -hl + 26 && Math.abs(car.y) > 17 && rng.next() < 0.42) {
      const st = mates.find((m) => m.role === 'ST');
      if (st) { kickLoftedCross(ball, car, -hl + 11, clamp(st.y * 0.5, -5, 5), 0.62, getStaminaAccuracyFactor(car.stamina), st.id, rng); car.kickAnim = 0.28; match.stats.away.passesAttempted += 1; audio?.playKickSound('cross', 0.65); return; }
    }
    const wantTh = car.x < 10 && rng.next() < 0.36; const t = findBestPassTarget(car, mates, opps, car.x - 24, car.y * 0.45, wantTh);
    if (t && (nD < 6.8 || (t.targetX < car.x - 7 && t.quality > 0.56))) {
      const acc = getStaminaAccuracyFactor(car.stamina);
      if (wantTh && t.clearance > 2.2) { kickThroughBall(ball, car, t.targetX, t.targetY, 0.65, acc, t.receiver.id, rng); audio?.playKickSound('through', 0.65); }
      else { kickGroundPass(ball, car, t.targetX, t.targetY, 0.58, acc, t.receiver.id, rng); audio?.playKickSound('pass', 0.58); }
      car.kickAnim = 0.24; match.stats.away.passesAttempted += 1; return;
    }
  }
  steerPlayerToward(car, clamp(car.x - 12, -hl + 10, hl - 10), clamp(car.y * 0.86 + (nO && nD < 7.5 ? (car.y >= nO.y ? 6.5 : -6.5) : 0), -P.halfWidth + 4.5, P.halfWidth - 4.5), dt, nD > 8 && car.stamina > 45, false, 0.95);
}

// Tactical AI engine: formation anchors, off-ball attacking runs, zonal pressing blocks,
// pass-lane scoring, diving goalkeeper AI, and intelligent team play.
import { FORMATIONS, PITCH_DIMENSIONS, PLAYER_PHYSICS, TACTIC_MODES, clamp } from './config.js';
import { kickGroundPass, kickRisingShot, kickThroughBall } from './ball.js';
import { applyPressingExertion, canBurstSprint, getStaminaAccuracyFactor, getStaminaSpeedScale, updatePlayerStamina } from './stamina.js';

export function assignFormationAnchors(players, team, formationKey, tacticKey, ball, hasPossession) {
  const form = FORMATIONS[formationKey] ?? FORMATIONS['2-3-1'];
  const tac = TACTIC_MODES[tacticKey] ?? TACTIC_MODES.balanced;
  const dir = team === 'home' ? 1 : -1;
  const push = hasPossession ? tac.attackPush : tac.pressLineShift;
  players.forEach((p, i) => {
    const slot = form.slots[i] ?? form.slots[form.slots.length - 1];
    if (p.role === 'GK') {
      p.anchorX = -dir * (PITCH_DIMENSIONS.halfLength - 3.6);
      p.anchorY = clamp(ball.y * 0.24, -PITCH_DIMENSIONS.goalHalfWidth + 0.8, PITCH_DIMENSIONS.goalHalfWidth - 0.8);
      return;
    }
    const w = p.role === 'ST' ? 1.15 : (p.role === 'LW' || p.role === 'RW') ? 1.0 : p.role === 'CDM' ? 0.72 : 0.56;
    p.anchorX = clamp(slot.ax * dir * (PITCH_DIMENSIONS.halfLength - 6) + ball.x * 0.22 + dir * push * w, -PITCH_DIMENSIONS.halfLength + 6.5, PITCH_DIMENSIONS.halfLength - 6.5);
    p.anchorY = clamp(slot.ay * (PITCH_DIMENSIONS.halfWidth - 4.5) + ball.y * (p.role === 'LW' || p.role === 'RW' ? 0.14 : 0.22), -PITCH_DIMENSIONS.halfWidth + 3.2, PITCH_DIMENSIONS.halfWidth - 3.2);
  });
}

export function computeOffBallRun(p, carrier, opponents, dir, triggered) {
  const { halfLength: hl, halfWidth: hw } = PITCH_DIMENSIONS;
  if (!carrier || p.role === 'GK') return { x: p.anchorX, y: p.anchorY, makingRun: false };
  let oppX = dir * (hl - 12); let found = false;
  for (const o of opponents) {
    if (o.role !== 'GK' && (!found || (dir > 0 ? o.x > oppX : o.x < oppX))) { oppX = o.x; found = true; }
  }
  if (triggered) return { x: clamp(carrier.x + dir * 22, -hl + 7, hl - 5.5), y: clamp(p.anchorY + (p.y > 0 ? 3.5 : -3.5), -hw + 3.5, hw - 3.5), makingRun: true };
  if (p.role === 'ST') {
    const sx = clamp(oppX + dir * 3.8, -hl + 10, hl - 6.5);
    const dy = carrier.y > 4 ? -6.5 : carrier.y < -4 ? 6.5 : (p.anchorY >= 0 ? 5.2 : -5.2);
    return { x: clamp(Math.max(dir * sx, dir * (carrier.x + dir * 14)) * dir, -hl + 8, hl - 6), y: clamp(dy, -14, 14), makingRun: Math.abs(carrier.x * dir) > -10 && p.stamina > 24 };
  }
  if (p.role === 'LW' || p.role === 'RW') {
    const ws = p.role === 'LW' ? -1 : 1;
    const bs = Math.sign(carrier.y) === ws;
    return { x: clamp(carrier.x + dir * (bs ? 16.5 : 13), -hl + 8, hl - 6.5), y: clamp(ws * (bs ? 22.5 : 15.5), -hw + 3, hw - 3), makingRun: dir * carrier.x > -18 && p.stamina > 30 };
  }
  if (p.role === 'CDM') return { x: clamp(carrier.x - dir * 10.5, -hl + 12, hl - 18), y: clamp(carrier.y * 0.35, -12, 12), makingRun: false };
  return { x: clamp(carrier.x - dir * 22, -hl + 10, dir > 0 ? 6 : -6), y: p.anchorY, makingRun: false };
}

export function computeZonalPress(players, opponents, ball, team, tacticKey, controlledId, secondPressId) {
  const tac = TACTIC_MODES[tacticKey] ?? TACTIC_MODES.balanced;
  const dir = team === 'home' ? 1 : -1;
  const map = new Map();
  let primId = null; let primD = Infinity;
  for (const p of players) {
    if (p.role === 'GK' || p.id === controlledId) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < primD) { primD = d; primId = p.id; }
  }
  const carrier = opponents.find((o) => o.id === ball.ownerId) ?? null;

  for (const p of players) {
    if (p.role === 'GK' || p.id === controlledId) continue;
    if ((p.id === primId && (team === 'away' || secondPressId === p.id || primD < tac.pressRadius * 0.55)) || p.id === secondPressId) {
      const gx = -dir * PITCH_DIMENSIONS.halfLength - ball.x; const gy = -ball.y * 0.45; const l = Math.hypot(gx, gy) || 1;
      map.set(p.id, { x: ball.x + (gx / l) * 1.15, y: ball.y + (gy / l) * 1.15, role: 'press', sprint: p.stamina > 30 && primD < tac.pressRadius });
      continue;
    }
    let mark = null; let bestD = 17.5;
    for (const o of opponents) {
      if (o.role === 'GK' || o.id === ball.ownerId) continue;
      const dz = Math.hypot(o.x - p.anchorX, o.y - p.anchorY);
      if (dz < bestD) { bestD = dz; mark = o; }
    }
    if (mark && carrier) {
      map.set(p.id, {
        x: clamp(mark.x * 0.72 + ball.x * 0.28 - dir * 1.6, -PITCH_DIMENSIONS.halfLength + 6, PITCH_DIMENSIONS.halfLength - 6),
        y: clamp(mark.y * 0.76 + ball.y * 0.24, -PITCH_DIMENSIONS.halfWidth + 2.5, PITCH_DIMENSIONS.halfWidth - 2.5),
        role: 'cover', markId: mark.id, sprint: false,
      });
    } else map.set(p.id, { x: p.anchorX, y: p.anchorY, role: 'hold', sprint: false });
  }
  return map;
}

export function findBestPassTarget(passer, teammates, opponents, aimX, aimY, through = false) {
  const ad = Math.hypot(aimX - passer.x, aimY - passer.y) || 1;
  const anx = (aimX - passer.x) / ad; const any = (aimY - passer.y) / ad;
  const dir = passer.team === 'home' ? 1 : -1;
  let best = null; let bestS = -Infinity;
  for (const m of teammates) {
    if (m.id === passer.id) continue;
    const tx = clamp(m.x + m.vx * (through ? 0.62 : 0.24) + (through ? dir * 6.5 : 0), -PITCH_DIMENSIONS.halfLength + 4.5, PITCH_DIMENSIONS.halfLength - 4.5);
    const ty = clamp(m.y + m.vy * (through ? 0.62 : 0.24), -PITCH_DIMENSIONS.halfWidth + 2.8, PITCH_DIMENSIONS.halfWidth - 2.8);
    const dist = Math.hypot(tx - passer.x, ty - passer.y);
    if (dist < 4 || dist > 56) continue;
    const align = ((tx - passer.x) / dist) * anx + ((ty - passer.y) / dist) * any;
    if (align < 0.22) continue;
    const clr = segmentClearance(passer.x, passer.y, tx, ty, opponents);
    const sc = align * 2.4 + Math.min(4.5, clr) * 0.34 + ((tx - passer.x) * dir) * (through ? 0.045 : 0.018) - Math.abs(dist - (through ? 24 : 17)) * 0.015 - (m.role === 'GK' ? 0.55 : 0) + (m.makingRun ? 0.42 : 0);
    if (sc > bestS) { bestS = sc; best = { receiver: m, targetX: tx, targetY: ty, clearance: clr, quality: clamp((clr / 4.2) * 0.6 + align * 0.4, 0, 1), isThrough: through }; }
  }
  return best;
}

export function stepGoalkeeperAI(gk, ball, dir, dt, match, audio) {
  const { halfLength: hl, goalHalfWidth: gw } = PITCH_DIMENSIONS;
  const gx = -dir * (hl - 2.4);
  if (gk.diveTimer > 0) {
    gk.diveTimer = Math.max(0, gk.diveTimer - dt);
    gk.x += gk.vx * dt; gk.y += gk.vy * dt;
    const dmp = Math.pow(0.9, dt * 60); gk.vx *= dmp; gk.vy *= dmp;
    if (ball.ownerId === null && ball.pickupCooldown <= 0 && Math.hypot(ball.x - gk.x, ball.y - gk.y) < 1.85 && ball.z < 2.12) {
      if (Math.hypot(ball.vx, ball.vy) > 23 && ball.z > 1.35) {
        Object.assign(ball, { vx: dir * (8 + Math.abs(ball.vx) * 0.25), vy: (ball.y >= gk.y ? 1 : -1) * (8.5 + Math.abs(ball.vy) * 0.3), vz: 3.8, pickupCooldown: 0.22, kind: 'save', lastTouchTeam: gk.team, lastTouchPlayerId: gk.id, lastTouchName: gk.name });
        return 'parry';
      }
      Object.assign(ball, { ownerId: gk.id, vx: 0, vy: 0, vz: 0, kind: 'held', lastTouchTeam: gk.team, lastTouchPlayerId: gk.id, lastTouchName: gk.name });
      return 'catch';
    }
    return null;
  }
  if (ball.ownerId === null && ball.kind === 'shot' && Math.sign(ball.vx) === -dir && Math.abs(ball.vx) > 12) {
    const t = (gx - ball.x) / (ball.vx || -dir);
    if (t > 0.04 && t < 0.72) {
      const dy = clamp(ball.y + ball.vy * t, -gw - 0.4, gw + 0.4) - gk.y;
      if (Math.abs(dy) > 1.05 && Math.abs(dy) < 5.6) {
        gk.diveDir = Math.sign(dy); gk.diveTimer = 0.78; gk.diveDuration = 0.78;
        gk.vx = 0; gk.vy = gk.diveDir * Math.min(11.4, Math.abs(dy) * 2.15 + 4.4);
        gk.facing = Math.atan2(gk.vy, dir * 0.4); return 'dive';
      }
    }
  }
  let tx = -dir * (hl - 2 - clamp(4.6 - Math.abs(ball.x - gx) * 0.06, 0.8, 4.2));
  let ty = clamp(ball.y * 0.42, -gw + 0.75, gw - 0.75);
  if (Math.abs(ball.x + dir * hl) < 9.5 && Math.abs(ball.y) < 10.5 && ball.ownerId === null) { tx = clamp(ball.x, -hl + 1.5, hl - 1.5); ty = clamp(ball.y, -10, 10); }
  steerPlayerToward(gk, tx, ty, dt, false, false, 1);
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
  if (ball.ownerId === gk.id) {
    if ((gk.holdTimer += dt) > 0.65) {
      const t = findBestPassTarget(gk, match.players.filter((p) => p.team === gk.team), match.players.filter((p) => p.team !== gk.team), gk.x + dir * 24, gk.y * 0.6, false);
      kickGroundPass(ball, gk, t ? t.targetX : gk.x + dir * 26, t ? t.targetY : clamp(gk.y + 8, -20, 20), 0.72, 0.96, t?.receiver.id ?? null);
      match.stats[gk.team].passesAttempted += 1; gk.holdTimer = 0;
      if (audio) audio.playKickSound('pass', 0.72);
    }
  } else gk.holdTimer = 0;
  return null;
}

export function steerPlayerToward(p, tx, ty, dt, wantsSprint, isPressing, tacFactor = 1) {
  const dx = tx - p.x; const dy = ty - p.y; const dist = Math.hypot(dx, dy);
  const sprint = wantsSprint && canBurstSprint(p) && dist > 1.4;
  const base = (p.role === 'GK' ? PLAYER_PHYSICS.gkSpeed : PLAYER_PHYSICS.baseSpeed) * (p.pace ?? 1);
  const maxS = base * getStaminaSpeedScale(p.stamina, sprint);
  if (dist > 0.32) {
    const sp = Math.min(maxS, dist * 4.5); const b = Math.min(1, (PLAYER_PHYSICS.acceleration * dt / Math.max(1, maxS)) * 2.2);
    p.vx += ((dx / dist) * sp - p.vx) * b; p.vy += ((dy / dist) * sp - p.vy) * b;
    p.facing = Math.atan2(p.vy, p.vx);
  } else { const d = Math.exp(-PLAYER_PHYSICS.friction * dt); p.vx *= d; p.vy *= d; }
  p.x = clamp(p.x + p.vx * dt, -PITCH_DIMENSIONS.halfLength - 0.8, PITCH_DIMENSIONS.halfLength + 0.8);
  p.y = clamp(p.y + p.vy * dt, -PITCH_DIMENSIONS.halfWidth - 0.8, PITCH_DIMENSIONS.halfWidth + 0.8);
  const spd = Math.hypot(p.vx, p.vy); p.stridePhase += spd * dt * 1.45; p.isSprinting = sprint;
  updatePlayerStamina(p, dt, sprint, isPressing, clamp(spd / base, 0, 1.4), tacFactor);
}

export function stepTeamAI(match, dt, rng, audio) {
  const { ball, players } = match;
  const home = players.filter((p) => p.team === 'home');
  const away = players.filter((p) => p.team === 'away');
  const owner = players.find((p) => p.id === ball.ownerId) ?? null;
  const homeHas = owner ? owner.team === 'home' : ball.lastTouchTeam === 'home';
  const awayHas = owner ? owner.team === 'away' : ball.lastTouchTeam === 'away';
  const virtualCarrier = owner ?? { x: ball.x, y: ball.y };

  assignFormationAnchors(home, 'home', match.homeFormation, match.homeTactic, ball, homeHas);
  assignFormationAnchors(away, 'away', match.awayFormation, match.awayTactic, ball, awayHas);
  let secondPress = null;
  if (!homeHas && match.secondManPressActive) {
    const near = home.filter((p) => p.role !== 'GK' && p.id !== match.controlledId).sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y))[0];
    secondPress = near?.id ?? null;
  }
  match.secondPressPlayerId = secondPress;

  const hPress = !homeHas ? computeZonalPress(home, away, ball, 'home', match.homeTactic, match.controlledId, secondPress) : new Map();
  const aPress = !awayHas ? computeZonalPress(away, home, ball, 'away', match.awayTactic, null, null) : new Map();
  match.pressAssignments = new Map([...hPress.entries(), ...aPress.entries()]);
  if (!homeHas && owner && owner.team === 'away' && (match.homeTactic === 'high-press' || match.secondManPressActive)) {
    const pressers = home
      .filter((p) => p.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - owner.x, a.y - owner.y) - Math.hypot(b.x - owner.x, b.y - owner.y))
      .slice(0, 2)
      .map((p) => p.id);
    match.pressTrap = { x: owner.x, y: owner.y, presserIds: pressers, timer: 0.75, maxTimer: 0.75 };
  } else if (match.pressTrap) {
    match.pressTrap.timer = (match.pressTrap.timer ?? 0) - dt;
    if (match.pressTrap.timer <= 0) match.pressTrap = null;
  }

  for (const t of ['home', 'away']) {
    const gk = players.find((p) => p.team === t && p.role === 'GK');
    const act = gk ? stepGoalkeeperAI(gk, ball, t === 'home' ? 1 : -1, dt, match, audio) : null;
    if (act === 'parry' || act === 'catch') match.onGoalkeeperSave(gk, act);
  }

  const hf = (TACTIC_MODES[match.homeTactic] ?? TACTIC_MODES.balanced).staminaFactor;
  for (const p of home) {
    if (p.role === 'GK' || p.id === match.controlledId) continue;
    p.makingRun = false; p.pressRole = null;
    if (ball.passTargetId === p.id && ball.ownerId === null) steerPlayerToward(p, ball.x + ball.vx * 0.22, ball.y + ball.vy * 0.22, dt, p.stamina > 25, false, hf);
    else if (homeHas) {
      const r = computeOffBallRun(p, virtualCarrier, away, 1, p.id === match.triggeredRunId && match.triggeredRunTimer > 0);
      p.makingRun = r.makingRun; p.runTargetX = r.x; p.runTargetY = r.y;
      steerPlayerToward(p, r.x, r.y, dt, r.makingRun && p.stamina > 30, false, hf);
    } else {
      const tk = hPress.get(p.id); p.pressRole = tk?.role ?? null;
      steerPlayerToward(p, tk ? tk.x : p.anchorX, tk ? tk.y : p.anchorY, dt, Boolean(tk?.sprint), tk?.role === 'press', hf);
    }
  }

  const af = (TACTIC_MODES[match.awayTactic] ?? TACTIC_MODES.balanced).staminaFactor;
  for (const p of away) {
    if (p.role === 'GK') continue;
    p.makingRun = false; p.pressRole = null;
    if (ball.ownerId === p.id) stepAwayBallCarrier(p, away, home, ball, match, dt, rng, audio);
    else if (ball.passTargetId === p.id && ball.ownerId === null) steerPlayerToward(p, ball.x + ball.vx * 0.22, ball.y + ball.vy * 0.22, dt, p.stamina > 25, false, af);
    else if (awayHas) {
      const r = computeOffBallRun(p, virtualCarrier, home, -1, false);
      p.makingRun = r.makingRun; p.runTargetX = r.x; p.runTargetY = r.y;
      steerPlayerToward(p, r.x, r.y, dt, r.makingRun && p.stamina > 34, false, af);
    } else {
      const tk = aPress.get(p.id); p.pressRole = tk?.role ?? null;
      steerPlayerToward(p, tk ? tk.x : p.anchorX, tk ? tk.y : p.anchorY, dt, Boolean(tk?.sprint), tk?.role === 'press', af);
      if (tk?.role === 'press' && owner?.team === 'home' && p.tackleCooldown <= 0 && Math.hypot(owner.x - p.x, owner.y - p.y) < PLAYER_PHYSICS.tackleRadius * 0.86 && rng.next() < 0.085) {
        p.tackleCooldown = PLAYER_PHYSICS.tackleCooldown * 1.4; applyPressingExertion(p, 5.5); match.resolveStandingTackle(p, owner);
      }
    }
  }
}

function segmentClearance(ax, ay, bx, by, opponents) {
  const vx = bx - ax; const vy = by - ay; const l2 = vx * vx + vy * vy;
  if (l2 < 1) return 10;
  let minD = 12;
  for (const o of opponents) {
    const t = clamp(((o.x - ax) * vx + (o.y - ay) * vy) / l2, 0.08, 0.94);
    minD = Math.min(minD, Math.hypot(o.x - (ax + vx * t), o.y - (ay + vy * t)));
  }
  return minD;
}

function stepAwayBallCarrier(car, mates, opps, ball, match, dt, rng, audio) {
  const { halfLength: hl, goalHalfWidth: gw } = PITCH_DIMENSIONS;
  car.aiDecisionTimer -= dt;
  const near = opps.filter((o) => o.role !== 'GK').map((o) => [o, Math.hypot(o.x - car.x, o.y - car.y)]).sort((a, b) => a[1] - b[1])[0];
  const nearOpp = near?.[0] ?? null; const nearD = near?.[1] ?? Infinity;

  if (car.aiDecisionTimer <= 0) {
    car.aiDecisionTimer = rng.range(0.45, 0.92);
    if (car.x < -hl + 23 && Math.abs(car.y) < 17.5) {
      const ay = (car.y > 0 ? -(gw - 1.2) : (gw - 1.2)) * rng.range(0.65, 0.95);
      const ch = clamp(0.48 + Math.hypot(-hl - car.x, -car.y) * 0.015 + rng.range(-0.08, 0.14), 0.35, 0.86);
      kickRisingShot(ball, car, -hl - car.x, ay - car.y, ch, Math.sign(-car.y) * rng.range(0.35, 0.85), getStaminaAccuracyFactor(car.stamina), rng);
      match.stats.away.shots += 1; if (Math.abs(ay) < gw) match.stats.away.shotsOnTarget += 1;
      if (audio) audio.playKickSound('shot', ch);
      return;
    }
    const wantTh = car.x < 10 && rng.next() < 0.36;
    const t = findBestPassTarget(car, mates, opps, car.x - 24, car.y * 0.45, wantTh);
    if (t && (nearD < 6.8 || (t.targetX < car.x - 7 && t.quality > 0.56))) {
      const acc = getStaminaAccuracyFactor(car.stamina);
      if (wantTh && t.clearance > 2.2) { kickThroughBall(ball, car, t.targetX, t.targetY, 0.65, acc, t.receiver.id, rng); if (audio) audio.playKickSound('through', 0.65); }
      else { kickGroundPass(ball, car, t.targetX, t.targetY, 0.58, acc, t.receiver.id, rng); if (audio) audio.playKickSound('pass', 0.58); }
      match.stats.away.passesAttempted += 1;
      return;
    }
  }
  const ty = clamp(car.y * 0.86 + (nearOpp && nearD < 7.5 ? (car.y >= nearOpp.y ? 6.5 : -6.5) : 0), -PITCH_DIMENSIONS.halfWidth + 4.5, PITCH_DIMENSIONS.halfWidth - 4.5);
  steerPlayerToward(car, clamp(car.x - 12, -hl + 10, hl - 10), ty, dt, nearD > 8 && car.stamina > 45, false, 0.95);
}

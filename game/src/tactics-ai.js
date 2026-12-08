// Tactical AI: formation anchors, mid-pass off-ball runs, 1-2 overlaps, zonal press traps, and opponent playmaking.
import { FORMATIONS, PITCH_DIMENSIONS as P, PLAYER_PHYSICS as PP, TACTIC_MODES, clamp } from './match-rules.js';
import { kickGroundPass, kickLoftedCross, kickRisingShot, kickThroughBall } from './ball-physics.js';
import { steerPlayerToward } from './player-physics.js';
import { stepGoalkeeperAI } from './goalkeeper-ai.js';
import { applyPressingExertion, getStaminaAccuracyFactor } from './stamina.js';

export function assignFormationAnchors(ps, tm, fk, tk, b, has) {
  const fm = FORMATIONS[fk] ?? FORMATIONS['2-3-1'], tac = TACTIC_MODES[tk] ?? TACTIC_MODES.balanced, d = tm === 'home' ? 1 : -1, pu = has ? tac.attackPush : tac.pressLineShift;
  ps.forEach((p, i) => {
    const sl = fm.slots[i] ?? fm.slots[fm.slots.length - 1];
    if (p.role === 'GK') { p.anchorX = -d * (P.halfLength - 3.4); p.anchorY = clamp(b.y * 0.24, -P.goalHalfWidth + 0.8, P.goalHalfWidth - 0.8); return; }
    const w = p.role === 'ST' ? 1.15 : p.role === 'LW' || p.role === 'RW' ? 1 : p.role === 'CDM' ? 0.72 : 0.56;
    p.anchorX = clamp(sl.ax * d * (P.halfLength - 6) + b.x * 0.22 + d * pu * w, -P.halfLength + 6.5, P.halfLength - 6.5);
    p.anchorY = clamp(sl.ay * (P.halfWidth - 4.5) + b.y * (p.role === 'LW' || p.role === 'RW' ? 0.14 : 0.22), -P.halfWidth + 3.2, P.halfWidth - 3.2);
  });
}

export function computeOffBallRun(p, car, os, d, trig) {
  const { halfLength: hl, halfWidth: hw } = P;
  if (!car || p.role === 'GK') return { x: p.anchorX, y: p.anchorY, makingRun: false };
  let oX = d * (hl - 12), f = false;
  for (const o of os) if (o.role !== 'GK' && (!f || (d > 0 ? o.x > oX : o.x < oX))) { oX = o.x; f = true; }
  if (trig) return { x: clamp(car.x + d * 23, -hl + 7, hl - 5.5), y: clamp(p.anchorY + (p.y > 0 ? 3.5 : -3.5), -hw + 3.5, hw - 3.5), makingRun: true };
  if (p.role === 'ST') { const sx = clamp(oX + d * 3.8, -hl + 10, hl - 6.5); return { x: clamp(Math.max(d * sx, d * (car.x + d * 14)) * d, -hl + 8, hl - 6), y: clamp(car.y > 4 ? -6.5 : car.y < -4 ? 6.5 : p.anchorY >= 0 ? 5.2 : -5.2, -14, 14), makingRun: p.stamina > 24 }; }
  if (p.role === 'LW' || p.role === 'RW') { const ws = p.role === 'LW' ? -1 : 1, bs = Math.sign(car.y) === ws; return { x: clamp(car.x + d * (bs ? 16.5 : 13), -hl + 8, hl - 6.5), y: clamp(ws * (bs ? 22.5 : 15.5), -hw + 3, hw - 3), makingRun: d * car.x > -18 && p.stamina > 30 }; }
  if (p.role === 'CDM') return { x: clamp(car.x - d * 10.5, -hl + 12, hl - 18), y: clamp(car.y * 0.35, -12, 12), makingRun: false };
  return { x: clamp(car.x - d * 22, -hl + 10, d > 0 ? 6 : -6), y: p.anchorY, makingRun: false };
}

export function computeZonalPress(ps, os, b, tm, tk, cid, sid) {
  const tac = TACTIC_MODES[tk] ?? TACTIC_MODES.balanced, d = tm === 'home' ? 1 : -1, map = new Map();
  let pid = null, pD = Infinity;
  for (const p of ps) { if (p.role === 'GK' || p.id === cid) continue; const dd = Math.hypot(p.x - b.x, p.y - b.y); if (dd < pD) { pD = dd; pid = p.id; } }
  const car = os.find((o) => o.id === b.ownerId) ?? null;
  for (const p of ps) {
    if (p.role === 'GK' || p.id === cid) continue;
    if ((p.id === pid && (tm === 'away' || sid === p.id || pD < tac.pressRadius * 0.58)) || p.id === sid) {
      const gx = -d * P.halfLength - b.x, gy = -b.y * 0.45, l = Math.hypot(gx, gy) || 1;
      map.set(p.id, { x: b.x + (gx / l) * 1.15, y: b.y + (gy / l) * 1.15, role: 'press', sprint: p.stamina > 28 && pD < tac.pressRadius }); continue;
    }
    let mk = null, bD = 18;
    for (const o of os) { if (o.role === 'GK' || o.id === b.ownerId) continue; const dz = Math.hypot(o.x - p.anchorX, o.y - p.anchorY); if (dz < bD) { bD = dz; mk = o; } }
    map.set(p.id, mk && car ? { x: clamp(mk.x * 0.72 + b.x * 0.28 - d * 1.6, -P.halfLength + 6, P.halfLength - 6), y: clamp(mk.y * 0.76 + b.y * 0.24, -P.halfWidth + 2.5, P.halfWidth - 2.5), role: 'cover', markId: mk.id, sprint: false } : { x: p.anchorX, y: p.anchorY, role: 'hold', sprint: false });
  }
  return map;
}

export function findBestPassTarget(pas, ms, os, ax, ay, thru = false) {
  const ad = Math.hypot(ax - pas.x, ay - pas.y) || 1, anx = (ax - pas.x) / ad, any = (ay - pas.y) / ad, dir = pas.team === 'home' ? 1 : -1;
  let best = null, bs = -Infinity;
  for (const m of ms) {
    if (m.id === pas.id) continue;
    const tx = clamp(m.x + m.vx * (thru ? 0.62 : 0.24) + (thru ? dir * 6.8 : 0), -P.halfLength + 4.5, P.halfLength - 4.5), ty = clamp(m.y + m.vy * (thru ? 0.62 : 0.24), -P.halfWidth + 2.8, P.halfWidth - 2.8);
    const d = Math.hypot(tx - pas.x, ty - pas.y); if (d < 4 || d > 58) continue;
    const al = ((tx - pas.x) / d) * anx + ((ty - pas.y) / d) * any; if (al < 0.2) continue;
    const cl = measurePassClearance(pas.x, pas.y, tx, ty, os), sc = al * 2.4 + Math.min(4.5, cl) * 0.34 + ((tx - pas.x) * dir) * (thru ? 0.048 : 0.018) - Math.abs(d - (thru ? 24 : 17)) * 0.015 - (m.role === 'GK' ? 0.55 : 0) + (m.makingRun ? 0.46 : 0);
    if (sc > bs) { bs = sc; best = { receiver: m, targetX: tx, targetY: ty, clearance: cl, quality: clamp((cl / 4.2) * 0.6 + al * 0.4, 0, 1), isThrough: thru }; }
  }
  return best;
}

export function stepTeamAI(m, dt, rng, au) {
  const { ball: b, players: ps } = m, hm = ps.filter((p) => p.team === 'home'), aw = ps.filter((p) => p.team === 'away'), ow = ps.find((p) => p.id === b.ownerId) ?? null;
  const hH = ow ? ow.team === 'home' : b.lastTouchTeam === 'home', aH = ow ? ow.team === 'away' : b.lastTouchTeam === 'away', vC = ow ?? { x: b.x, y: b.y };
  assignFormationAnchors(hm, 'home', m.homeFormation, m.homeTactic, b, hH); assignFormationAnchors(aw, 'away', m.awayFormation, m.awayTactic, b, aH);
  m.secondPressPlayerId = !hH && m.secondManPressActive ? (hm.filter((p) => p.role !== 'GK' && p.id !== m.controlledId).sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0]?.id ?? null) : null;
  const hP = !hH ? computeZonalPress(hm, aw, b, 'home', m.homeTactic, m.controlledId, m.secondPressPlayerId) : new Map();
  const aP = !aH ? computeZonalPress(aw, hm, b, 'away', m.awayTactic, null, null) : new Map();
  m.pressAssignments = new Map([...hP.entries(), ...aP.entries()]);

  if (!hH && ow?.team === 'away' && (m.homeTactic === 'high-press' || m.secondManPressActive)) {
    m.pressTrap = { x: ow.x, y: ow.y, victimId: ow.id, presserIds: hm.filter((p) => p.role !== 'GK').sort((a, c) => Math.hypot(a.x - ow.x, a.y - ow.y) - Math.hypot(c.x - ow.x, c.y - ow.y)).slice(0, 2).map((p) => p.id), timer: 0.75, maxTimer: 0.75 };
  } else if (m.pressTrap && (m.pressTrap.timer = (m.pressTrap.timer ?? 0) - dt) <= 0) m.pressTrap = null;

  for (const t of ['home', 'away']) { const gk = ps.find((p) => p.team === t && p.role === 'GK'); const act = gk ? stepGoalkeeperAI(gk, b, t === 'home' ? 1 : -1, dt, m, findBestPassTarget, au) : null; if (act === 'parry' || act === 'catch') m.onGoalkeeperSave(gk, act); }
  const run = (tm, ms, os, has, pm, ff, dir) => {
    for (const p of ms) {
      if (p.role === 'GK' || (tm === 'home' && p.id === m.controlledId)) continue;
      p.makingRun = false; p.pressRole = null;
      if (tm === 'away' && b.ownerId === p.id) stepOpponentCarrier(p, ms, os, b, m, dt, rng, au);
      else if (b.passTargetId === p.id && b.ownerId === null) steerPlayerToward(p, b.x + b.vx * 0.22, b.y + b.vy * 0.22, dt, p.stamina > 25, false, ff);
      else if (has) { const r = computeOffBallRun(p, vC, os, dir, tm === 'home' && p.id === m.triggeredRunId && m.triggeredRunTimer > 0); p.makingRun = r.makingRun; p.runTargetX = r.x; p.runTargetY = r.y; steerPlayerToward(p, r.x, r.y, dt, r.makingRun && p.stamina > (dir > 0 ? 30 : 34), false, ff); }
      else {
        const tk = pm.get(p.id); p.pressRole = tk?.role ?? null;
        steerPlayerToward(p, tk ? tk.x : p.anchorX, tk ? tk.y : p.anchorY, dt, Boolean(tk?.sprint), tk?.role === 'press', ff);
        if (tm === 'away' && tk?.role === 'press' && ow?.team === 'home' && p.tackleCooldown <= 0 && Math.hypot(ow.x - p.x, ow.y - p.y) < PP.tackleRadius * 0.86 && rng.next() < 0.085) { p.tackleCooldown = PP.tackleCooldown * 1.4; applyPressingExertion(p, 5.5); m.resolveStandingTackle(p, ow, false); }
      }
    }
  };
  run('home', hm, aw, hH, hP, (TACTIC_MODES[m.homeTactic] ?? TACTIC_MODES.balanced).staminaFactor, 1);
  run('away', aw, hm, aH, aP, (TACTIC_MODES[m.awayTactic] ?? TACTIC_MODES.balanced).staminaFactor, -1);
}

function measurePassClearance(ax, ay, bx, by, os) { const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy; if (l2 < 1) return 10; let m = 12; for (const o of os) { const t = clamp(((o.x - ax) * vx + (o.y - ay) * vy) / l2, 0.08, 0.94); m = Math.min(m, Math.hypot(o.x - (ax + vx * t), o.y - (ay + vy * t))); } return m; }
function stepOpponentCarrier(car, ms, os, b, m, dt, rng, au) {
  const { halfLength: hl, goalHalfWidth: gw } = P; car.aiDecisionTimer -= dt;
  const near = os.filter((o) => o.role !== 'GK').map((o) => [o, Math.hypot(o.x - car.x, o.y - car.y)]).sort((a, c) => a[1] - c[1])[0], nO = near?.[0] ?? null, nD = near?.[1] ?? Infinity;
  if (car.aiDecisionTimer <= 0) {
    car.aiDecisionTimer = rng.range(0.45, 0.9);
    if (car.x < -hl + 23 && Math.abs(car.y) < 17.5) {
      const ay = (car.y > 0 ? -(gw - 1.1) : gw - 1.1) * rng.range(0.65, 0.95), ch = clamp(0.48 + Math.hypot(-hl - car.x, -car.y) * 0.015 + rng.range(-0.08, 0.14), 0.35, 0.88);
      kickRisingShot(b, car, -hl - car.x, ay - car.y, ch, Math.sign(-car.y) * rng.range(0.35, 0.85), getStaminaAccuracyFactor(car.stamina), rng, false);
      car.kickAnim = 0.28; m.stats.away.shots++; if (Math.abs(ay) < gw) m.stats.away.shotsOnTarget++; au?.playKickSound('shot', ch); return;
    }
    if (car.x < -hl + 26 && Math.abs(car.y) > 17 && rng.next() < 0.42) {
      const st = ms.find((x) => x.role === 'ST');
      if (st) { kickLoftedCross(b, car, -hl + 11, clamp(st.y * 0.5, -5, 5), 0.62, getStaminaAccuracyFactor(car.stamina), st.id, rng); car.kickAnim = 0.28; m.stats.away.passesAttempted++; au?.playKickSound('cross', 0.65); return; }
    }
    const wT = car.x < 10 && rng.next() < 0.36, t = findBestPassTarget(car, ms, os, car.x - 24, car.y * 0.45, wT);
    if (t && (nD < 6.8 || (t.targetX < car.x - 7 && t.quality > 0.56))) {
      const acc = getStaminaAccuracyFactor(car.stamina);
      if (wT && t.clearance > 2.2) { kickThroughBall(b, car, t.targetX, t.targetY, 0.65, acc, t.receiver.id, rng); au?.playKickSound('through', 0.65); }
      else { kickGroundPass(b, car, t.targetX, t.targetY, 0.58, acc, t.receiver.id, rng); au?.playKickSound('pass', 0.58); }
      car.kickAnim = 0.24; m.stats.away.passesAttempted++; return;
    }
  }
  steerPlayerToward(car, clamp(car.x - 12, -hl + 10, hl - 10), clamp(car.y * 0.86 + (nO && nD < 7.5 ? (car.y >= nO.y ? 6.5 : -6.5) : 0), -P.halfWidth + 4.5, P.halfWidth - 4.5), dt, nD > 8 && car.stamina > 45, false, 0.95);
}

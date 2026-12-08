// 3D tactical turf overlays: Pass-Chain buildup trail, zonal cover links, press-trap rings, fatigue rings, and off-ball run arrows.
import * as T from 'three';
import { clamp } from './match-rules.js';

export function createTacticalOverlays3D(scene) {
  const bas = (color, opacity) => new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: T.DoubleSide });
  const ring = (ri, ro, seg, col, op) => { const m = new T.Mesh(new T.RingGeometry(ri, ro, seg), bas(col, op)); m.rotation.x = -1.571; return m; };
  const strip = (col, op) => { const g = new T.PlaneGeometry(1, 1); g.rotateX(-1.571); return new T.Mesh(g, bas(col, op)); };
  const arrow = (col, op) => { const g = new T.Group(), m = bas(col, op), sh = new T.PlaneGeometry(1, 1), hd = new T.ConeGeometry(0.92, 1.55, 3); sh.rotateX(-1.571); hd.rotateX(1.571); g.userData = { mat: m, shaft: new T.Mesh(sh, m), head: new T.Mesh(hd, m) }; g.add(g.userData.shaft, g.userData.head); return g; };
  const group = new T.Group(), actG = new T.Group(); actG.add(ring(1.24, 1.48, 32, 0xfde047, 0.94));
  const stArc = new T.Mesh(createStaminaArcGeometry(1.54, 1.88, Math.PI * 1.6), bas(0x34d399, 0.94)); stArc.rotation.x = -1.571; actG.add(stArc);
  const aimA = new T.Group(), tg = new T.ConeGeometry(0.42, 0.84, 3); tg.rotateX(1.571);
  const tri = new T.Mesh(tg, bas(0xfde047, 0.94)); tri.position.set(0, 0.02, 2.3); aimA.add(tri); actG.add(aimA); group.add(actG);
  const headM = new T.Mesh(new T.ConeGeometry(0.32, 0.56, 4), bas(0xfde047, 1)); headM.rotation.x = Math.PI; group.add(headM);
  const mkA = (n, fn) => Array.from({ length: n }, () => { const o = fn(); o.visible = false; group.add(o); return o; });
  const fatR = mkA(6, () => ring(1.32, 1.68, 24, 0xef4444, 0.82)), cL = mkA(4, () => arrow(0x38bdf8, 0.72)), cN = mkA(5, () => ring(0.52, 0.95, 20, 0x7dd3fc, 0.82));
  const ptG = new T.Group(), ptD = new T.Mesh(new T.CircleGeometry(4.2, 32), bas(0xf59e0b, 0.24)), ptR = ring(3.85, 4.32, 32, 0xfb923c, 0.94), ptL = [arrow(0xfb923c, 0.92), arrow(0xfb923c, 0.92)];
  ptG.visible = false; ptD.rotation.x = -1.571; ptG.add(ptD, ptR, ...ptL); group.add(ptG);
  const cov = mkA(3, () => strip(0x38bdf8, 0.34)), pR = ring(1.32, 1.68, 28, 0xfde047, 0.92), pL = arrow(0xfde047, 0.88), runA = mkA(4, () => arrow(0xfde047, 0.9));
  pR.visible = pL.visible = false; group.add(pR, pL); scene.add(group);
  return { group, actG, stArc, aimA, headM, fatR, cL, cN, ptG, ptD, ptR, ptL, cov, pR, pL, runA };
}

export function syncTacticalOverlays3D(ov, m, t, hideAll = false) {
  const hide = hideAll || ['kickoff_menu', 'fulltime', 'goal_celebration', 'goal_replay'].includes(m.phase);
  ov.group.visible = !hide; if (hide) return;
  const { actG, stArc, aimA, headM, fatR, cL, cN, ptG, ptD, ptR, ptL, cov, pR, pL, runA } = ov, posA = positionTacticalArrow;
  const act = m.players.find((p) => p.id === m.controlledId) ?? null, ow = m.players.find((p) => p.id === m.ball.ownerId) ?? null;
  if (act) {
    actG.visible = headM.visible = true; actG.position.set(act.x, 0.055, act.y);
    const r = clamp(act.stamina / 100, 0, 1); stArc.material.color.setHex(r > 0.45 ? 0x34d399 : r > 0.24 ? 0xf59e0b : 0xef4444);
    updateStaminaArcGeometry(stArc.geometry, 1.54, 1.88, Math.max(0.08, r) * 5.184); aimA.rotation.y = Math.atan2(m.aimWorldX - act.x, m.aimWorldY - act.y);
    headM.position.set(act.x, 3.9 + Math.sin(t * 5.2) * 0.16, act.y);
  } else actG.visible = headM.visible = false;

  let fi = 0;
  for (const p of m.players) { if (p.role === 'GK' || p.id === m.controlledId || p.stamina >= 32 || fi >= 6) continue; const rg = fatR[fi++]; rg.visible = true; rg.position.set(p.x, 0.05, p.y); rg.material.color.setHex(p.stamina < 24 ? 0xef4444 : 0xf59e0b); rg.material.opacity = 0.65 + Math.sin(t * 7 + fi) * 0.22; }
  for (let i = fi; i < 6; i++) fatR[i].visible = false;

  const trl = m.tacticalOverlay ? (m.passChainTrail ?? []) : [];
  for (let i = 0; i < 4; i++) { const sg = trl[i], ln = cL[i]; if (sg) { ln.visible = true; posA(ln, sg.fromX, sg.fromY, sg.toX, sg.toY, 0.52, 0.052, 0xfde047, clamp(1 - sg.age / 7.5, 0.44, 0.94) * (0.66 + 0.14 * i)); } else ln.visible = false; }
  for (let i = 0; i < 5; i++) { const nd = cN[i], pt = i === 0 ? trl[0] && { x: trl[0].fromX, y: trl[0].fromY } : trl[i - 1] && { x: trl[i - 1].toX, y: trl[i - 1].toY }; if (pt) { nd.visible = true; nd.position.set(pt.x, 0.054, pt.y); nd.material.opacity = 0.62 + i * 0.1; } else nd.visible = false; }

  if (m.tacticalOverlay && m.pressTrap) {
    const tr = m.pressTrap, a = tr.timer != null ? clamp(tr.timer / 0.35, 0.22, 1) : 1;
    ptG.visible = true; ptR.position.set(tr.x, 0.055, tr.y); ptR.scale.setScalar(1 + Math.sin(t * 6) * 0.04); ptR.material.opacity = 0.94 * a; ptD.position.set(tr.x, 0.045, tr.y); ptD.material.opacity = 0.26 * a;
    for (let i = 0; i < 2; i++) { const pr = m.players.find((p) => p.id === tr.presserIds[i]), ln = ptL[i]; if (pr) { ln.visible = true; posA(ln, pr.x, pr.y, tr.x, tr.y, 0.58, 0.06, 0xfb923c, 0.92 * a); } else ln.visible = false; }
    const sup = m.players.filter((p) => p.team === 'home' && p.role !== 'GK' && !tr.presserIds.includes(p.id)).sort((x, y) => x.y - y.y);
    for (let i = 0; i < 3; i++) { const a0 = sup[i], a1 = sup[i + 1], lk = cov[i]; if (a0 && a1) { lk.visible = true; positionTacticalStrip(lk, a0.x, a0.y, a1.x, a1.y, 0.16, 0.046); } else lk.visible = false; }
  } else { ptG.visible = false; for (const lk of cov) lk.visible = false; }

  let sp = false;
  const setP = (x1, y1, x2, y2, col, w) => { sp = true; pR.position.set(x2, 0.058, y2); pR.material.color.setHex(col); posA(pL, x1, y1, x2, y2, w, 0.058, col, 0.92); };
  if (m.phase === 'set_piece' && m.pendingRestart?.interactive) { const tk = act ?? m.players.find((p) => p.team === 'home' && p.role !== 'GK'); if (tk) setP(tk.x, tk.y, m.aimWorldX, m.aimWorldY, 0x38bdf8, 0.48); }
  else if (m.tacticalOverlay && m.passPreview && ow?.team === 'home') setP(ow.x, ow.y, m.passPreview.targetX, m.passPreview.targetY, m.passPreview.isThrough ? 0x38bdf8 : 0xfde047, 0.48);
  else if (m.tacticalOverlay && m.ball.ownerId === null && m.ball.passTargetId && ['pass', 'through', 'cross'].includes(m.ball.kind)) { const rc = m.players.find((p) => p.id === m.ball.passTargetId); if (rc) setP(m.ball.x, m.ball.y, rc.x, rc.y, m.ball.kind === 'through' ? 0x38bdf8 : m.ball.kind === 'cross' ? 0x7dd3fc : 0xfde047, 0.52); }
  pR.visible = pL.visible = sp;

  let ri = 0;
  if (m.tacticalOverlay && (ow?.team === 'home' || m.ball.lastTouchTeam === 'home')) {
    for (const p of m.players) {
      if (p.team !== 'home' || !p.makingRun || p.id === ow?.id || ri >= 4) continue;
      const dx = p.runTargetX - p.x, dy = p.runTargetY - p.y, d = Math.hypot(dx, dy); if (d < 2.2) continue;
      const tm = Math.min(d, 10.5), ar = runA[ri++]; ar.visible = true; posA(ar, p.x, p.y, p.x + (dx / d) * tm, p.y + (dy / d) * tm, 0.52, 0.056, 0xfde047, 0.92);
    }
  }
  for (let i = ri; i < 4; i++) runA[i].visible = false;
}

function positionTacticalStrip(m, x1, y1, x2, y2, w, y) { const dx = x2 - x1, dy = y2 - y1; m.position.set((x1 + x2) / 2, y, (y1 + y2) / 2); m.scale.set(w, 1, Math.max(0.2, Math.hypot(dx, dy) - 1.6)); m.rotation.y = Math.atan2(dx, dy); }
function positionTacticalArrow(g, x1, y1, x2, y2, w, y, col, op) { const dx = x2 - x1, dy = y2 - y1, l = Math.max(0.8, Math.hypot(dx, dy) - 1.9), { mat, shaft, head } = g.userData, sL = Math.max(0.2, l - 1.2); mat.color.setHex(col); mat.opacity = op; g.position.set(x1, y, y1); g.rotation.y = Math.atan2(dx, dy); shaft.scale.set(w, 1, sL); shaft.position.set(0, 0, 1 + sL / 2); head.scale.set(w * 2.15, 0.12, 1.2); head.position.set(0, 0.02, 1 + sL + 0.6); }
function createStaminaArcGeometry(ri, ro, sw) { const g = new T.BufferGeometry(), idx = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(29 * 6), 3)); for (let i = 0; i < 28; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx); updateStaminaArcGeometry(g, ri, ro, sw); return g; }
function updateStaminaArcGeometry(g, ri, ro, sw) { const a = g.attributes.position.array, st = -sw / 2; for (let i = 0; i <= 28; i++) { const ang = st + (i / 28) * sw, c = Math.cos(ang), s = Math.sin(ang), k = i * 6; a[k] = c * ri; a[k + 1] = s * ri; a[k + 2] = 0; a[k + 3] = c * ro; a[k + 4] = s * ro; a[k + 5] = 0; } g.attributes.position.needsUpdate = true; }

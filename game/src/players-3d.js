// Sculpted articulated 3D footballers, numbered club kits, 3D match ball with
// ground shadow & volumetric rising-shot trajectory ribbon, and 3D tactical turf overlays.
import * as T from 'three';
import { BALL_PHYSICS as B, getClubSpec, clamp } from './config.js';

const msh = (g, m, cast = false) => { const o = new T.Mesh(g, m); if (cast) o.castShadow = true; return o; };
const std = (color, roughness = 0.6, x = null) => new T.MeshStandardMaterial({ color, roughness, ...x });
const bas = (color, opacity = 1, x = null) => new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, ...x });
const PI = Math.PI;

export function createPlayersAndBall3D(scene, match) {
  const root = new T.Group(); scene.add(root);
  const shared = buildGeos(); const rigs = new Map();
  for (const p of match.players) { const r = buildRig(p, match, shared); rigs.set(p.id, r); root.add(r.group); }
  const ball3d = buildBallAndRibbons(); const overlays = buildOverlays();
  root.add(ball3d.group, overlays.group);
  return { root, shared, rigs, ball3d, overlays, homeClub: match.homeClub, awayClub: match.awayClub };
}

export function rebuildPlayerKits3D(e3d, _s, match) {
  for (const r of e3d.rigs.values()) e3d.root.remove(r.group);
  e3d.rigs.clear();
  for (const p of match.players) { const r = buildRig(p, match, e3d.shared); e3d.rigs.set(p.id, r); e3d.root.add(r.group); }
  e3d.homeClub = match.homeClub; e3d.awayClub = match.awayClub;
}

export function syncPlayersAndBall3D(e3d, match, t) {
  if (e3d.homeClub !== match.homeClub || e3d.awayClub !== match.awayClub) rebuildPlayerKits3D(e3d, null, match);
  const rep = match.camera3d?.replayActive ? match.camera3d.replayFrame : null;
  const sT = (match.phase === 'goal_celebration' || match.phase === 'goal_replay') ? (match.goalBanner?.scoringTeam ?? null)
    : match.phase === 'fulltime' ? (match.score.home >= match.score.away ? 'home' : 'away') : null;
  for (const ps of (rep ? rep.players : match.players)) { const rig = e3d.rigs.get(ps.id); if (rig) animRig(rig, ps, match.phase, sT, t); }
  syncBall(e3d.ball3d, rep ? rep.ball : match.ball);
  syncTacticalOverlays3D(e3d.overlays, match, t, Boolean(rep));
}

export function syncTacticalOverlays3D(ov, m, t, hideAll = false) {
  const hide = hideAll || m.phase === 'kickoff_menu' || m.phase === 'fulltime';
  ov.group.visible = !hide; if (hide) return;
  const act = m.players.find((p) => p.id === m.controlledId) ?? null;
  const ow = m.players.find((p) => p.id === m.ball.ownerId) ?? null;

  if (act) {
    ov.actG.visible = true; ov.actG.position.set(act.x, 0.055, act.y);
    const r = clamp(act.stamina / 100, 0, 1);
    ov.stArc.material.color.setHex(r > 0.45 ? 0x34d399 : r > 0.24 ? 0xf59e0b : 0xef4444);
    updArc(ov.stArc.geometry, 1.38, 1.66, Math.max(0.08, r) * PI * 1.65);
    ov.aimA.rotation.y = Math.atan2(m.aimWorldX - act.x, m.aimWorldY - act.y);
    ov.headM.position.set(act.x, 3.55 + Math.sin(t * 5.2) * 0.16, act.y); ov.headM.visible = true;
  } else ov.actG.visible = ov.headM.visible = false;

  let fi = 0;
  for (const p of m.players) {
    if (p.role === 'GK' || p.id === m.controlledId || p.stamina >= 32 || fi >= 6) continue;
    const rg = ov.fatR[fi++]; rg.visible = true; rg.position.set(p.x, 0.048, p.y);
    rg.material.color.setHex(p.stamina < 20 ? 0xef4444 : 0xf59e0b); rg.material.opacity = 0.55 + Math.sin(t * 7 + fi) * 0.2;
  }
  for (let i = fi; i < 6; i++) ov.fatR[i].visible = false;

  if (m.tacticalOverlay && m.pressTrap) {
    const tr = m.pressTrap; const a = tr.timer != null ? clamp(tr.timer / 0.35, 0.22, 1) : 1;
    ov.ptG.visible = true; ov.ptR.position.set(tr.x, 0.055, tr.y); ov.ptR.scale.setScalar(1 + Math.sin(t * 6) * 0.04); ov.ptR.material.opacity = 0.92 * a;
    ov.ptD.position.set(tr.x, 0.045, tr.y); ov.ptD.material.opacity = 0.26 * a;
    for (let i = 0; i < 2; i++) {
      const pr = m.players.find((p) => p.id === tr.presserIds[i]); const ln = ov.ptL[i];
      if (pr) { ln.visible = true; posArrow(ln, pr.x, pr.y, tr.x, tr.y, 0.5, 0.06, 0xfb923c, 0.88 * a); } else ln.visible = false;
    }
  } else ov.ptG.visible = false;

  let sp = false;
  const setPass = (x1, y1, x2, y2, col, w) => { sp = true; ov.pR.position.set(x2, 0.058, y2); ov.pR.material.color.setHex(col); posArrow(ov.pL, x1, y1, x2, y2, w, 0.058, col, 0.86); };
  if (m.phase === 'set_piece' && m.pendingRestart?.interactive) {
    const tk = act ?? m.players.find((p) => p.team === 'home' && p.role !== 'GK');
    if (tk) setPass(tk.x, tk.y, m.aimWorldX, m.aimWorldY, 0x38bdf8, 0.44);
  } else if (m.tacticalOverlay && m.passPreview && ow?.team === 'home') {
    setPass(ow.x, ow.y, m.passPreview.targetX, m.passPreview.targetY, m.passPreview.isThrough ? 0x38bdf8 : 0xfde047, 0.46);
  } else if (m.tacticalOverlay && m.ball.ownerId === null && m.ball.passTargetId && ['pass', 'through', 'cross'].includes(m.ball.kind)) {
    const rec = m.players.find((p) => p.id === m.ball.passTargetId);
    if (rec) setPass(m.ball.x, m.ball.y, rec.x, rec.y, m.ball.kind === 'through' ? 0x38bdf8 : m.ball.kind === 'cross' ? 0x7dd3fc : 0xfde047, 0.48);
  }
  ov.pR.visible = ov.pL.visible = sp;

  let ri = 0;
  if (m.tacticalOverlay && (ow?.team === 'home' || m.ball.lastTouchTeam === 'home')) {
    for (const p of m.players) {
      if (p.team !== 'home' || !p.makingRun || p.id === ow?.id || ri >= 4) continue;
      const dx = p.runTargetX - p.x; const dy = p.runTargetY - p.y; const d = Math.hypot(dx, dy); if (d < 2.2) continue;
      const trm = Math.min(d, 10.2); const arr = ov.runA[ri++]; arr.visible = true;
      posArrow(arr, p.x, p.y, p.x + (dx / d) * trm, p.y + (dy / d) * trm, 0.46, 0.056, 0xfde047, 0.88);
    }
  }
  for (let i = ri; i < 4; i++) ov.runA[i].visible = false;
}

function buildGeos() {
  return {
    torso: new T.CylinderGeometry(0.42, 0.32, 0.8, 12), pelvis: new T.BoxGeometry(0.56, 0.28, 0.36),
    shoulder: new T.SphereGeometry(0.17, 8, 8), upperArm: new T.CapsuleGeometry(0.105, 0.28, 4, 8),
    forearm: new T.CapsuleGeometry(0.088, 0.26, 4, 8), hand: new T.SphereGeometry(0.11, 8, 8),
    thigh: new T.CapsuleGeometry(0.135, 0.34, 4, 8), shin: new T.CapsuleGeometry(0.1, 0.36, 4, 8),
    boot: new T.BoxGeometry(0.2, 0.14, 0.37), neck: new T.CylinderGeometry(0.1, 0.12, 0.16, 8),
    head: new T.SphereGeometry(0.245, 14, 12), hairCap: new T.SphereGeometry(0.26, 12, 10, 0, 6.283, 0, PI * 0.56),
    hairCrest: new T.BoxGeometry(0.14, 0.14, 0.3), hairBun: new T.SphereGeometry(0.11, 8, 8), shadowDisc: new T.CircleGeometry(0.84, 18),
  };
}

function buildRig(p, match, g) {
  const c = getClubSpec(p.team === 'home' ? match.homeClub : match.awayClub); const gk = p.role === 'GK';
  const kit = makeJerseyTex(c, p.number, gk);
  const tM = new T.MeshStandardMaterial({ map: kit, emissiveMap: kit, emissive: 0xffffff, emissiveIntensity: 0.14, roughness: 0.55, metalness: 0.05 });
  const slM = std(gk ? c.gkPrimary : c.primary, 0.58); const shM = std(gk ? c.gkSecondary : c.shorts, 0.65);
  const soM = std(gk ? c.gkPrimary : c.socks, 0.7); const skM = std(p.skin, 0.56); const hrM = std(p.hair, 0.8);
  const glM = std(gk ? '#FDE047' : p.skin, 0.42); const btM = std(gk ? '#1E293B' : '#0F172A', 0.35, { metalness: 0.15 });

  const group = new T.Group(); const rigRoot = new T.Group(); rigRoot.scale.setScalar(1.7); group.add(rigRoot);
  const py = (o, y) => { o.position.y = y; return o; };
  const contact = py(msh(g.shadowDisc, bas(0x051408, 0.38)), 0.03); contact.rotation.x = -PI / 2; group.add(contact);
  const pelvis = py(new T.Group(), 0.94); rigRoot.add(pelvis); pelvis.add(msh(g.pelvis, shM, true));
  const torsoG = py(new T.Group(), 0.14); pelvis.add(torsoG);
  const tm = py(msh(g.torso, tM, true), 0.38); tm.rotation.y = PI; torsoG.add(tm);
  const headG = py(new T.Group(), 0.84); torsoG.add(headG);
  const hr = msh(g.hairCap, hrM); hr.position.set(0, 0.27, -0.02); headG.add(py(msh(g.neck, skM), 0.04), py(msh(g.head, skM, true), 0.24), hr);
  if (p.hairStyle === 2) { const cr = msh(g.hairCrest, hrM); cr.position.set(0, 0.45, 0.02); headG.add(cr); }
  else if (p.hairStyle === 3) { const bn = msh(g.hairBun, hrM); bn.position.set(0, 0.32, -0.24); headG.add(bn); }
  const mkA = (s) => {
    const sh = new T.Group(); sh.position.set(s * 0.44, 0.68, 0); const hn = py(msh(g.hand, glM), -0.66); hn.scale.setScalar(gk ? 1.38 : 0.9);
    sh.add(msh(g.shoulder, slM), py(msh(g.upperArm, slM, true), -0.18), py(msh(g.forearm, skM, true), -0.46), hn); torsoG.add(sh); return sh;
  };
  const mkL = (s) => {
    const hip = new T.Group(); hip.position.set(s * 0.17, -0.04, 0); const kn = py(new T.Group(), -0.44);
    const bt = msh(g.boot, btM, true); bt.position.set(0, -0.44, 0.09); kn.add(py(msh(g.shin, soM, true), -0.22), bt);
    hip.add(py(msh(g.thigh, shM, true), -0.22), kn); pelvis.add(hip); return { hip, knee: kn };
  };
  return { group, rigRoot, pelvis, torsoG, leftArm: mkA(-1), rightArm: mkA(1), leftLeg: mkL(-1), rightLeg: mkL(1), contact };
}

function makeJerseyTex(c, num, gk) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const ctx = cv.getContext('2d');
  const p = gk ? c.gkPrimary : c.primary; const s = gk ? c.gkSecondary : c.secondary;
  ctx.fillStyle = p; ctx.fillRect(0, 0, 256, 128); ctx.fillStyle = s;
  if (gk) { ctx.fillRect(0, 0, 256, 20); ctx.fillRect(0, 96, 256, 32); }
  else if (c.pattern === 'sash') for (const o of [0, 128]) { ctx.beginPath(); ctx.moveTo(o, 128); ctx.lineTo(o + 100, 0); ctx.lineTo(o + 148, 0); ctx.lineTo(o + 48, 128); ctx.closePath(); ctx.fill(); }
  else if (c.pattern === 'chevron') { ctx.fillRect(0, 32, 256, 26); ctx.fillStyle = '#0F172A'; ctx.fillRect(0, 58, 256, 7); }
  else if (c.pattern === 'stripes') for (let x = 8; x < 256; x += 32) ctx.fillRect(x, 0, 14, 128);
  else ctx.fillRect(0, 38, 256, 24);
  ctx.fillStyle = s; ctx.fillRect(0, 0, 256, 10);
  const dk = ['#1E293B', '#0FA388', '#D92672', '#10B981'].includes(p); const ns = String(num);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = dk ? '#FFF' : '#0B1320'; ctx.strokeStyle = dk ? '#0B1320' : '#FFF';
  ctx.font = '900 54px "Trebuchet MS",sans-serif'; ctx.lineWidth = 6; ctx.strokeText(ns, 128, 68); ctx.fillText(ns, 128, 68);
  ctx.font = '900 32px "Trebuchet MS",sans-serif'; ctx.lineWidth = 4; ctx.strokeText(ns, 0, 62); ctx.fillText(ns, 0, 62); ctx.strokeText(ns, 256, 62); ctx.fillText(ns, 256, 62);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; return t;
}

function animRig(r, p, ph, sT, t) {
  r.group.position.set(p.x, 0, p.y); r.rigRoot.rotation.set(0, PI * 0.5 - p.facing, 0);
  r.pelvis.position.set(0, 0.94, 0); r.pelvis.rotation.set(0, 0, 0); r.torsoG.rotation.set(0, 0, 0);
  r.leftArm.rotation.set(0, 0, 0.14); r.rightArm.rotation.set(0, 0, -0.14);
  r.leftLeg.hip.rotation.set(0, 0, 0); r.leftLeg.knee.rotation.set(0, 0, 0); r.rightLeg.hip.rotation.set(0, 0, 0); r.rightLeg.knee.rotation.set(0, 0, 0);
  r.contact.scale.set(1, 1, 1);

  if (p.diveTimer > 0) {
    r.pelvis.position.y = 0.56 + Math.sin(clamp(1 - p.diveTimer / (p.diveDuration || 0.8), 0, 1) * PI) * 0.95; r.pelvis.rotation.x = 1.38;
    r.leftArm.rotation.set(-2.95, 0, 0.12); r.rightArm.rotation.set(-2.95, 0, -0.12); r.leftLeg.hip.rotation.x = 0.25; r.rightLeg.hip.rotation.x = -0.18; r.contact.scale.set(1.5, 1.5, 1); return;
  }
  if (p.slideTimer > 0) {
    r.pelvis.position.y = 0.34; r.pelvis.rotation.x = -1.18; r.torsoG.rotation.x = 0.35;
    r.rightLeg.hip.rotation.x = -0.42; r.rightLeg.knee.rotation.x = 0.08; r.leftLeg.hip.rotation.x = -0.12; r.leftLeg.knee.rotation.x = 1.25;
    r.leftArm.rotation.set(0.4, 0, 0.65); r.rightArm.rotation.set(-0.5, 0, -0.55); r.contact.scale.set(1.4, 1.4, 1); return;
  }
  if (ph === 'goal_celebration' || ph === 'fulltime') {
    if (!sT || p.team === sT) {
      const hop = Math.abs(Math.sin(p.celebratePhase || t * 7)); r.pelvis.position.y = 0.94 + hop * 0.4;
      r.leftArm.rotation.set(-2.55, 0, 0.48); r.rightArm.rotation.set(-2.55, 0, -0.48); r.leftLeg.hip.rotation.x = -hop * 0.35; r.rightLeg.hip.rotation.x = hop * 0.35;
    } else { r.torsoG.rotation.x = 0.24; r.leftArm.rotation.set(0.18, 0, 0.32); r.rightArm.rotation.set(0.18, 0, -0.32); }
    return;
  }
  const run = clamp(Math.hypot(p.vx, p.vy) / 11, 0, 1.25); const sw = Math.sin(p.stridePhase) * 0.78 * run;
  r.pelvis.position.y = 0.94 + Math.abs(Math.cos(p.stridePhase)) * 0.11 * run + (p.jumpTimer > 0 ? Math.sin((p.jumpTimer / 0.42) * PI) * 0.78 : 0);
  r.torsoG.rotation.x = (p.isSprinting ? 0.28 : 0.12) * run;
  r.leftLeg.hip.rotation.x = sw; r.leftLeg.knee.rotation.x = Math.max(0, -sw * 0.95);
  r.rightLeg.hip.rotation.x = -sw; r.rightLeg.knee.rotation.x = Math.max(0, sw * 0.95);
  r.leftArm.rotation.x = -sw * 0.85; r.rightArm.rotation.x = sw * 0.85;
  if (p.kickAnim > 0) { const k = Math.sin((p.kickAnim / 0.28) * PI); r.rightLeg.hip.rotation.x = -1.15 * k; r.rightLeg.knee.rotation.x = 0.32 * (1 - k); r.leftArm.rotation.set(-0.6 * k, 0, 0.55 * k); r.torsoG.rotation.x = -0.18 * k; }
}

function buildBallAndRibbons() {
  const group = new T.Group(); const bt = makeBallTex();
  const ballMesh = msh(new T.SphereGeometry(B.radius * 1.48, 22, 18), new T.MeshStandardMaterial({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.28, metalness: 0.08 }), true);
  const halo = msh(new T.SphereGeometry(B.radius * 1.82, 16, 12), bas(0xfef08a, 0.15, { blending: T.AdditiveBlending }));
  const shadow = msh(new T.CircleGeometry(B.radius * 1.85, 18), bas(0x040d07, 0.58)); shadow.rotation.x = -PI / 2;
  const maxP = B.trailMaxPoints; const idx = []; for (let i = 0; i < maxP - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const mkR = (m) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(maxP * 6), 3)); g.setIndex(idx); const o = msh(g, m); o.frustumCulled = false; return o; };
  const ribbon = mkR(bas(0xfde047, 0.82, { side: T.DoubleSide, blending: T.AdditiveBlending }));
  const groundRibbon = mkR(bas(0x041207, 0.54, { side: T.DoubleSide }));
  group.add(ballMesh, halo, shadow, ribbon, groundRibbon);
  return { group, ballMesh, halo, shadow, ribbon, groundRibbon, ax: new T.Vector3(), q: new T.Quaternion() };
}

function makeBallTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const ctx = c.getContext('2d');
  ctx.fillStyle = '#F8FAFC'; ctx.fillRect(0, 0, 256, 128); ctx.fillStyle = '#090F1E'; ctx.strokeStyle = '#64748B'; ctx.lineWidth = 2.4;
  for (const [cx, cy] of [[32, 36], [96, 36], [160, 36], [224, 36], [64, 92], [128, 92], [192, 92], [0, 92], [256, 92], [128, 12], [128, 118]]) {
    ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 - 1.571; const px = cx + Math.cos(a) * 19; const py = cy + Math.sin(a) * 19; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.strokeStyle = '#F59E0B'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(256, 64); ctx.stroke();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

function syncBall(b3d, b) {
  const r = B.radius * 1.48;
  b3d.ballMesh.position.set(b.x, r + b.z, b.y); b3d.halo.position.copy(b3d.ballMesh.position);
  b3d.halo.visible = ['shot', 'through', 'cross'].includes(b.kind) || b.z > 0.4;
  b3d.halo.material.color.setHex(b.kind === 'shot' ? 0xf59e0b : b.kind === 'through' ? 0x38bdf8 : b.kind === 'cross' ? 0x7dd3fc : 0xfef08a);
  const al = Math.hypot(b.rollAxisX, b.rollAxisY) || 1;
  b3d.ax.set(b.rollAxisX / al, 0, b.rollAxisY / al); b3d.q.setFromAxisAngle(b3d.ax, b.rollAngle); b3d.ballMesh.quaternion.copy(b3d.q);
  b3d.shadow.position.set(b.x, 0.04, b.y); b3d.shadow.scale.setScalar(clamp(1 - b.z * 0.075, 0.44, 1)); b3d.shadow.material.opacity = clamp(0.62 - b.z * 0.04, 0.28, 0.62);

  const pts = b.trail; if (!pts || pts.length < 2) { b3d.ribbon.visible = b3d.groundRibbon.visible = false; return; }
  b3d.ribbon.visible = true;
  b3d.ribbon.material.color.setHex(b.kind === 'shot' ? 0xf59e0b : b.kind === 'through' ? 0x38bdf8 : b.kind === 'cross' ? 0x7dd3fc : 0xf8fafc);
  b3d.ribbon.material.opacity = b.kind === 'shot' ? 0.9 : 0.78;
  const pos = b3d.ribbon.geometry.attributes.position.array; const gp = b3d.groundRibbon.geometry.attributes.position.array; let maxZ = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]; const np = pts[Math.min(pts.length - 1, i + 1)]; const pp = pts[Math.max(0, i - 1)];
    const tx = np.x - pp.x; const tz = np.y - pp.y; const tl = Math.hypot(tx, tz) || 1; const nx = -tz / tl; const nz = tx / tl;
    const hw = (b.kind === 'shot' ? 0.62 : 0.42) * (0.2 + 0.8 * (i / (pts.length - 1))); const gw = hw * 0.8; const k = i * 6;
    if (p.z > maxZ) maxZ = p.z;
    pos[k] = p.x + nx * hw; pos[k + 1] = r + p.z; pos[k + 2] = p.y + nz * hw; pos[k + 3] = p.x - nx * hw; pos[k + 4] = r + p.z; pos[k + 5] = p.y - nz * hw;
    gp[k] = p.x + nx * gw; gp[k + 1] = 0.042; gp[k + 2] = p.y + nz * gw; gp[k + 3] = p.x - nx * gw; gp[k + 4] = 0.042; gp[k + 5] = p.y - nz * gw;
  }
  b3d.ribbon.geometry.setDrawRange(0, (pts.length - 1) * 6); b3d.ribbon.geometry.attributes.position.needsUpdate = true;
  b3d.groundRibbon.visible = maxZ > 0.6;
  if (b3d.groundRibbon.visible) { b3d.groundRibbon.geometry.setDrawRange(0, (pts.length - 1) * 6); b3d.groundRibbon.geometry.attributes.position.needsUpdate = true; }
}

function buildOverlays() {
  const group = new T.Group(); const actG = new T.Group();
  const mkR = (ri, ro, seg, col, op) => { const m = msh(new T.RingGeometry(ri, ro, seg), bas(col, op, { side: T.DoubleSide })); m.rotation.x = -PI / 2; return m; };
  actG.add(mkR(1.24, 1.46, 32, 0xfde047, 0.94));
  const stArc = msh(mkArc(1.52, 1.84, PI * 1.6), bas(0x34d399, 0.94, { side: T.DoubleSide })); stArc.rotation.x = -PI / 2; actG.add(stArc);
  const aimA = new T.Group(); const tg = new T.ConeGeometry(0.4, 0.82, 3); tg.rotateX(PI / 2);
  const tri = msh(tg, bas(0xfde047, 0.94)); tri.position.set(0, 0.02, 2.25); aimA.add(tri); actG.add(aimA); group.add(actG);
  const headM = msh(new T.ConeGeometry(0.32, 0.54, 4), bas(0xfde047)); headM.rotation.x = PI; group.add(headM);
  const fatR = Array.from({ length: 6 }, () => { const r = mkR(1.3, 1.58, 24, 0xef4444, 0.72); r.visible = false; group.add(r); return r; });
  const ptG = new T.Group(); ptG.visible = false;
  const ptD = msh(new T.CircleGeometry(4.1, 32), bas(0xf59e0b, 0.25)); ptD.rotation.x = -PI / 2;
  const ptR = mkR(3.75, 4.22, 32, 0xfb923c, 0.92); const ptL = [mkArrow(0xfb923c, 0.88), mkArrow(0xfb923c, 0.88)];
  ptG.add(ptD, ptR, ...ptL); group.add(ptG);
  const pR = mkR(1.32, 1.68, 28, 0xfde047, 0.92); pR.visible = false; const pL = mkArrow(0xfde047, 0.86); pL.visible = false; group.add(pR, pL);
  const runA = Array.from({ length: 4 }, () => { const s = mkArrow(0xfde047, 0.88); s.visible = false; group.add(s); return s; });
  return { group, actG, stArc, aimA, headM, fatR, ptG, ptD, ptR, ptL, pR, pL, runA };
}

function mkArrow(col, op) {
  const g = new T.Group(); const m = bas(col, op, { side: T.DoubleSide });
  const sh = new T.PlaneGeometry(1, 1); sh.rotateX(-PI / 2); const hd = new T.ConeGeometry(0.9, 1.5, 3); hd.rotateX(PI / 2);
  g.userData = { mat: m, shaft: msh(sh, m), head: msh(hd, m) }; g.add(g.userData.shaft, g.userData.head); return g;
}
function posArrow(g, x1, y1, x2, y2, w, y, col, op) {
  const dx = x2 - x1; const dy = y2 - y1; const len = Math.max(0.8, Math.hypot(dx, dy) - 1.9);
  const { mat, shaft, head } = g.userData; mat.color.setHex(col); mat.opacity = op;
  g.position.set(x1, y, y1); g.rotation.y = Math.atan2(dx, dy);
  const sL = Math.max(0.2, len - 1.2); shaft.scale.set(w, 1, sL); shaft.position.set(0, 0, 1 + sL * 0.5);
  head.scale.set(w * 2.1, 0.12, 1.15); head.position.set(0, 0.02, 1 + sL + 0.6);
}
function mkArc(ri, ro, sw) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(29 * 6), 3)); const idx = []; for (let i = 0; i < 28; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx); updArc(g, ri, ro, sw); return g; }
function updArc(g, ri, ro, sw) { const a = g.attributes.position.array; const st = -sw * 0.5; for (let i = 0; i <= 28; i++) { const ang = st + (i / 28) * sw; const c = Math.cos(ang); const s = Math.sin(ang); const k = i * 6; a[k] = c * ri; a[k + 1] = s * ri; a[k + 2] = 0; a[k + 3] = c * ro; a[k + 4] = s * ro; a[k + 5] = 0; } g.attributes.position.needsUpdate = true; }

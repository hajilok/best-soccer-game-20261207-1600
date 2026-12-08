// Sculpted 3D footballers (V-taper Lathe torsos, flared shorts, collared kits, tapered cleats)
// and high-contrast 3D match ball with dual-layer volumetric comet & ground-shadow ribbon.
import * as T from 'three';
import { BALL_PHYSICS as B, getClubSpec, clamp } from './match-rules.js';
import { createShotCometMaterial } from './stadium-shaders.js';

export function createPlayersAndBall3D(scene, match) {
  const root = new T.Group(), shared = buildSharedGeometries(), rigs = new Map(); scene.add(root);
  for (const p of match.players) { const r = buildAthleteRig(p, match, shared); rigs.set(p.id, r); root.add(r.group); }
  const ball3d = buildMatchBall(); root.add(ball3d.group);
  return { root, shared, rigs, ball3d, homeClub: match.homeClub, awayClub: match.awayClub };
}

export function rebuildPlayerKits3D(e3d, _s, match) {
  for (const r of e3d.rigs.values()) e3d.root.remove(r.group);
  e3d.rigs.clear();
  for (const p of match.players) { const r = buildAthleteRig(p, match, e3d.shared); e3d.rigs.set(p.id, r); e3d.root.add(r.group); }
  e3d.homeClub = match.homeClub; e3d.awayClub = match.awayClub;
}

export function syncPlayersAndBall3D(e3d, match, t) {
  if (e3d.homeClub !== match.homeClub || e3d.awayClub !== match.awayClub) rebuildPlayerKits3D(e3d, null, match);
  const rep = match.camera3d?.replayActive ? match.camera3d.replayFrame : null;
  const sT = match.phase === 'goal_celebration' || match.phase === 'goal_replay' ? (match.goalBanner?.scoringTeam ?? null) : match.phase === 'fulltime' ? (match.score.home >= match.score.away ? 'home' : 'away') : null;
  for (const ps of (rep ? rep.players : match.players)) { const rig = e3d.rigs.get(ps.id); if (rig) animateAthletePose(rig, ps, match.phase, sT, t); }
  syncMatchBall(e3d.ball3d, rep ? rep.ball : match.ball);
}

function buildSharedGeometries() {
  const cy = (a, b, c, s) => new T.CylinderGeometry(a, b, c, s), sp = (r, w, h) => new T.SphereGeometry(r, w, h), cp = (r, l) => new T.CapsuleGeometry(r, l, 4, 8);
  const torso = new T.LatheGeometry([[0.24, 0], [0.28, 0.14], [0.27, 0.32], [0.35, 0.58], [0.39, 0.72], [0.26, 0.8]].map(([r, y]) => new T.Vector2(r, y)), 14); torso.scale(1.12, 1, 0.72);
  const boot = cp(0.088, 0.22); boot.rotateX(1.571);
  return {
    torso, collar: new T.TorusGeometry(0.17, 0.038, 6, 14), hip: cy(0.28, 0.32, 0.26, 12), shortsLeg: cy(0.145, 0.165, 0.3, 10),
    shoulder: sp(0.155, 8, 8), sleeve: cy(0.115, 0.105, 0.24, 8), upperArm: cp(0.085, 0.22), forearm: cp(0.075, 0.24),
    hand: sp(0.095, 8, 8), thigh: cp(0.115, 0.24), shin: cp(0.088, 0.36), sockTrim: cy(0.098, 0.095, 0.07, 10), boot,
    soleStripe: new T.BoxGeometry(0.14, 0.04, 0.34), neck: cy(0.095, 0.115, 0.16, 8), head: sp(0.225, 14, 12),
    brow: new T.BoxGeometry(0.22, 0.045, 0.05), hairCap: new T.SphereGeometry(0.242, 12, 10, 0, 6.283, 0, 1.76),
    hairCrest: cp(0.07, 0.18), hairBun: sp(0.105, 8, 8), headband: new T.TorusGeometry(0.232, 0.026, 6, 16), shadowDisc: new T.CircleGeometry(0.84, 18),
  };
}

function buildAthleteRig(p, match, g) {
  const G = T.Group, msh = (geo, m, cs = false) => { const o = new T.Mesh(geo, m); if (cs) o.castShadow = true; return o; }, py = (o, y) => { o.position.y = y; return o; }, std = (color, roughness = 0.56, x = null) => new T.MeshStandardMaterial({ color, roughness, ...x });
  const c = getClubSpec(p.team === 'home' ? match.homeClub : match.awayClub), gk = p.role === 'GK', kit = createJerseyTexture(c, p.number, gk);
  const tM = std(0xffffff, 0.48, { map: kit, emissiveMap: kit, emissive: 0xffffff, emissiveIntensity: 0.18, metalness: 0.06 });
  const slM = std(gk ? c.gkPrimary : c.primary, 0.52), colM = std(gk ? c.gkSecondary : c.secondary, 0.45), shM = std(gk ? c.gkSecondary : c.shorts, 0.62), soM = std(gk ? c.gkPrimary : c.socks, 0.65);
  const skM = std(p.skin, 0.52), hrM = std(p.hair, 0.76), glM = std(gk ? '#FDE047' : p.skin, 0.38), btM = std('#0F172A', 0.28, { metalness: 0.22 }), soleM = std(gk ? '#FDE047' : c.accent, 0.3);
  const group = new G(), rigRoot = new G(); rigRoot.scale.setScalar(1.75); group.add(rigRoot);
  const contact = py(msh(g.shadowDisc, new T.MeshBasicMaterial({ color: 0x041207, transparent: true, opacity: 0.44, depthWrite: false })), 0.03); contact.rotation.x = -1.571; group.add(contact);
  const pelvis = py(new G(), 0.94); rigRoot.add(pelvis); const hm = msh(g.hip, shM, true); hm.scale.set(1.1, 1, 0.78); pelvis.add(hm);
  const torsoG = py(new G(), 0.11); pelvis.add(torsoG); const tm = msh(g.torso, tM, true); tm.rotation.y = Math.PI;
  const cl = py(msh(g.collar, colM), 0.79); cl.rotation.x = 1.571; torsoG.add(tm, cl);
  const headG = py(new G(), 0.83); torsoG.add(headG);
  const hr = msh(g.hairCap, hrM), bw = msh(g.brow, hrM); hr.position.set(0, 0.265, -0.02); bw.position.set(0, 0.26, 0.205);
  headG.add(py(msh(g.neck, skM), 0.04), py(msh(g.head, skM, true), 0.235), hr, bw);
  if (p.hairStyle === 2) { const cr = msh(g.hairCrest, hrM); cr.rotation.x = 1.571; cr.position.set(0, 0.44, 0.03); headG.add(cr); }
  else if (p.hairStyle === 3) { const bn = msh(g.hairBun, hrM); bn.position.set(0, 0.31, -0.23); headG.add(bn); }
  else if (p.hairStyle === 4) { const hb = py(msh(g.headband, colM), 0.31); hb.rotation.x = 1.571; headG.add(hb); }
  const mkA = (s) => { const sh = new G(), hn = py(msh(g.hand, glM), -0.64); sh.position.set(s * 0.44, 0.68, 0); hn.scale.setScalar(gk ? 1.42 : 0.9); sh.add(msh(g.shoulder, slM), py(msh(g.sleeve, slM, true), -0.14), py(msh(g.upperArm, skM, true), -0.24), py(msh(g.forearm, skM, true), -0.45), hn); torsoG.add(sh); return sh; };
  const mkL = (s) => { const hip = new G(), kn = py(new G(), -0.43), bt = msh(g.boot, btM, true), ss = msh(g.soleStripe, soleM); hip.position.set(s * 0.165, -0.04, 0); bt.position.set(0, -0.43, 0.08); ss.position.set(0, -0.49, 0.08); kn.add(py(msh(g.shin, soM, true), -0.21), py(msh(g.sockTrim, colM), -0.06), bt, ss); hip.add(py(msh(g.shortsLeg, shM, true), -0.14), py(msh(g.thigh, skM, true), -0.28), kn); pelvis.add(hip); return { hip, knee: kn }; };
  return { group, rigRoot, pelvis, torsoG, leftArm: mkA(-1), rightArm: mkA(1), leftLeg: mkL(-1), rightLeg: mkL(1), contact };
}

function createJerseyTexture(c, num, gk) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d'), p = gk ? c.gkPrimary : c.primary, s = gk ? c.gkSecondary : c.secondary;
  x.fillStyle = p; x.fillRect(0, 0, 512, 256); x.fillStyle = s;
  if (gk) { x.fillRect(0, 0, 512, 36); x.fillRect(0, 198, 512, 58); }
  else if (c.pattern === 'sash') for (const o of [0, 256]) { x.beginPath(); x.moveTo(o, 256); x.lineTo(o + 195, 0); x.lineTo(o + 286, 0); x.lineTo(o + 92, 256); x.closePath(); x.fill(); }
  else if (c.pattern === 'chevron') { x.fillRect(0, 62, 512, 48); x.fillStyle = '#0F172A'; x.fillRect(0, 110, 512, 12); }
  else if (c.pattern === 'stripes') for (let px = 16; px < 512; px += 64) x.fillRect(px, 0, 28, 256);
  else x.fillRect(0, 72, 512, 48);
  x.fillStyle = s; x.fillRect(0, 0, 512, 18); x.fillStyle = c.accent; x.beginPath(); x.arc(42, 86, 13, 0, 6.283); x.fill();
  const dk = ['#1E293B', '#0FA388', '#D92672', '#10B981'].includes(p), ns = String(num);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = dk ? '#FFF' : '#0B1320'; x.strokeStyle = dk ? '#0B1320' : '#FFF';
  x.font = '900 108px "Trebuchet MS",sans-serif'; x.lineWidth = 10; x.strokeText(ns, 256, 136); x.fillText(ns, 256, 136);
  x.font = '900 58px "Trebuchet MS",sans-serif'; x.lineWidth = 6; x.strokeText(ns, 0, 122); x.fillText(ns, 0, 122); x.strokeText(ns, 512, 122); x.fillText(ns, 512, 122);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; return t;
}

function animateAthletePose(r, p, ph, sT, t) {
  r.group.position.set(p.x, 0, p.y); r.rigRoot.rotation.set(0, 1.571 - p.facing, 0);
  r.pelvis.position.set(0, 0.94, 0); r.pelvis.rotation.set(0, 0, 0); r.torsoG.rotation.set(0, 0, 0);
  r.leftArm.rotation.set(0, 0, -0.14); r.rightArm.rotation.set(0, 0, 0.14);
  r.leftLeg.hip.rotation.set(0, 0, 0); r.leftLeg.knee.rotation.set(0, 0, 0); r.rightLeg.hip.rotation.set(0, 0, 0); r.rightLeg.knee.rotation.set(0, 0, 0);
  r.contact.scale.set(1, 1, 1);
  if (p.diveTimer > 0) { r.pelvis.position.y = 0.58 + Math.sin(clamp(1 - p.diveTimer / (p.diveDuration || 0.8), 0, 1) * Math.PI) * 0.92; r.pelvis.rotation.x = 1.42; r.leftArm.rotation.set(-2.98, 0, -0.16); r.rightArm.rotation.set(-2.98, 0, 0.16); r.leftLeg.hip.rotation.x = 0.25; r.rightLeg.hip.rotation.x = -0.18; r.contact.scale.set(1.5, 1.5, 1); return; }
  if (p.slideTimer > 0) { r.pelvis.position.y = 0.34; r.pelvis.rotation.x = -1.18; r.torsoG.rotation.x = 0.35; r.rightLeg.hip.rotation.x = -0.42; r.rightLeg.knee.rotation.x = 0.08; r.leftLeg.hip.rotation.x = -0.12; r.leftLeg.knee.rotation.x = 1.25; r.leftArm.rotation.set(0.4, 0, -0.55); r.rightArm.rotation.set(-0.5, 0, 0.55); r.contact.scale.set(1.4, 1.4, 1); return; }
  if (ph === 'goal_celebration' || ph === 'fulltime') {
    if (!sT || p.team === sT) { const hop = Math.abs(Math.sin(p.celebratePhase || t * 7)); r.pelvis.position.y = 0.94 + hop * 0.36; r.leftArm.rotation.set(-2.72, 0, -0.48); r.rightArm.rotation.set(-2.72, 0, 0.48); r.leftLeg.hip.rotation.x = -hop * 0.32; r.rightLeg.hip.rotation.x = hop * 0.32; }
    else { r.torsoG.rotation.x = 0.26; r.leftArm.rotation.set(0.18, 0, -0.28); r.rightArm.rotation.set(0.18, 0, 0.28); }
    return;
  }
  const run = clamp(Math.hypot(p.vx, p.vy) / 11, 0, 1.25), sw = Math.sin(p.stridePhase) * 0.85 * run;
  r.pelvis.position.y = 0.94 + Math.abs(Math.cos(p.stridePhase)) * 0.12 * run + (p.jumpTimer > 0 ? Math.sin((p.jumpTimer / 0.42) * Math.PI) * 0.78 : 0);
  r.torsoG.rotation.x = (p.isSprinting ? 0.36 : 0.16) * run; r.torsoG.rotation.y = sw * 0.24;
  r.leftLeg.hip.rotation.x = sw; r.leftLeg.knee.rotation.x = Math.max(0, -sw * 0.95); r.rightLeg.hip.rotation.x = -sw; r.rightLeg.knee.rotation.x = Math.max(0, sw * 0.95);
  r.leftArm.rotation.x = -sw * 0.9; r.rightArm.rotation.x = sw * 0.9;
  if (p.kickAnim > 0) { const k = Math.sin((p.kickAnim / 0.28) * Math.PI); r.rightLeg.hip.rotation.x = -1.28 * k; r.rightLeg.knee.rotation.x = 0.32 * (1 - k); r.leftArm.rotation.set(-0.68 * k, 0, -0.56 * k); r.torsoG.rotation.x = -0.22 * k; r.torsoG.rotation.y = -0.4 * k; }
}

function buildMatchBall() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#F8FAFC'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#090F1E'; x.strokeStyle = '#64748B'; x.lineWidth = 2.4;
  for (const [cx, cy2] of [[32, 36], [96, 36], [160, 36], [224, 36], [64, 92], [128, 92], [192, 92], [0, 92], [256, 92], [128, 12], [128, 118]]) {
    x.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 - 1.571, px = cx + Math.cos(a) * 19, py2 = cy2 + Math.sin(a) * 19; i ? x.lineTo(px, py2) : x.moveTo(px, py2); } x.closePath(); x.fill(); x.stroke();
  }
  x.strokeStyle = '#F59E0B'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(0, 64); x.lineTo(256, 64); x.stroke();
  const bt = new T.CanvasTexture(c); bt.colorSpace = T.SRGBColorSpace;
  const group = new T.Group(), ballMesh = new T.Mesh(new T.SphereGeometry(B.radius * 1.62, 22, 18), new T.MeshStandardMaterial({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.24, roughness: 0.22, metalness: 0.1 })); ballMesh.castShadow = true;
  const halo = new T.Mesh(new T.SphereGeometry(B.radius * 2.05, 16, 12), new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.18, depthWrite: false, blending: T.AdditiveBlending }));
  const shadow = new T.Mesh(new T.CircleGeometry(B.radius * 2.05, 18), new T.MeshBasicMaterial({ color: 0x040d07, transparent: true, opacity: 0.62, depthWrite: false })); shadow.rotation.x = -1.571;
  const maxP = B.trailMaxPoints, idx = []; for (let i = 0; i < maxP - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const mkR = (m) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(maxP * 6), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(maxP * 4), 2)); g.setIndex(idx); const o = new T.Mesh(g, m); o.frustumCulled = false; return o; };
  const { material: cm, uniforms: cometU } = createShotCometMaterial(), ribbon = mkR(cm), groundRibbon = mkR(new T.MeshBasicMaterial({ color: 0x041207, transparent: true, opacity: 0.56, depthWrite: false, side: T.DoubleSide }));
  group.add(ballMesh, halo, shadow, ribbon, groundRibbon);
  return { group, ballMesh, halo, shadow, ribbon, cometU, groundRibbon, ax: new T.Vector3(), q: new T.Quaternion() };
}

function syncMatchBall(b3d, b) {
  const r = B.radius * 1.62; b3d.ballMesh.position.set(b.x, r + b.z, b.y); b3d.halo.position.copy(b3d.ballMesh.position);
  b3d.halo.visible = ['shot', 'through', 'cross'].includes(b.kind) || b.z > 0.4;
  const col = b.kind === 'shot' ? 0xffb703 : b.kind === 'through' ? 0x38bdf8 : b.kind === 'cross' ? 0x7dd3fc : 0xfef08a;
  b3d.halo.material.color.setHex(col);
  const al = Math.hypot(b.rollAxisX, b.rollAxisY) || 1; b3d.ax.set(b.rollAxisX / al, 0, b.rollAxisY / al); b3d.q.setFromAxisAngle(b3d.ax, b.rollAngle); b3d.ballMesh.quaternion.copy(b3d.q);
  b3d.shadow.position.set(b.x, 0.04, b.y); b3d.shadow.scale.setScalar(clamp(1 - b.z * 0.075, 0.44, 1)); b3d.shadow.material.opacity = clamp(0.64 - b.z * 0.04, 0.28, 0.64);
  const pts = b.trail; if (!pts || pts.length < 2) { b3d.ribbon.visible = b3d.groundRibbon.visible = false; return; }
  b3d.ribbon.visible = true; b3d.cometU.uColor.value.setHex(col); b3d.cometU.uOpacity.value = b.kind === 'shot' ? 1 : 0.94;
  const { ribbon: rb, groundRibbon: gr } = b3d, pos = rb.geometry.attributes.position.array, uv = rb.geometry.attributes.uv.array, gp = gr.geometry.attributes.position.array; let maxZ = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], np = pts[Math.min(pts.length - 1, i + 1)], pp = pts[Math.max(0, i - 1)], tx = np.x - pp.x, tz = np.y - pp.y, tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
    const f = i / (pts.length - 1), hw = (b.kind === 'shot' ? 1.02 : 0.66) * (0.28 + 0.72 * f), gw = hw * 0.55, k = i * 6;
    if (p.z > maxZ) maxZ = p.z;
    pos[k] = p.x + nx * hw; pos[k + 1] = r + p.z; pos[k + 2] = p.y + nz * hw; pos[k + 3] = p.x - nx * hw; pos[k + 4] = r + p.z; pos[k + 5] = p.y - nz * hw;
    uv[i * 4] = f; uv[i * 4 + 1] = 0; uv[i * 4 + 2] = f; uv[i * 4 + 3] = 1;
    gp[k] = p.x + nx * gw; gp[k + 1] = 0.044; gp[k + 2] = p.y + nz * gw; gp[k + 3] = p.x - nx * gw; gp[k + 4] = 0.044; gp[k + 5] = p.y - nz * gw;
  }
  rb.geometry.setDrawRange(0, (pts.length - 1) * 6); rb.geometry.attributes.position.needsUpdate = rb.geometry.attributes.uv.needsUpdate = true;
  gr.visible = maxZ > 0.45; if (gr.visible) { gr.geometry.setDrawRange(0, (pts.length - 1) * 6); gr.geometry.attributes.position.needsUpdate = true; }
}

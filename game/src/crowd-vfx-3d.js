// Organic 2,744-spectator 3D stadium crowd with bucket seats & 24 waving club flags,
// deeply billowing spring goal nets, endline pyro spark fountains, bokeh flashes, confetti, and fine turf spray.
import * as T from 'three';
import { PITCH_DIMENSIONS as P, getClubSpec, clamp } from './match-rules.js';

export function createCrowdAndVfx3D(scene, match) {
  const seats = buildSpectatorSeats(), n = seats.length, mat = new T.MeshLambertMaterial({ color: 0xffffff });
  const mkI = (g, m, c) => { const o = new T.InstancedMesh(g, m, c); o.frustumCulled = false; return o; };
  const seatM = mkI(new T.BoxGeometry(0.56, 0.24, 0.42), mat, n), torsoM = mkI(new T.CylinderGeometry(0.16, 0.23, 0.52, 6), mat, n), headM = mkI(new T.SphereGeometry(0.155, 6, 5), mat, n);
  const armG = new T.CapsuleGeometry(0.065, 0.54, 3, 5); armG.rotateZ(1.571);
  const scarfM = mkI(armG, mat, n), col = new T.Color(), d = new T.Object3D();
  for (let i = 0; i < n; i++) {
    const s = seats[i]; d.position.set(s.x, s.y + 0.12, s.z); d.rotation.set(0, s.fY, 0); d.updateMatrix();
    seatM.setMatrixAt(i, d.matrix); col.set(s.aff === 'home' ? '#24344e' : '#1e2c44'); seatM.setColorAt(i, col); col.set(s.skin); headM.setColorAt(i, col);
  }
  seatM.instanceMatrix.needsUpdate = seatM.instanceColor.needsUpdate = headM.instanceColor.needsUpdate = true;
  scene.add(seatM, torsoM, headM, scarfM); buildGoalFrames(scene);
  const v = { seats, seatM, torsoM, headM, scarfM, flags: buildSupporterFlags(scene), nets: buildGoalNets(scene), ...buildParticlePools(scene), homeClub: '', awayClub: '', _f: 0, _d: d, _c: col };
  recolorCrowdStands(v, match); syncCrowdAndVfx3D(v, match, 0); return v;
}

export function syncCrowdAndVfx3D(v, match, elapsed) {
  if (!v) return;
  if ((match?.homeClub ?? 'solaris') !== v.homeClub || (match?.awayClub ?? 'borealis') !== v.awayClub) recolorCrowdStands(v, match);
  const cr = match?.crowd, exc = clamp(cr?.excitement ?? 0.25, 0, 1), sg = clamp(cr?.goalSurge ?? 0, 0, 1), sT = cr?.scoringTeam ?? match?.goalBanner?.scoringTeam ?? null, t = Number.isFinite(elapsed) ? elapsed : 0;
  const { seats, torsoM, headM, scarfM, _d: d } = v, calm = v._f > 0 && exc < 0.35 && sg <= 0.01, st = calm ? 2 : 1, i0 = calm ? (v._f & 1) : 0, ws = 2.4 + exc * 3.8 + sg * 2.6; v._f++;
  for (let i = i0; i < seats.length; i += st) {
    const s = seats[i], en = clamp((exc * 0.9 + sg * 1.1) * (sg > 0.02 ? (sT === null || s.aff === sT ? 1.15 : 0.45) : 1), 0.1, 1.48);
    const wv = Math.sin(t * ws - s.x * 0.095 + s.z * 0.04 + s.ph * 0.45), jmp = Math.max(0, Math.sin(t * (4.2 + en * 5.4) + s.ph)) * (0.05 + 0.48 * en * en) + Math.max(0, wv) * 0.16 * exc;
    d.rotation.set(0, s.fY, 0); d.scale.set(1, 1, 1);
    d.position.set(s.x, s.y + 0.36 + jmp, s.z); d.updateMatrix(); torsoM.setMatrixAt(i, d.matrix);
    d.position.set(s.x, s.y + 0.77 + jmp, s.z); d.updateMatrix(); headM.setMatrixAt(i, d.matrix);
    const lf = clamp(en * 0.88 + Math.max(0, wv) * (0.24 + exc * 0.35), 0, 1);
    d.position.set(s.x, s.y + 0.5 + lf * 0.52 + jmp, s.z); d.rotation.set(0, s.fY, Math.sin(t * (3.6 + en * 5) + s.ph * 1.7) * (0.24 + en * 0.65));
    d.scale.set(0.9 + lf * 0.35, 1, 1); d.updateMatrix(); scarfM.setMatrixAt(i, d.matrix);
  }
  torsoM.instanceMatrix.needsUpdate = headM.instanceMatrix.needsUpdate = scarfM.instanceMatrix.needsUpdate = true;
  for (const fl of v.flags) { const sp = 3.2 + (exc + sg) * 3.4; fl.pv.rotation.z = Math.sin(t * sp + fl.ph) * (0.22 + sg * 0.34); fl.pv.rotation.x = Math.cos(t * sp * 0.7 + fl.ph) * (0.14 + sg * 0.22); }
  updateGoalNetMesh(v.nets.west, cr?.nets?.west); updateGoalNetMesh(v.nets.east, cr?.nets?.east);
  const syncP = (m, list, max, fn) => { const n = Math.min(max, list?.length ?? 0); m.count = n; if (!n) return; let colored = false; for (let i = 0; i < n; i++) { const hex = fn(list[i], i); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (hex) { v._c.set(hex); m.setColorAt(i, v._c); colored = true; } } m.instanceMatrix.needsUpdate = true; if (colored) m.instanceColor.needsUpdate = true; };
  syncP(v.confM, cr?.confetti, 320, (p) => { const r = p.rot ?? 0, s = p.scale ?? 1; d.position.set(p.x, p.z, p.y); d.rotation.set(r * 1.3 + t * 3.1, r, r * 0.7); d.scale.set(s, s, s); return p.color || '#fde047'; });
  syncP(v.pyroM, cr?.pyro, 160, (p) => { const s = (p.scale ?? 0.6) * (0.45 + 0.85 * clamp((p.life ?? 0) / (p.maxLife ?? 1.2), 0, 1)); d.position.set(p.x, p.z, p.y); d.rotation.set(-0.22, -0.5, 0); d.scale.set(s, s * 1.45, 1); return p.color || '#fde047'; });
  syncP(v.flashM, cr?.flashes, 64, (f, i) => { const p = Math.sin(clamp((f.life ?? 0) / Math.max(0.01, f.maxLife ?? 0.35), 0, 1) * Math.PI) * 1.1; d.position.set(f.x, f.z, f.y); d.rotation.set(-0.34, 0, t * 0.8 + i); d.scale.set(p, p, 1); return null; });
  syncP(v.turfM, cr?.turfParticles, 160, (p) => { const s = clamp((p.scale ?? 0.45) * 1.35 * (0.4 + 0.6 * clamp((p.life ?? 0) / Math.max(0.01, p.maxLife ?? 0.6), 0, 1)), 0.15, 1.35); d.position.set(p.x, Math.max(0.03, p.z ?? 0.04), p.y); d.rotation.set((p.rot ?? 0) * 1.4, p.rot ?? 0, (p.rot ?? 0) * 0.8); d.scale.set(s, s, s); return p.color || '#22c55e'; });
}

export function recolorCrowdStands(v, match) {
  if (!v) return;
  v.homeClub = match?.homeClub ?? 'solaris'; v.awayClub = match?.awayClub ?? 'borealis';
  const hS = getClubSpec(v.homeClub), aS = getClubSpec(v.awayClub), neu = ['#1e293b', '#334155', '#475569', '#cbd5e1'], c = v._c;
  for (let i = 0; i < v.seats.length; i++) { const s = v.seats[i], pal = s.aff === 'home' ? hS.crowdBias : aS.crowdBias; c.set(s.neu ? neu[s.sl & 3] : pal[s.sl % pal.length]); v.torsoM.setColorAt(i, c); c.set(pal[(s.sl + 1) % pal.length]); v.scarfM.setColorAt(i, c); }
  v.torsoM.instanceColor.needsUpdate = v.scarfM.instanceColor.needsUpdate = true;
  for (const fl of v.flags) { const sp = fl.aff === 'home' ? hS : aS; fl.mat.color.set(fl.alt ? sp.secondary : sp.primary); }
}

function buildSpectatorSeats() {
  const SK = ['#f4ceb2', '#ecc09b', '#dfaa84', '#c98a5b', '#a86e48', '#8d5838'], seats = []; let sd = 0x1a2b3c4d;
  const R = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 0x100000000);
  const add = (x, y, z, fY, aff) => seats.push({ x, y, z, fY, aff, ph: R() * 6.283, sl: Math.floor(R() * 4), neu: R() < 0.14, skin: SK[Math.floor(R() * 6)] });
  for (let r = 0; r < 10; r++) for (let c = 0; c < 104; c++) { const x = -59.5 + (c / 103) * 119 + (R() - 0.5) * 0.24; add(x, 0.84 + r * 0.84, -40.4 - r * 1.2 + (R() - 0.5) * 0.16, 0, x < 26 ? (R() < 0.88 ? 'home' : 'away') : (R() < 0.72 ? 'home' : 'away')); }
  for (let r = 0; r < 8; r++) for (let c = 0; c < 96; c++) { const x = -58 + (c / 95) * 116 + (R() - 0.5) * 0.24; add(x, 13.85 + r * 1.06, -52.4 - r * 1.4 + (R() - 0.5) * 0.16, 0, x < 22 ? (R() < 0.86 ? 'home' : 'away') : (R() < 0.68 ? 'home' : 'away')); }
  for (const s of [-1, 1]) for (let r = 0; r < 9; r++) for (let c = 0; c < 52; c++) { const z = -35 + (c / 51) * 70 + (R() - 0.5) * 0.24; add(s * (60.6 + r * 1.6) + (R() - 0.5) * 0.16, 1.15 + r * 1.25, z, s > 0 ? -1.571 : 1.571, s < 0 ? (R() < 0.92 ? 'home' : 'away') : (z < 2 ? (R() < 0.82 ? 'home' : 'away') : (R() < 0.72 ? 'away' : 'home'))); }
  return seats;
}

function buildSupporterFlags(scene) {
  const pm = new T.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.5 }), pG = new T.CylinderGeometry(0.035, 0.045, 3.2, 5), cG = new T.PlaneGeometry(2.2, 1.35), sp = [];
  for (let i = 0; i < 12; i++) sp.push([-48 + i * 8.8, i & 1 ? 15.6 : 4.2, i & 1 ? -54.8 : -44.2, 0, i < 9 ? 'home' : 'away', (i & 1) === 1]);
  for (let i = 0; i < 6; i++) sp.push([-65.5, 4.8 + (i & 1) * 3.5, -24 + i * 9.5, 1.571, 'home', (i & 1) === 1], [65.5, 4.8 + (i & 1) * 3.5, -24 + i * 9.5, -1.571, i < 4 ? 'home' : 'away', (i & 1) === 1]);
  return sp.map(([x, y, z, ry, aff, alt], idx) => { const pv = new T.Group(), pl = new T.Mesh(pG, pm), mat = new T.MeshLambertMaterial({ color: 0xf6b71d, side: T.DoubleSide }), cl = new T.Mesh(cG, mat); pv.position.set(x, y, z); pv.rotation.y = ry; pl.position.y = 1.6; cl.position.set(1.12, 2.55, 0); pv.add(pl, cl); scene.add(pv); return { pv, mat, aff, alt, ph: idx * 0.9 }; });
}

function buildGoalFrames(scene) {
  const { halfLength: hl, goalHalfWidth: hw, goalHeight: h, goalDepth: gd } = P, mat = new T.MeshStandardMaterial({ color: 0xf6f9fe, roughness: 0.24, metalness: 0.42 }), ps = [], cr = [];
  for (const s of [-1, 1]) {
    const gx = s * hl, bx = s * (hl + gd), bh = h - 0.12;
    ps.push([[gx, h, -hw], [gx, h, hw], 0.14], [[bx, bh, -hw], [bx, bh, hw], 0.075], [[bx, 0.06, -hw], [bx, 0.06, hw], 0.075]);
    for (const wy of [-hw, hw]) { ps.push([[gx, 0, wy], [gx, h, wy], 0.14], [[gx, h, wy], [bx, bh, wy], 0.08], [[bx, 0.06, wy], [bx, bh, wy], 0.075], [[gx, 0.06, wy], [bx, 0.06, wy], 0.075]); cr.push([gx, h, wy]); }
  }
  const pm = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 10), mat, ps.length); pm.castShadow = true; pm.frustumCulled = false;
  const up = new T.Vector3(0, 1, 0), p0 = new T.Vector3(), p1 = new T.Vector3(), dr = new T.Vector3(), md = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3(), m = new T.Matrix4();
  ps.forEach(([a, b, r], i) => { p0.set(...a); p1.set(...b); dr.subVectors(p1, p0); const l = dr.length(); md.addVectors(p0, p1).multiplyScalar(0.5); q.setFromUnitVectors(up, dr.normalize()); sc.set(r, l, r); pm.setMatrixAt(i, m.compose(md, q, sc)); });
  pm.instanceMatrix.needsUpdate = true; const cm = new T.InstancedMesh(new T.SphereGeometry(0.145, 10, 8), mat, cr.length); cm.castShadow = true; cm.frustumCulled = false;
  cr.forEach(([x, y, z], i) => cm.setMatrixAt(i, m.makeTranslation(x, y, z))); cm.instanceMatrix.needsUpdate = true; scene.add(pm, cm);
}

function buildGoalNets(scene) {
  const PG = T.PlaneGeometry, M = T.Mesh, c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.strokeStyle = 'rgba(248,252,255,.98)'; x.lineWidth = 5.4;
  for (let o = -128; o <= 256; o += 32) { x.beginPath(); x.moveTo(o, 0); x.lineTo(o + 128, 128); x.moveTo(o + 128, 0); x.lineTo(o, 128); x.stroke(); }
  x.fillStyle = '#fff'; for (let y = 0; y <= 128; y += 32) for (let i = 0; i <= 128; i += 32) { x.beginPath(); x.arc(i, y, 2.8, 0, 6.28); x.fill(); x.beginPath(); x.arc(i + 16, y + 16, 2.8, 0, 6.28); x.fill(); }
  const tex = new T.CanvasTexture(c); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.anisotropy = 4;
  const mk = (side) => {
    const { halfLength: hl, goalHalfWidth: hw, goalHeight: h, goalDepth: gd } = P, sign = side === 'east' ? 1 : -1;
    const mat = new T.MeshStandardMaterial({ map: tex, color: 0xf8fbff, emissive: 0xffd54f, emissiveIntensity: 0, transparent: true, alphaTest: 0.08, opacity: 0.94, side: T.DoubleSide, roughness: 0.68, depthWrite: false });
    const suv = (g, sx, sy) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return g; };
    const cx = sign * (hl + gd / 2), gw = hw * 2, top = new M(suv(new PG(gd, gw), gd * 2.3, gw * 2.3), mat); top.rotation.x = -1.571; top.position.set(cx, h - 0.06, 0);
    const sg = suv(new PG(gd, h), gd * 2.3, h * 2.3), n = new M(sg, mat), s = new M(sg, mat); n.position.set(cx, h / 2, -hw); s.position.set(cx, h / 2, hw);
    const bg = suv(new PG(gw, h, 10, 6), gw * 2.3, h * 2.3), p = bg.attributes.position, bX = new Float32Array(p.count);
    for (let iy = 0; iy <= 6; iy++) for (let ix = 0; ix <= 10; ix++) { const vi = iy * 11 + ix, u = ix / 10, v = 1 - iy / 6; bX[vi] = sign * 0.16 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI); p.setXYZ(vi, bX[vi], (v - 0.5) * h, (u - 0.5) * gw); }
    bg.computeVertexNormals(); const bk = new M(bg, mat); bk.position.set(sign * (hl + gd), h / 2, 0); scene.add(top, n, s, bk); return { sign, bg, bX, mat, act: false };
  };
  return { west: mk('west'), east: mk('east') };
}

function buildParticlePools(scene) {
  const PG = T.PlaneGeometry, BM = T.MeshBasicMaterial, c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,253,242,.96)'); g.addColorStop(0.28, 'rgba(255,244,210,.52)'); g.addColorStop(0.65, 'rgba(215,235,255,.16)'); g.addColorStop(1, 'rgba(215,235,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); const bt = new T.CanvasTexture(c), w = new T.Color(0xffffff);
  const mkI = (geo, mat, n) => { const o = new T.InstancedMesh(geo, mat, n); o.frustumCulled = false; o.count = 0; return o; };
  const addM = (col) => new BM({ map: bt, color: col, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  const confM = mkI(new PG(0.76, 0.42), new BM({ color: 0xffffff, side: T.DoubleSide }), 320); confM.setColorAt(0, w);
  const pyroM = mkI(new PG(0.92, 0.92), addM(0xffffff), 160); pyroM.setColorAt(0, w);
  const flashM = mkI(new PG(2.2, 2.2), addM(0xfffdf2), 64);
  const turfM = mkI(new T.BoxGeometry(0.08, 0.03, 0.14), new T.MeshLambertMaterial({ color: 0xffffff }), 160); turfM.setColorAt(0, w);
  scene.add(confM, pyroM, flashM, turfM); return { confM, pyroM, flashM, turfM };
}

function updateGoalNetMesh(no, ns) {
  if (!ns?.displacements) return; const act = (ns.impactTimer || 0) > 0; if (!act && !no.act) return;
  const p = no.bg.attributes.position; let mx = 0;
  for (let iy = 0; iy <= 6; iy++) for (let ix = 0; ix <= 10; ix++) { const vi = iy * 11 + ix, dp = (ns.displacements[(6 - iy) * 11 + ix] || 0) * 2.55; p.setX(vi, no.bX[vi] + no.sign * dp); mx = Math.max(mx, Math.abs(dp)); }
  p.needsUpdate = true; no.act = act || mx > 0.002; no.mat.emissiveIntensity = clamp((ns.impactTimer || 0) * 0.72 + mx * 0.42, 0, 0.95);
}

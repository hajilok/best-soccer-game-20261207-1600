// 2,744 instanced 3D stadium spectators, sculpted 3D goals with vertex-deforming spring nets,
// and instanced 3D confetti, camera-flash, and turf-fleck particle systems.
import * as T from 'three';
import { PITCH_DIMENSIONS as P, getClubSpec, clamp } from './config.js';

const IM = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.frustumCulled = false; return o; };
const mkCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

export function createCrowdAndVfx3D(scene, match) {
  const seats = buildSpectatorSeats(); const n = seats.length; const mat = new T.MeshLambertMaterial({ color: 0xffffff });
  const torsoMesh = IM(new T.BoxGeometry(0.46, 0.56, 0.28), mat, n);
  const headMesh = IM(new T.BoxGeometry(0.25, 0.26, 0.25), mat, n);
  const scarfArmsMesh = IM(new T.BoxGeometry(0.76, 0.14, 0.14), mat, n);
  const col = new T.Color();
  for (let i = 0; i < n; i++) { col.set(seats[i].skinHex); headMesh.setColorAt(i, col); }
  headMesh.instanceColor.needsUpdate = true; scene.add(torsoMesh, headMesh, scarfArmsMesh);

  buildGoalFrames(scene);
  const v = { seats, torsoMesh, headMesh, scarfArmsMesh, nets: buildGoalNets(scene), ...buildParticleMeshes(scene), homeClub: '', awayClub: '', _frame: 0, _d: new T.Object3D(), _c: new T.Color() };
  recolorCrowdStands(v, match); syncCrowdAndVfx3D(v, match, 0); return v;
}

export function syncCrowdAndVfx3D(v, match, elapsed) {
  if (!v) return;
  if ((match?.homeClub ?? 'solaris') !== v.homeClub || (match?.awayClub ?? 'borealis') !== v.awayClub) recolorCrowdStands(v, match);
  const cr = match?.crowd; const exc = clamp(cr?.excitement ?? 0.2, 0, 1); const surge = clamp(cr?.goalSurge ?? 0, 0, 1);
  const sTeam = cr?.scoringTeam ?? match?.goalBanner?.scoringTeam ?? null; const t = Number.isFinite(elapsed) ? elapsed : 0;
  const { seats, torsoMesh, headMesh, scarfArmsMesh, _d: d } = v;
  const calm = v._frame > 0 && exc < 0.35 && surge <= 0.01;
  const step = calm ? 2 : 1; const start = calm ? (v._frame & 1) : 0; v._frame += 1;
  const wSpd = 2.4 + exc * 3.8 + surge * 2.5;

  for (let i = start; i < seats.length; i += step) {
    const s = seats[i]; const en = clamp((exc * 0.88 + surge * 1.05) * (surge > 0.02 ? (sTeam === null || s.aff === sTeam ? 1.1 : 0.42) : 1), 0.1, 1.45);
    const wave = Math.sin(t * wSpd - s.x * 0.095 + s.z * 0.04 + s.ph * 0.45);
    const jmp = Math.max(0, Math.sin(t * (4.2 + en * 5.4) + s.ph)) * (0.05 + 0.46 * en * en) + Math.max(0, wave) * 0.16 * exc;
    d.rotation.set(0, s.fY, 0); d.scale.set(1, 1, 1);
    d.position.set(s.x, s.y + 0.32 + jmp, s.z); d.updateMatrix(); torsoMesh.setMatrixAt(i, d.matrix);
    d.position.set(s.x, s.y + 0.76 + jmp, s.z); d.updateMatrix(); headMesh.setMatrixAt(i, d.matrix);
    const lift = clamp(en * 0.85 + Math.max(0, wave) * (0.24 + exc * 0.35), 0, 1);
    d.position.set(s.x, s.y + 0.48 + lift * 0.56 + jmp, s.z); d.rotation.set(0, s.fY, Math.sin(t * (3.6 + en * 5) + s.ph * 1.7) * (0.24 + en * 0.62));
    d.scale.set(0.92 + lift * 0.38, 1.1, 1); d.updateMatrix(); scarfArmsMesh.setMatrixAt(i, d.matrix);
  }
  torsoMesh.instanceMatrix.needsUpdate = headMesh.instanceMatrix.needsUpdate = scarfArmsMesh.instanceMatrix.needsUpdate = true;
  updateGoalNetMesh(v.nets.west, cr?.nets?.west); updateGoalNetMesh(v.nets.east, cr?.nets?.east);
  syncConfetti(v.confettiMesh, cr?.confetti, t, d, v._c); syncFlashes(v.flashMesh, cr?.flashes, t, d); syncTurf(v.turfMesh, cr?.turfParticles, d, v._c);
}

export function recolorCrowdStands(v, match) {
  if (!v) return;
  v.homeClub = match?.homeClub ?? 'solaris'; v.awayClub = match?.awayClub ?? 'borealis';
  const hP = getClubSpec(v.homeClub).crowdBias; const aP = getClubSpec(v.awayClub).crowdBias;
  const neu = ['#1e293b', '#334155', '#475569', '#cbd5e1']; const c = v._c;
  for (let i = 0; i < v.seats.length; i++) {
    const s = v.seats[i]; const pal = s.aff === 'home' ? hP : aP;
    c.set(s.neu ? neu[s.sl % 4] : pal[s.sl % pal.length]); v.torsoMesh.setColorAt(i, c);
    c.set(pal[(s.sl + 1) % pal.length]); v.scarfArmsMesh.setColorAt(i, c);
  }
  v.torsoMesh.instanceColor.needsUpdate = v.scarfArmsMesh.instanceColor.needsUpdate = true;
}

const SKINS = ['#f4ceb2', '#ecc09b', '#dfaa84', '#c98a5b', '#a86e48', '#8d5838'];

function buildSpectatorSeats() {
  const seats = []; let sd = 0x1a2b3c4d; const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 0x100000000);
  const add = (x, y, z, fY, aff) => seats.push({ x, y, z, fY, aff, ph: rnd() * 6.283, sl: Math.floor(rnd() * 4), neu: rnd() < 0.14, skinHex: SKINS[Math.floor(rnd() * 6)] });
  for (let r = 0; r < 10; r++) for (let c = 0; c < 104; c++) { const x = -59.5 + (c / 103) * 119 + (rnd() - 0.5) * 0.24; add(x, 0.84 + r * 0.84, -40.4 - r * 1.2 + (rnd() - 0.5) * 0.16, 0, x < 24 ? (rnd() < 0.88 ? 'home' : 'away') : (rnd() < 0.72 ? 'home' : 'away')); }
  for (let r = 0; r < 8; r++) for (let c = 0; c < 96; c++) { const x = -58 + (c / 95) * 116 + (rnd() - 0.5) * 0.24; add(x, 13.85 + r * 1.06, -52.4 - r * 1.4 + (rnd() - 0.5) * 0.16, 0, x < 20 ? (rnd() < 0.86 ? 'home' : 'away') : (rnd() < 0.68 ? 'home' : 'away')); }
  for (const s of [-1, 1]) for (let r = 0; r < 9; r++) for (let c = 0; c < 52; c++) { const z = -35 + (c / 51) * 70 + (rnd() - 0.5) * 0.24; add(s * (60.6 + r * 1.6) + (rnd() - 0.5) * 0.16, 1.15 + r * 1.25, z, s > 0 ? -1.571 : 1.571, s < 0 ? (rnd() < 0.92 ? 'home' : 'away') : (z < -4 ? (rnd() < 0.76 ? 'home' : 'away') : (rnd() < 0.82 ? 'away' : 'home'))); }
  return seats;
}

function buildGoalFrames(scene) {
  const { halfLength: hl, goalHalfWidth: hw, goalHeight: h, goalDepth: gd } = P;
  const mat = new T.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.26, metalness: 0.38 });
  const pipes = []; const cr = [];
  for (const s of [-1, 1]) {
    const gx = s * hl; const bx = s * (hl + gd); const bh = h - 0.12;
    pipes.push([[gx, 0, -hw], [gx, h, -hw], 0.14], [[gx, 0, hw], [gx, h, hw], 0.14], [[gx, h, -hw], [gx, h, hw], 0.14], [[gx, h, -hw], [bx, bh, -hw], 0.08], [[gx, h, hw], [bx, bh, hw], 0.08], [[bx, bh, -hw], [bx, bh, hw], 0.075], [[bx, 0.06, -hw], [bx, bh, -hw], 0.075], [[bx, 0.06, hw], [bx, bh, hw], 0.075], [[bx, 0.06, -hw], [bx, 0.06, hw], 0.075], [[gx, 0.06, -hw], [bx, 0.06, -hw], 0.075], [[gx, 0.06, hw], [bx, 0.06, hw], 0.075]);
    cr.push([gx, h, -hw], [gx, h, hw]);
  }
  const pm = IM(new T.CylinderGeometry(1, 1, 1, 10), mat, pipes.length); pm.castShadow = true;
  const up = new T.Vector3(0, 1, 0); const p0 = new T.Vector3(); const p1 = new T.Vector3(); const dir = new T.Vector3(); const mid = new T.Vector3(); const q = new T.Quaternion(); const sc = new T.Vector3(); const m = new T.Matrix4();
  pipes.forEach(([a, b, r], i) => { p0.set(...a); p1.set(...b); dir.subVectors(p1, p0); const len = dir.length(); mid.addVectors(p0, p1).multiplyScalar(0.5); q.setFromUnitVectors(up, dir.normalize()); sc.set(r, len, r); pm.setMatrixAt(i, m.compose(mid, q, sc)); });
  pm.instanceMatrix.needsUpdate = true;
  const cm = IM(new T.SphereGeometry(0.145, 10, 8), mat, cr.length); cm.castShadow = true;
  cr.forEach(([x, y, z], i) => cm.setMatrixAt(i, m.makeTranslation(x, y, z)));
  cm.instanceMatrix.needsUpdate = true; scene.add(pm, cm);
}

function buildGoalNets(scene) {
  const tex = buildNetTexture();
  const mk = () => new T.MeshStandardMaterial({ map: tex, color: 0xf8fbff, emissive: 0xffd260, emissiveIntensity: 0, transparent: true, alphaTest: 0.08, opacity: 0.92, side: T.DoubleSide, roughness: 0.72, depthWrite: false });
  return { west: buildSingleNet(scene, 'west', mk()), east: buildSingleNet(scene, 'east', mk()) };
}

function buildSingleNet(scene, side, mat) {
  const { halfLength: hl, goalHalfWidth: hw, goalHeight: h, goalDepth: gd } = P;
  const sign = side === 'east' ? 1 : -1; const gw = hw * 2; const bx = sign * (hl + gd); const cx = sign * (hl + gd * 0.5);
  const suv = (g, sx, sy) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return g; };
  const top = new T.Mesh(suv(new T.PlaneGeometry(gd, gw), gd * 2.3, gw * 2.3), mat); top.rotation.x = -Math.PI / 2; top.position.set(cx, h - 0.06, 0);
  const sg = suv(new T.PlaneGeometry(gd, h), gd * 2.3, h * 2.3);
  const n = new T.Mesh(sg, mat); n.position.set(cx, h * 0.5, -hw); const s = new T.Mesh(sg, mat); s.position.set(cx, h * 0.5, hw);
  const backGeo = suv(new T.PlaneGeometry(gw, h, 10, 6), gw * 2.3, h * 2.3); const pos = backGeo.attributes.position; const baseX = new Float32Array(pos.count);
  for (let iy = 0; iy <= 6; iy++) for (let ix = 0; ix <= 10; ix++) { const vi = iy * 11 + ix; const u = ix / 10; const v = 1 - iy / 6; baseX[vi] = sign * 0.16 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI); pos.setXYZ(vi, baseX[vi], (v - 0.5) * h, (u - 0.5) * gw); }
  backGeo.computeVertexNormals(); const back = new T.Mesh(backGeo, mat); back.position.set(bx, h * 0.5, 0); scene.add(top, n, s, back);
  return { side, sign, backGeo, baseX, mat, wasActive: false };
}

function buildNetTexture() {
  const [c, ctx] = mkCv(128, 128); ctx.strokeStyle = 'rgba(248,252,255,0.96)'; ctx.lineWidth = 5.2;
  for (let o = -128; o <= 256; o += 32) { ctx.beginPath(); ctx.moveTo(o, 0); ctx.lineTo(o + 128, 128); ctx.moveTo(o + 128, 0); ctx.lineTo(o, 128); ctx.stroke(); }
  ctx.fillStyle = '#fff'; for (let y = 0; y <= 128; y += 32) for (let x = 0; x <= 128; x += 32) { ctx.beginPath(); ctx.arc(x, y, 2.8, 0, 6.28); ctx.fill(); ctx.beginPath(); ctx.arc(x + 16, y + 16, 2.8, 0, 6.28); ctx.fill(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
}

function buildFlashTexture() {
  const [c, ctx] = mkCv(64, 64); const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,250,224,0.85)'); g.addColorStop(1, 'rgba(255,250,224,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(32, 4); ctx.lineTo(32, 60); ctx.moveTo(4, 32); ctx.lineTo(60, 32); ctx.stroke();
  return new T.CanvasTexture(c);
}

function buildParticleMeshes(scene) {
  const w = new T.Color(0xffffff);
  const confettiMesh = IM(new T.PlaneGeometry(0.76, 0.42), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }), 320);
  confettiMesh.setColorAt(0, w); confettiMesh.count = 0;
  const flashMesh = IM(new T.PlaneGeometry(3.1, 3.1), new T.MeshBasicMaterial({ map: buildFlashTexture(), color: 0xfffdf2, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), 64);
  flashMesh.count = 0;
  const turfMesh = IM(new T.BoxGeometry(0.24, 0.08, 0.32), new T.MeshLambertMaterial({ color: 0xffffff }), 160);
  turfMesh.setColorAt(0, w); turfMesh.count = 0;
  scene.add(confettiMesh, flashMesh, turfMesh); return { confettiMesh, flashMesh, turfMesh };
}

function updateGoalNetMesh(no, ns) {
  if (!ns?.displacements) return; const act = (ns.impactTimer || 0) > 0; if (!act && !no.wasActive) return;
  const pos = no.backGeo.attributes.position; let maxD = 0;
  for (let iy = 0; iy <= 6; iy++) for (let ix = 0; ix <= 10; ix++) { const vi = iy * 11 + ix; const dp = (ns.displacements[(6 - iy) * 11 + ix] || 0) * 1.85; pos.setX(vi, no.baseX[vi] + no.sign * dp); maxD = Math.max(maxD, Math.abs(dp)); }
  pos.needsUpdate = true; no.wasActive = act || maxD > 0.002; no.mat.emissiveIntensity = clamp((ns.impactTimer || 0) * 0.56 + maxD * 0.34, 0, 0.78);
}

function syncConfetti(m, list, el, d, c) {
  const n = Math.min(320, list?.length ?? 0); m.count = n; if (!n) return;
  for (let i = 0; i < n; i++) { const p = list[i]; const r = p.rot ?? 0; const s = p.scale ?? 1; d.position.set(p.x, p.z, p.y); d.rotation.set(r * 1.3 + el * 3.1, r, r * 0.7); d.scale.set(s, s, s); d.updateMatrix(); m.setMatrixAt(i, d.matrix); c.set(p.color || '#fde047'); m.setColorAt(i, c); }
  m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
}

function syncFlashes(m, list, el, d) {
  const n = Math.min(64, list?.length ?? 0); m.count = n; if (!n) return;
  for (let i = 0; i < n; i++) { const f = list[i]; const p = Math.sin(clamp((f.life ?? 0) / Math.max(0.01, f.maxLife ?? 0.35), 0, 1) * Math.PI) * 1.15; d.position.set(f.x, f.z, f.y); d.rotation.set(-0.34, 0, el * 1.4 + i); d.scale.set(p, p, 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
  m.instanceMatrix.needsUpdate = true;
}

function syncTurf(m, list, d, c) {
  const n = Math.min(160, list?.length ?? 0); m.count = n; if (!n) return;
  for (let i = 0; i < n; i++) { const p = list[i]; const s = (p.scale ?? 0.25) * 4.5 * (0.4 + 0.6 * clamp((p.life ?? 0) / Math.max(0.01, p.maxLife ?? 0.55), 0, 1)); d.position.set(p.x, Math.max(0.03, p.z ?? 0.05), p.y); d.rotation.set((p.rot ?? 0) * 1.4, p.rot ?? 0, (p.rot ?? 0) * 0.8); d.scale.set(s, s, s); d.updateMatrix(); m.setMatrixAt(i, d.matrix); c.set(p.color || '#2c823b'); m.setColorAt(i, c); }
  m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
}

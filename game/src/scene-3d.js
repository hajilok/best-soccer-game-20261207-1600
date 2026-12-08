// Floodlit 3D broadcast stadium scene: twilight sky dome, 2048x1024 PBR pitch,
// 360-degree bowl, volumetric floodlights, live jumbotron, LED boards, and corner flags.
import * as T from 'three';
import { PITCH_DIMENSIONS as P, STADIUM_THEMES, getClubSpec, clamp } from './config.js';

const mkT = (c, rep = false) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = T.RepeatWrapping; return t; };
const pos = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const msh = (g, m) => new T.Mesh(g, m);
const std = (color, roughness = 0.6, metalness = 0.1, x = null) => new T.MeshStandardMaterial({ color, roughness, metalness, ...x });
const bas = (o) => new T.MeshBasicMaterial(o);
const box = (w, h, d, m) => msh(new T.BoxGeometry(w, h, d), m);
const pln = (w, h, m) => msh(new T.PlaneGeometry(w, h), m);
const mkCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const PI = Math.PI;

export function createStadiumScene3D(canvas, themeKey = 'twilight') {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
  const w = canvas?.clientWidth || canvas?.width || 1280; const h = canvas?.clientHeight || canvas?.height || 720;
  renderer.setSize(w, h, false);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38, w / Math.max(1, h), 1, 450);
  camera.position.set(0, 38.8, 88); camera.lookAt(0, 2.8, -7.2);
  const fog = new T.FogExp2(0x0b162a, 0.0021); scene.fog = fog;

  const skyUniforms = createSkyDome(scene);
  const hemi = new T.HemisphereLight(0x9fc6ff, 0x163820, 0.9);
  const sun = new T.DirectionalLight(0xfff5e4, 2.35);
  sun.position.set(26, 62, 28); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 52, bottom: -52, near: 10, far: 175 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  const rim = new T.DirectionalLight(0xb7d8ff, 0.85); rim.position.set(-38, 40, -34);
  scene.add(hemi, sun, rim);

  createStadiumPitch(scene); buildStadiumBowl(scene);
  const s = {
    renderer, scene, camera, fog, themeKey: 'twilight', lights: { hemi, sun, rim },
    skyUniforms, beamUniforms: buildFloodlightTowers(scene), jumbotron: buildJumbotron(scene),
    led: buildLedBoards(scene), dugoutTrims: buildDugouts(scene), flags: buildCornerFlags(scene),
    lastLedKey: '', lastJumboKey: '', lastClubKey: '', elapsed: 0,
    _pv: new T.Vector3(), _rc: new T.Raycaster(), _nv: new T.Vector2(), _hp: new T.Vector3(), _gp: new T.Plane(new T.Vector3(0, 1, 0), 0),
  };
  applyStadiumTheme3D(s, themeKey); return s;
}

export function applyStadiumTheme3D(s, themeKey) {
  if (!s) return;
  const t = STADIUM_THEMES[themeKey] ?? STADIUM_THEMES.twilight; s.themeKey = t.id;
  s.skyUniforms.uZenith.value.setHex(t.skyZenith); s.skyUniforms.uMid.value.setHex(t.skyMid); s.skyUniforms.uHorizon.value.setHex(t.skyHorizon);
  s.fog.color.setHex(t.fogColor); s.fog.density = t.fogDensity;
  const { hemi, sun, rim } = s.lights;
  sun.color.setHex(t.sunColor); sun.intensity = t.sunIntensity; sun.position.set(...t.sunPos);
  rim.color.setHex(t.rimColor); rim.intensity = t.rimIntensity; rim.position.set(...t.rimPos);
  hemi.color.setHex(t.hemiSky); hemi.groundColor.setHex(t.hemiGround); hemi.intensity = t.hemiIntensity;
  s.beamUniforms.uOpacity.value = t.beamOpacity; s.beamUniforms.uColor.value.setHex(t.id === 'dusk' ? 0xffe4b8 : 0xdceeff);
  s.renderer.toneMappingExposure = t.exposure;
}

export function updateStadiumScene3D(s, match, dt) {
  if (!s) return;
  const d = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1); s.elapsed += d; const t = s.elapsed;
  const cam = s.camera; const c3 = match?.camera3d; const sh = c3?.shake ?? 0;
  const sx = sh > 0.001 ? Math.sin(t * 53.1) * sh * 0.65 : 0; const sy = sh > 0.001 ? Math.cos(t * 47.7) * sh * 0.42 : 0; const sz = sh > 0.001 ? Math.sin(t * 39.3) * sh * 0.35 : 0;
  if (c3) {
    cam.position.set(c3.posX + sx, c3.posY + sy, c3.posZ + sz); cam.lookAt(c3.lookX + sx * 0.4, c3.lookY + sy * 0.3, c3.lookZ);
    const fov = clamp(c3.fov ?? 37, 20, 62); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  cam.updateMatrixWorld();
  for (const f of s.flags) {
    const pos = f.geo.attributes.position; const b = f.base;
    for (let i = 0; i < pos.count; i++) { const u = f.uFrac[i]; const w = Math.sin(t * 7.4 - u * 4.8 + f.phase) * 0.13 * u + Math.sin(t * 12.1 - u * 7.2 + f.phase) * 0.035 * u; pos.setXYZ(i, b[i * 3], b[i * 3 + 1] + w * 0.25, b[i * 3 + 2] + w); }
    pos.needsUpdate = true;
  }
  const hk = match?.homeClub ?? 'solaris'; const ak = match?.awayClub ?? 'borealis';
  const hS = getClubSpec(hk); const aS = getClubSpec(ak); const ck = `${hk}:${ak}`;
  if (ck !== s.lastClubKey) { s.lastClubKey = ck; s.dugoutTrims[0].color.set(hS.primary); s.dugoutTrims[1].color.set(aS.primary); s.flags.forEach((f, i) => f.mat.color.set(i < 2 ? hS.primary : aS.secondary)); }
  const isG = match?.phase === 'goal_celebration' || match?.phase === 'goal_replay';
  s.led.tex.offset.x = (s.led.tex.offset.x + d * (isG ? 0.44 : 0.085)) % 1;
  const fb = isG ? (Math.floor(t * 6.5) & 1) : 0; const lk = `${ck}:${isG ? 1 : 0}:${fb}`;
  if (lk !== s.lastLedKey) { s.lastLedKey = lk; redrawLedBoard(s.led.ctx, hS, aS, isG, fb === 1); s.led.tex.needsUpdate = true; }
  const shS = match?.score?.home ?? 0; const saS = match?.score?.away ?? 0;
  const jk = `${ck}:${shS}:${saS}:${Math.floor((match?.clockMinutes ?? 0) * 60)}:${match?.phase ?? 'playing'}:${match?.goalBanner?.scorerName ?? ''}`;
  if (jk !== s.lastJumboKey) { s.lastJumboKey = jk; redrawJumbotron(s.jumbotron.ctx, hS, aS, shS, saS, match?.clockMinutes ?? 0, match?.phase ?? 'playing', match?.goalBanner); s.jumbotron.tex.needsUpdate = true; }
}

export function projectWorldToHud2D(s, wx, wy, wz, w, h) {
  const v = s._pv.set(wx, wz, wy).project(s.camera);
  return { x: (v.x * 0.5 + 0.5) * w, y: (0.5 - v.y * 0.5) * h, visible: v.z >= -1 && v.z <= 1, ndcZ: v.z };
}

export function screenPointToPitchWorld(s, nx, ny) {
  s._nv.set(nx * 2 - 1, 1 - ny * 2); s._rc.setFromCamera(s._nv, s.camera);
  const hit = s._rc.ray.intersectPlane(s._gp, s._hp);
  return hit ? { x: clamp(hit.x, -53, 53), y: clamp(hit.z, -34.5, 34.5) } : { x: 0, y: 0 };
}

function createSkyDome(scene) {
  const u = { uZenith: { value: new T.Color(0x061026) }, uMid: { value: new T.Color(0x132a54) }, uHorizon: { value: new T.Color(0x5c384b) } };
  const d = new T.Mesh(new T.SphereGeometry(280, 32, 20), new T.ShaderMaterial({
    uniforms: u, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 uZenith,uMid,uHorizon;varying vec3 vD;void main(){float h=clamp(vD.y,0.,1.);vec3 c=mix(uHorizon,uMid,smoothstep(0.,.28,h));c=mix(c,uZenith,smoothstep(.22,.72,h));c+=uHorizon*(exp(-pow((h-.11)*7.5,2.))*.22);gl_FragColor=vec4(c,1.);}',
  }));
  d.frustumCulled = false; scene.add(d); return u;
}

function createStadiumPitch(scene) {
  const { diffuseTex, roughTex } = buildPitchTextures();
  const mk = (w, h, y, m) => { const p = pln(w, h, m); p.rotation.x = -PI / 2; p.position.y = y; p.receiveShadow = true; return p; };
  scene.add(mk(146, 98, -0.06, std(0x1b2636, 0.92, 0.06)), mk(130, 86, -0.03, std(0x155928, 0.88, 0.02)), mk(P.halfLength * 2, P.halfWidth * 2, 0, new T.MeshStandardMaterial({ map: diffuseTex, roughnessMap: roughTex, roughness: 1, metalness: 0.03 })));
}

function buildPitchTextures() {
  const W = 2048; const H = 1024;
  const [c, ctx] = mkCv(W, H); const [rc, rctx] = mkCv(512, 256);
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = i & 1 ? '#258b3d' : '#1c7633'; ctx.fillRect(Math.floor(i * W / 18), 0, Math.ceil(W / 18) + 1, H);
    rctx.fillStyle = i & 1 ? 'rgb(188,188,188)' : 'rgb(218,218,218)'; rctx.fillRect(Math.floor(i * 512 / 18), 0, Math.ceil(512 / 18) + 1, 256);
  }
  for (let r = 0; r < 10; r++) { ctx.fillStyle = r & 1 ? 'rgba(6,32,12,0.032)' : 'rgba(255,255,240,0.028)'; ctx.fillRect(0, r * H / 10, W, H / 10); }
  let sd = 0x51a7c3d1; const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 0x100000000);
  for (let i = 0; i < 16000; i++) { ctx.fillStyle = rnd() < 0.5 ? 'rgba(10,48,18,0.085)' : 'rgba(130,214,122,0.06)'; ctx.fillRect(rnd() * W, rnd() * H, 2.2, 1.4); }

  const { halfLength: hl, halfWidth: hw, penaltyLength: pL, penaltyHalfWidth: pH, goalAreaLength: gL, goalAreaHalfWidth: gH, centerCircleRadius: cR, penaltySpotOffset: pO } = P;
  const sx = W / (hl * 2); const sy = H / (hw * 2); const mx = (x) => (x + hl) * sx;
  const rg = (x, y, r0, r1, c0, c1, rx, ry, rw, rh) => { const g = ctx.createRadialGradient(x, y, r0, x, y, r1); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); };
  for (const s of [-1, 1]) {
    const px = mx(s * (hl - 4.2)); rg(px, 512, 6, 130, 'rgba(128,112,68,0.18)', 'rgba(128,112,68,0)', px - 140, 372, 280, 280);
    rctx.fillStyle = 'rgba(242,242,242,0.5)'; rctx.beginPath(); rctx.arc(px / 4, 128, 26, 0, 6.283); rctx.fill();
  }
  for (const [fx, fy] of [[0.22, 0.25], [0.78, 0.25], [0.22, 0.75], [0.78, 0.75]]) rg(fx * W, fy * H, 40, 820, 'rgba(255,244,210,0.045)', 'rgba(255,244,210,0)', 0, 0, W, H);
  const el = (x, y, rx, ry, a0 = 0, a1 = 6.283, f = false) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, a0, a1); f ? ctx.fill() : ctx.stroke(); };
  const drawL = (lw, col) => {
    ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = lw;
    ctx.strokeRect(4, 4, W - 8, H - 8); ctx.beginPath(); ctx.moveTo(1024, 4); ctx.lineTo(1024, H - 4); ctx.stroke();
    el(1024, 512, cR * sx, cR * sy);
    for (const [l, hw2] of [[pL, pH], [gL, gH]]) { ctx.strokeRect(4, 512 - hw2 * sy, l * sx, hw2 * sy * 2); ctx.strokeRect(W - 4 - l * sx, 512 - hw2 * sy, l * sx, hw2 * sy * 2); }
    const dA = Math.acos((pL - pO) / cR); const wX = mx(-hl + pO); const eX = mx(hl - pO);
    el(wX, 512, cR * sx, cR * sy, -dA, dA); el(eX, 512, cR * sx, cR * sy, PI - dA, PI + dA);
    for (const [cx, cy, a0, a1] of [[4, 4, 0, 1.57], [W - 4, 4, 1.57, 3.14], [W - 4, H - 4, 3.14, 4.71], [4, H - 4, 4.71, 6.28]]) el(cx, cy, 1.25 * sx, 1.25 * sy, a0, a1);
    if (lw < 5) for (const [dx, r] of [[1024, 0.34], [wX, 0.28], [eX, 0.28]]) el(dx, 512, r * sx, r * sy, 0, 6.283, true);
  };
  drawL(7.5, 'rgba(240,252,245,0.22)'); drawL(3.6, '#f6fbff');
  const diffuseTex = new T.CanvasTexture(c); diffuseTex.colorSpace = T.SRGBColorSpace; diffuseTex.anisotropy = 8;
  return { diffuseTex, roughTex: new T.CanvasTexture(rc) };
}

function buildStadiumBowl(scene) {
  const conc = std(0x2a3444, 0.86, 0.08); const dark = std(0x162030, 0.72, 0.28);
  const steel = std(0x1e2c42, 0.44, 0.52); const truss = std(0x324662, 0.38, 0.58);
  const ledStrip = bas({ color: 0xdbeeff }); const vipT = buildVipSkyboxTexture(); const tiers = [];
  for (let r = 0; r < 10; r++) tiers.push([0, 0.4 + r * 0.84, -40.4 - r * 1.2, 124, 0.84, 1.3]);
  for (let r = 0; r < 8; r++) tiers.push([0, 13.3 + r * 1.06, -52.4 - r * 1.4, 124, 1.06, 1.5]);
  for (const s of [-1, 1]) for (let r = 0; r < 9; r++) tiers.push([s * (60.6 + r * 1.6), 0.5 + r * 1.25, 0, 1.7, 1.25, 76]);
  scene.add(instBoxes(tiers, conc, true, false));

  const walls = [[0, 13.5, -64.4, 128, 27, 1.4], [-75.5, 9.2, 0, 1.4, 18.4, 82], [75.5, 9.2, 0, 1.4, 18.4, 82], [-68.5, 11.5, -48.5, 18, 23, 24], [68.5, 11.5, -48.5, 18, 23, 24], [0, 0.7, 40.5, 124, 1.4, 0.7], [-59.2, 0.7, 0, 0.6, 1.4, 76], [59.2, 0.7, 0, 0.6, 1.4, 76]];
  for (let i = -2; i <= 2; i++) walls.push([i * 22, 11.1, -52.2, 0.5, 2.8, 0.6]);
  scene.add(instBoxes(walls, dark, true, false));

  const vipM = new T.MeshStandardMaterial({ map: vipT, emissiveMap: vipT, emissive: 0xffd28a, emissiveIntensity: 0.75, roughness: 0.23, metalness: 0.54 });
  for (const s of [-1, 1]) {
    const cg = pos(new T.Group(), s * 62.5, 0, -42.5); cg.rotation.y = s * -0.785;
    cg.add(pos(box(19, 23, 2.4, steel), 0, 11.5, 0), pos(box(20, 1.1, 7.5, truss), 0, 22.8, 2.4), pos(box(19.5, 0.34, 0.4, ledStrip), 0, 22.2, 5.9), pos(box(18, 2.4, 0.4, vipM), 0, 11.1, 1.4));
    scene.add(cg);
  }

  const am = new T.InstancedMesh(new T.BoxGeometry(15.2, 0.25, 1.5), dark, 8); const d = new T.Object3D(); const sl = Math.atan2(10, 12.8); let ai = 0;
  for (const s of [-1, 1]) for (const az of [-24, -8, 8, 24]) { d.position.set(s * 67, 6.25, az); d.rotation.set(0, 0, s * sl); d.updateMatrix(); am.setMatrixAt(ai++, d.matrix); }
  am.instanceMatrix.needsUpdate = true; am.frustumCulled = false; scene.add(am);

  scene.add(pos(box(124, 1.15, 0.9, std(0x3b4d66, 0.36, 0.62, { emissive: 0x162944, emissiveIntensity: 0.5 })), 0, 9.25, -51.6), pos(box(122, 2.5, 0.5, vipM), 0, 11.1, -52.5),
    instBoxes([[0, 25.95, -40.1, 124, 0.38, 0.42], [-59.9, 17.85, 0, 0.42, 0.38, 80], [59.9, 17.85, 0, 0.42, 0.38, 80]], ledStrip, false, false));

  const rG = new T.PlaneGeometry(128, 28, 1, 8); rG.rotateX(PI / 2); const rp = rG.attributes.position;
  for (let i = 0; i < rp.count; i++) { const n = (rp.getZ(i) + 14) / 28; rp.setY(i, 26.2 + Math.sin(n * PI) * 3.2 - n * 0.6); }
  rG.computeVertexNormals(); const nr = msh(rG, std(0x1b2638, 0.46, 0.48, { side: T.DoubleSide })); nr.position.set(0, 0, -51.5); scene.add(nr);

  const tr = [[-68, 18.2, 0, 16.5, 0.72, 80], [68, 18.2, 0, 16.5, 0.72, 80], [0, 1.48, 40.5, 124, 0.18, 0.85]];
  for (let i = 0; i < 11; i++) tr.push([-58 + i * 11.6, 26.6, -51, 0.65, 1.35, 25.5]);
  for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) tr.push([s * 68, 17.5, i * 11.5, 15.8, 0.85, 0.55]);
  scene.add(instBoxes(tr, truss, false, false));
}

function buildFloodlightTowers(scene) {
  const mMat = std(0x263142, 0.48, 0.72); const lMat = bas({ color: 0xfff9ea });
  const masts = new T.InstancedMesh(new T.CylinderGeometry(0.45, 1.05, 34, 8), mMat, 4); masts.castShadow = true; masts.frustumCulled = false;
  const bu = { uColor: { value: new T.Color(0xdceeff) }, uOpacity: { value: 0.17 } };
  const bMat = new T.ShaderMaterial({
    uniforms: bu, transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    vertexShader: 'varying vec2 vUv;varying vec3 vN,vV;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 uColor;uniform float uOpacity;varying vec2 vUv;varying vec3 vN,vV;void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),1.65);float ax=smoothstep(0.,.38,vUv.y)*smoothstep(1.,.82,vUv.y);gl_FragColor=vec4(uColor,f*ax*uOpacity);}',
  });
  const [cc, cctx] = mkCv(64, 64); const cg = cctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  cg.addColorStop(0, 'rgba(255,252,235,0.92)'); cg.addColorStop(0.35, 'rgba(205,232,255,0.36)'); cg.addColorStop(1, 'rgba(205,232,255,0)');
  cctx.fillStyle = cg; cctx.fillRect(0, 0, 64, 64);
  const cMat = new T.SpriteMaterial({ map: new T.CanvasTexture(cc), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.78 });
  const addC = (x, y, z, sc) => { const sp = new T.Sprite(cMat); sp.position.set(x, y, z); sp.scale.set(sc, sc * 0.72, 1); scene.add(sp); };
  const addB = (ox, oy, oz, tx, ty, tz, r0, r1) => {
    const o = new T.Vector3(ox, oy, oz); const tg = new T.Vector3(tx, ty, tz); const len = o.distanceTo(tg);
    const g = new T.CylinderGeometry(r0, r1, len, 16, 1, true); g.rotateX(-PI / 2); g.translate(0, 0, len * 0.5);
    const m = msh(g, bMat); m.position.copy(o); m.lookAt(tg); scene.add(m);
  };
  const dm = new T.Object3D(); const hG = new T.BoxGeometry(10, 5, 1.1); const fG = new T.PlaneGeometry(9.2, 4.2);
  [[-64, -46], [64, -46], [-72, 48], [72, 48]].forEach(([tx, tz], i) => {
    const h = tz < 0 ? 29.5 : 38; dm.position.set(tx, h * 0.5, tz); dm.scale.set(1, h / 34, 1); dm.updateMatrix(); masts.setMatrixAt(i, dm.matrix);
    const hd = new T.Group(); hd.position.set(tx, h + 1, tz); hd.lookAt(tx * 0.2, 0, tz * 0.12);
    const fr = msh(hG, mMat); fr.position.z = -0.35; const fc = msh(fG, lMat); fc.position.z = 0.24; hd.add(fr, fc); scene.add(hd);
    addB(tx, h + 0.5, tz, tx * 0.2, 0, tz * 0.12, 2.8, 19.5); addC(tx, h + 1, tz + (tz < 0 ? 1 : -1), 17);
  });
  for (const rx of [-26, 26]) {
    const pd = new T.Group(); pd.position.set(rx, 27.6, -42.5); pd.lookAt(rx * 0.35, 0, -2);
    const gl = pln(7.4, 1.6, lMat); gl.position.z = 0.48; pd.add(box(8, 2.1, 0.9, mMat), gl); scene.add(pd);
    addB(rx, 27.2, -42, rx * 0.35, 0, -2, 2.2, 15.5); addC(rx, 27.4, -41.5, 12.5);
  }
  masts.instanceMatrix.needsUpdate = true; scene.add(masts); return bu;
}

function buildVipSkyboxTexture() {
  const [c, ctx] = mkCv(512, 64); ctx.fillStyle = '#0d1829'; ctx.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 16; i++) {
    const x = i * 32 + 3; const lit = i % 3 !== 1; const g = ctx.createLinearGradient(x, 8, x, 54);
    g.addColorStop(0, lit ? '#334155' : '#162338'); g.addColorStop(0.55, lit ? '#b8833e' : '#1e304c'); g.addColorStop(1, lit ? '#f6c873' : '#263c5e');
    ctx.fillStyle = g; ctx.fillRect(x, 8, 26, 46); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x + 2, 10, 22, 6);
  }
  ctx.fillStyle = '#475569'; ctx.fillRect(0, 0, 512, 6); ctx.fillRect(0, 56, 512, 8);
  const t = mkT(c, true); t.repeat.set(4, 1); return t;
}

function buildJumbotron(scene) {
  const [cv, ctx] = mkCv(512, 128); const tex = mkT(cv); const g = pos(new T.Group(), 0, 21.5, -47); const bm = std(0x101826, 0.4, 0.72);
  g.add(box(18.6, 5, 0.9, bm), pos(pln(17.6, 4.3, bas({ map: tex })), 0, 0, 0.48), pos(box(0.35, 5.2, 0.35, bm), -6.5, 4.6, 0), pos(box(0.35, 5.2, 0.35, bm), 6.5, 4.6, 0));
  scene.add(g); return { canvas: cv, ctx, tex };
}

function buildLedBoards(scene) {
  const [cv, ctx] = mkCv(1024, 64); const tex = mkT(cv, true); tex.wrapT = T.ClampToEdgeWrapping; const m = bas({ map: tex });
  const sg = scaleUvs(new T.PlaneGeometry(68, 1.15), 2.15, 1);
  const w = pos(msh(sg, m), -58.2, 0.62, 0); w.rotation.y = PI / 2;
  const e = pos(msh(sg, m), 58.2, 0.62, 0); e.rotation.y = -PI / 2;
  scene.add(pos(msh(scaleUvs(new T.PlaneGeometry(108, 1.15), 3.4, 1), m), 0, 0.62, -38.4), w, e); return { canvas: cv, ctx, tex };
}

function buildDugouts(scene) {
  const fm = std(0x1e293b, 0.45, 0.65); const gm = std(0x93c5fd, 0.15, 0.2, { transparent: true, opacity: 0.38, side: T.DoubleSide });
  return [-18, 18].map((dx, i) => {
    const g = pos(new T.Group(), dx, 0, -36.8); const b = pos(box(8.6, 0.24, 2.5, fm), 0, 0.12, 0); b.castShadow = b.receiveShadow = true;
    const cp = pos(box(8.6, 0.12, 2.3, gm), 0, 2.08, -0.1); cp.rotation.x = 0.18;
    const tm = bas({ color: i ? 0x38bdf8 : 0xf6b71d });
    g.add(b, pos(box(7.6, 0.72, 0.55, fm), 0, 0.56, -0.58), cp, pos(pln(8.4, 1.9, gm), 0, 1.05, -1.15), pos(box(8.6, 0.14, 0.14, tm), 0, 2.28, 1.02));
    scene.add(g); return tm;
  });
}

function buildCornerFlags(scene) {
  const { halfLength: hl, halfWidth: hw } = P;
  const pm = new T.InstancedMesh(new T.CylinderGeometry(0.04, 0.04, 1.78, 6), std(0xf8fafc, 0.35, 0.25), 4);
  pm.frustumCulled = false; const d = new T.Object3D();
  const flags = [[-hl, -hw, 0.3], [-hl, hw, 1.7], [hl, -hw, 3.1], [hl, hw, 4.5]].map(([cx, cz, ph], i) => {
    d.position.set(cx, 0.89, cz); d.updateMatrix(); pm.setMatrixAt(i, d.matrix);
    const geo = new T.PlaneGeometry(0.76, 0.46, 6, 2); const pos = geo.attributes.position; const uFrac = new Float32Array(pos.count);
    for (let vi = 0; vi < pos.count; vi++) { const px = pos.getX(vi) + 0.38; const u = clamp(px / 0.76, 0, 1); uFrac[vi] = u; pos.setXYZ(vi, px, pos.getY(vi) * (1 - u * 0.72), 0); }
    const mat = std(i < 2 ? 0xf6b71d : 0x38bdf8, 0.6, 0, { side: T.DoubleSide });
    const cl = new T.Mesh(geo, mat); cl.position.set(cx, 1.52, cz); cl.rotation.y = cx < 0 ? -0.35 : PI + 0.35;
    scene.add(cl); return { geo, base: new Float32Array(pos.array), uFrac, phase: ph, mat };
  });
  pm.instanceMatrix.needsUpdate = true; scene.add(pm); return flags;
}

function redrawLedBoard(ctx, hS, aS, isG, fl) {
  if (isG) { ctx.fillStyle = fl ? '#dc2626' : '#f59e0b'; ctx.fillRect(0, 0, 1024, 64); ctx.fillStyle = fl ? '#fef08a' : '#fff'; ctx.font = '900 36px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('GOAL!   GOAL!   GOAL!   SOLARIA NIGHT CUP', 512, 34); return; }
  const g = ctx.createLinearGradient(0, 0, 1024, 0); g.addColorStop(0, '#0c1b36'); g.addColorStop(0.5, '#132b54'); g.addColorStop(1, '#0c1b36');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 64); ctx.fillStyle = hS.primary; ctx.fillRect(0, 0, 1024, 5); ctx.fillStyle = aS.accent; ctx.fillRect(0, 59, 1024, 5);
  ctx.font = '800 24px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f8fafc';
  ctx.fillText(`SOLARIA NIGHT CUP   •   ${hS.name} vs ${aS.name}   •   SHAPE THE MOVE`, 512, 34);
}

function redrawJumbotron(ctx, hS, aS, sh, sa, clk, ph, gb) {
  ctx.fillStyle = '#071122'; ctx.fillRect(0, 0, 512, 128);
  if ((ph === 'goal_celebration' || ph === 'goal_replay') && gb) {
    const g = ctx.createLinearGradient(0, 0, 512, 128); g.addColorStop(0, '#b91c1c'); g.addColorStop(0.5, '#f59e0b'); g.addColorStop(1, '#b91c1c');
    ctx.fillStyle = g; ctx.fillRect(4, 4, 504, 120); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff'; ctx.font = '900 44px "Trebuchet MS",sans-serif'; ctx.fillText('GOAL!', 256, 48);
    ctx.fillStyle = '#fef9c3'; ctx.font = '800 22px "Trebuchet MS",sans-serif'; ctx.fillText(`${(gb.scorerName || 'STRIKER').toUpperCase()}  ${gb.minute || 1}'  •  ${sh} - ${sa}`, 256, 95); return;
  }
  ctx.strokeStyle = '#2b4774'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = hS.primary; ctx.fillRect(18, 28, 14, 72); ctx.fillStyle = aS.secondary; ctx.fillRect(480, 28, 14, 72);
  ctx.fillStyle = '#f8fafc'; ctx.textBaseline = 'middle'; ctx.font = '900 36px "Trebuchet MS",sans-serif';
  ctx.textAlign = 'left'; ctx.fillText(hS.short, 44, 66); ctx.textAlign = 'right'; ctx.fillText(aS.short, 468, 66);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fde047'; ctx.font = '900 48px "Trebuchet MS",sans-serif'; ctx.fillText(`${sh}  -  ${sa}`, 256, 56);
  const m = Math.floor(clk); const s = Math.floor((clk - m) * 60);
  const lbl = ph === 'halftime' ? 'HALF TIME' : ph === 'fulltime' ? 'FULL TIME' : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  ctx.fillStyle = '#93c5fd'; ctx.font = '700 20px "Trebuchet MS",sans-serif'; ctx.fillText(`SOLARIA NIGHT CUP  •  ${lbl}`, 256, 102);
}

function scaleUvs(geo, sx, sy) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); return geo; }
function instBoxes(boxes, mat, rec, cast) {
  const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, boxes.length); const d = new T.Object3D();
  boxes.forEach(([x, y, z, sx, sy, sz], i) => { d.position.set(x, y, z); d.scale.set(sx, sy, sz); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
  m.instanceMatrix.needsUpdate = true; m.receiveShadow = rec; m.castShadow = cast; m.frustumCulled = false; return m;
}

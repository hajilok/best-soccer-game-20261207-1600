// Floodlit 3D broadcast stadium arena: arched steel roof with illuminated trusses, glowing club fascia,
// 6 original club tifo banners, volumetric floodlight shafts, live Jumbotron, LED boards, and Trophy Pedestal.
import * as T from 'three';
import { PITCH_DIMENSIONS as P, STADIUM_THEMES, getClubSpec, clamp } from './match-rules.js';
import { createFloodlightBeamMaterial, createPitchTurfMaterial, createSkyDomeMaterial } from './stadium-shaders.js';

export function createStadiumScene3D(cv, tk = 'twilight') {
  const rd = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }), w = cv?.clientWidth || cv?.width || 1280, h = cv?.clientHeight || cv?.height || 720;
  rd.toneMapping = T.ACESFilmicToneMapping; rd.outputColorSpace = T.SRGBColorSpace; rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFSoftShadowMap;
  rd.setPixelRatio(Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1)); rd.setSize(w, h, false);
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(39.2, w / Math.max(1, h), 1, 450), fog = new T.FogExp2(0x0c1932, 0.0017);
  cam.position.set(0, 35.8, 81.0); cam.lookAt(0, 1.4, -2.2); sc.fog = fog;
  const { material: sm, uniforms: skyUniforms } = createSkyDomeMaterial(), dm = new T.Mesh(new T.SphereGeometry(285, 32, 20), sm); dm.frustumCulled = false; sc.add(dm);
  const hemi = new T.HemisphereLight(0xaad0ff, 0x163b22, 0.94), sun = new T.DirectionalLight(0xfff4e0, 2.45), rim = new T.DirectionalLight(0x99ccff, 1.08);
  sun.position.set(28, 58, 30); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 52, bottom: -52, near: 10, far: 175 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; rim.position.set(-36, 38, -32); sc.add(hemi, sun, rim);
  const s = { renderer: rd, scene: sc, camera: cam, fog, themeKey: 'twilight', lights: { hemi, sun, rim }, skyUniforms, ...buildStadiumArena(sc), lastLedKey: '', lastJumboKey: '', lastClubKey: '', elapsed: 0, _pv: new T.Vector3(), _rc: new T.Raycaster(), _nv: new T.Vector2(), _hp: new T.Vector3(), _gp: new T.Plane(new T.Vector3(0, 1, 0), 0) };
  applyStadiumTheme3D(s, tk); return s;
}

export function applyStadiumTheme3D(s, tk) {
  if (!s) return; const t = STADIUM_THEMES[tk] ?? STADIUM_THEMES.twilight; s.themeKey = t.id;
  s.skyUniforms.uZenith.value.setHex(t.skyZenith); s.skyUniforms.uMid.value.setHex(t.skyMid); s.skyUniforms.uHorizon.value.setHex(t.skyHorizon);
  s.fog.color.setHex(t.fogColor); s.fog.density = t.fogDensity; const { hemi, sun, rim } = s.lights;
  sun.color.setHex(t.sunColor); sun.intensity = t.sunIntensity; sun.position.set(...t.sunPos);
  rim.color.setHex(t.rimColor); rim.intensity = t.rimIntensity; rim.position.set(...t.rimPos);
  hemi.color.setHex(t.hemiSky); hemi.groundColor.setHex(t.hemiGround); hemi.intensity = t.hemiIntensity;
  s.beamUniforms.uOpacity.value = t.beamOpacity; s.beamUniforms.uColor.value.setHex(t.id === 'dusk' ? 0xffd59c : 0xd4ecff); s.renderer.toneMappingExposure = t.exposure;
}

export function updateStadiumScene3D(s, m, dt) {
  if (!s) return; const d = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1); s.elapsed += d; const t = s.elapsed;
  const cam = s.camera, c3 = m?.camera3d, sh = c3?.shake ?? 0;
  const sx = sh > 0.001 ? Math.sin(t * 53.1) * sh * 0.65 : 0, sy = sh > 0.001 ? Math.cos(t * 47.7) * sh * 0.42 : 0, sz = sh > 0.001 ? Math.sin(t * 39.3) * sh * 0.35 : 0;
  if (c3) { cam.position.set(c3.posX + sx, c3.posY + sy, c3.posZ + sz); cam.lookAt(c3.lookX + sx * 0.4, c3.lookY + sy * 0.3, c3.lookZ); const fv = clamp(c3.fov ?? 39.2, 20, 62); if (Math.abs(cam.fov - fv) > 0.01) { cam.fov = fv; cam.updateProjectionMatrix(); } }
  cam.updateMatrixWorld();
  for (const f of s.flags) { const p = f.geo.attributes.position, b = f.base; for (let i = 0; i < p.count; i++) { const u = f.uF[i], w = Math.sin(t * 7.4 - u * 4.8 + f.ph) * 0.13 * u + Math.sin(t * 12.1 - u * 7.2 + f.ph) * 0.035 * u; p.setXYZ(i, b[i * 3], b[i * 3 + 1] + w * 0.25, b[i * 3 + 2] + w); } p.needsUpdate = true; }
  const hk = m?.homeClub ?? 'solaris', ak = m?.awayClub ?? 'borealis', hS = getClubSpec(hk), aS = getClubSpec(ak), ck = `${hk}:${ak}`;
  if (ck !== s.lastClubKey) { s.lastClubKey = ck; s.dugoutTrims[0].color.set(hS.primary); s.dugoutTrims[1].color.set(aS.primary); s.flags.forEach((f, i) => f.mat.color.set(i < 2 ? hS.primary : aS.secondary)); renderStadiumSignage(s, 'tifo', hS, aS); }
  const isG = m?.phase === 'goal_celebration' || m?.phase === 'goal_replay';
  s.accentFascia.color.set(isG ? ((Math.floor(t * 7) & 1) ? '#FDE047' : '#EF4444') : hS.primary);
  s.trophy.group.visible = m?.phase === 'fulltime'; if (s.trophy.group.visible) s.trophy.cup.rotation.y = t * 0.9;
  s.led.tex.offset.x = (s.led.tex.offset.x + d * (isG ? 0.44 : 0.085)) % 1;
  const fb = isG ? (Math.floor(t * 6.5) & 1) : 0, lk = `${ck}:${isG ? 1 : 0}:${fb}`;
  if (lk !== s.lastLedKey) { s.lastLedKey = lk; renderStadiumSignage(s, 'led', hS, aS, isG, fb === 1); }
  const shS = m?.score?.home ?? 0, saS = m?.score?.away ?? 0, jk = `${ck}:${shS}:${saS}:${Math.floor((m?.clockMinutes ?? 0) * 60)}:${m?.phase ?? 'playing'}:${m?.goalBanner?.scorerName ?? ''}`;
  if (jk !== s.lastJumboKey) { s.lastJumboKey = jk; renderStadiumSignage(s, 'jumbo', hS, aS, shS, saS, m?.clockMinutes ?? 0, m?.phase ?? 'playing', m?.goalBanner); }
}

export function projectWorldToHud2D(s, wx, wy, wz, w, h) { const v = s._pv.set(wx, wz, wy).project(s.camera); return { x: (v.x * 0.5 + 0.5) * w, y: (0.5 - v.y * 0.5) * h, visible: v.z >= -1 && v.z <= 1, ndcZ: v.z }; }
export function screenPointToPitchWorld(s, nx, ny) { s._nv.set(nx * 2 - 1, 1 - ny * 2); s._rc.setFromCamera(s._nv, s.camera); const hit = s._rc.ray.intersectPlane(s._gp, s._hp); return hit ? { x: clamp(hit.x, -53, 53), y: clamp(hit.z, -34.5, 34.5) } : { x: 0, y: 0 }; }

function buildStadiumArena(sc) {
  const G = T.Group, M = T.Mesh, BG = T.BoxGeometry, PG = T.PlaneGeometry, CG = T.CylinderGeometry, IM = T.InstancedMesh, O3 = T.Object3D, V3 = T.Vector3, CT = T.CanvasTexture, DS = T.DoubleSide;
  const mkCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const mkT = (c, r = false) => { const t = new CT(c); t.colorSpace = T.SRGBColorSpace; if (r) t.wrapS = T.RepeatWrapping; return t; };
  const pos = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const std = (color, roughness = 0.6, metalness = 0.1, x = null) => new T.MeshStandardMaterial({ color, roughness, metalness, ...x });
  const bas = (o) => new T.MeshBasicMaterial(o), box = (w, h, d, m) => new M(new BG(w, h, d), m), pln = (w, h, m) => new M(new PG(w, h), m);
  const scUv = (g, sx) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i)); return g; };
  const instB = (bs, mat, rec) => { const m = new IM(new BG(1, 1, 1), mat, bs.length), d = new O3(); bs.forEach(([x, y, z, sx, sy, sz], i) => { d.position.set(x, y, z); d.scale.set(sx, sy, sz); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.instanceMatrix.needsUpdate = true; m.receiveShadow = rec; m.frustumCulled = false; return m; };

  const mkP = (w, h, y, m) => { const p = pln(w, h, m); p.rotation.x = -1.571; p.position.y = y; p.receiveShadow = true; return p; };
  sc.add(mkP(146, 98, -0.06, std(0x162233, 0.9, 0.08)), mkP(130, 86, -0.03, std(0x145526, 0.85, 0.03)), mkP(P.halfLength * 2, P.halfWidth * 2, 0, createPitchTurfMaterial()));

  const [vc, vx] = mkCv(512, 64); vx.fillStyle = '#0d1829'; vx.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 16; i++) { const x = i * 32 + 3, l = i % 3 !== 1, g = vx.createLinearGradient(x, 8, x, 54); g.addColorStop(0, l ? '#334155' : '#162338'); g.addColorStop(0.55, l ? '#b8833e' : '#1e304c'); g.addColorStop(1, l ? '#f6c873' : '#263c5e'); vx.fillStyle = g; vx.fillRect(x, 8, 26, 46); vx.fillStyle = 'rgba(255,255,255,.18)'; vx.fillRect(x + 2, 10, 22, 6); }
  vx.fillStyle = '#475569'; vx.fillRect(0, 0, 512, 6); vx.fillRect(0, 56, 512, 8); const vT = mkT(vc, true); vT.repeat.set(4, 1);
  const conc = std(0x283344, 0.86, 0.08), dk = std(0x162030, 0.72, 0.28), st = std(0x22334c, 0.36, 0.62), trM = std(0x526b8c, 0.32, 0.68), ledM = bas({ color: 0xe6f4ff }), accentFascia = bas({ color: 0xf6b71d });
  const vM = std(0xffffff, 0.22, 0.52, { map: vT, emissiveMap: vT, emissive: 0xffd28a, emissiveIntensity: 0.82 }), ts = [];
  for (let r = 0; r < 10; r++) ts.push([0, 0.4 + r * 0.84, -40.4 - r * 1.2, 124, 0.84, 1.3]);
  for (let r = 0; r < 8; r++) ts.push([0, 13.3 + r * 1.06, -52.4 - r * 1.4, 124, 1.06, 1.5]);
  for (const s of [-1, 1]) for (let r = 0; r < 9; r++) ts.push([s * (60.6 + r * 1.6), 0.5 + r * 1.25, 0, 1.7, 1.25, 76]);
  sc.add(instB(ts, conc, true));
  const wl=[[0,13.5,-64.4,128,27,1.4],[-75.5,9.2,0,1.4,18.4,82],[75.5,9.2,0,1.4,18.4,82],[-68.5,11.5,-48.5,18,23,24],[68.5,11.5,-48.5,18,23,24],[0,.7,40.5,124,1.4,.7],[-59.2,.7,0,.6,1.4,76],[59.2,.7,0,.6,1.4,76]];
  for(let i=-2;i<=2;i++)wl.push([i*22,11.1,-52.2,.5,2.8,.6]);sc.add(instB(wl,dk,true));
  for(const s of[-1,1]){const cg=pos(new G(),s*62.5,0,-42.5);cg.rotation.y=s*-.785;cg.add(pos(box(19,23,2.4,st),0,11.5,0),pos(box(20,.9,6.2,trM),0,23.4,2.1),pos(box(19.5,.34,.4,ledM),0,22.9,5.1),pos(box(18,2.4,.4,vM),0,11.1,1.4),pos(box(18.5,.35,.42,accentFascia),0,9.3,1.5));sc.add(cg);}
  const am=new IM(new BG(15.2,.25,1.5),dk,8),dm=new O3(),sl=Math.atan2(10,12.8);let ai=0;
  for(const s of[-1,1])for(const az of[-24,-8,8,24]){dm.position.set(s*67,6.25,az);dm.rotation.set(0,0,s*sl);dm.updateMatrix();am.setMatrixAt(ai++,dm.matrix);}
  am.instanceMatrix.needsUpdate=true;am.frustumCulled=false;sc.add(am);
  sc.add(pos(box(124,1.15,.9,std(0x3b4d66,.34,.62,{emissive:0x1a3052,emissiveIntensity:.6})),0,9.25,-51.6),pos(box(124,.34,.4,accentFascia),0,9.65,-51.1),pos(box(122,2.5,.5,vM),0,11.1,-52.5),instB([[0,26.85,-42.5,124,.4,.42],[-61.2,18.85,0,.42,.38,80],[61.2,18.85,0,.42,.38,80]],ledM,false));
  const rG=new PG(128,24,1,8);rG.rotateX(1.571);const rp=rG.attributes.position;
  for(let i=0;i<rp.count;i++){const n=(rp.getZ(i)+12)/24;rp.setY(i,27.2+Math.sin(n*Math.PI)*3-n*.5);}
  rG.computeVertexNormals();sc.add(pos(new M(rG,std(0x213148,.38,.58,{side:DS})),0,0,-53.5));
  const tr=[[-69,19.2,0,15.5,.68,80],[69,19.2,0,15.5,.68,80],[0,1.48,40.5,124,.18,.85]];
  for(let i=0;i<11;i++)tr.push([-58+i*11.6,27.5,-53,.58,1.15,22.5]);
  for(const s of[-1,1])for(let i=-3;i<=3;i++)tr.push([s*69,18.5,i*11.5,14.8,.75,.5]);
  sc.add(instB(tr,trM,false));

  const mM = std(0x2b394d, 0.42, 0.72), lM = bas({ color: 0xfffcf2 }), ms = new IM(new CG(0.42, 0.95, 34, 8), mM, 4); ms.castShadow = true; ms.frustumCulled = false;
  const { material: bM, uniforms: beamUniforms } = createFloodlightBeamMaterial(), [cc, cx] = mkCv(64, 64), cg = cx.createRadialGradient(32, 32, 2, 32, 32, 31);
  cg.addColorStop(0, 'rgba(255,253,240,.96)'); cg.addColorStop(0.32, 'rgba(210,236,255,.46)'); cg.addColorStop(1, 'rgba(210,236,255,0)'); cx.fillStyle = cg; cx.fillRect(0, 0, 64, 64);
  const cM = new T.SpriteMaterial({ map: new CT(cc), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.88 });
  const addC = (x, y, z, s) => { const sp = new T.Sprite(cM); sp.position.set(x, y, z); sp.scale.set(s, s * 0.68, 1); sc.add(sp); };
  const addB = (ox, oy, oz, tx, ty, tz, r0, r1) => { const o = new V3(ox, oy, oz), tg = new V3(tx, ty, tz), l = o.distanceTo(tg), g = new CG(r0, r1, l, 16, 1, true); g.rotateX(-1.571); g.translate(0, 0, l / 2); const m = new M(g, bM); m.position.copy(o); m.lookAt(tg); sc.add(m); };
  const hG = new BG(9.6, 4.6, 1), fG = new PG(8.8, 3.8);
  [[-61, -44], [61, -44], [-72, 48], [72, 48]].forEach(([tx, tz], i) => {
    const h = tz < 0 ? 28.5 : 38; dm.position.set(tx, h / 2, tz); dm.rotation.set(0, 0, 0); dm.scale.set(1, h / 34, 1); dm.updateMatrix(); ms.setMatrixAt(i, dm.matrix);
    const hd = pos(new G(), tx, h + 1, tz); hd.lookAt(tx * 0.25, 0, tz * 0.1); hd.add(pos(new M(hG, mM), 0, 0, -0.35), pos(new M(fG, lM), 0, 0, 0.24)); sc.add(hd);
    addB(tx, h + 0.5, tz, tx * 0.22, 0, tz * 0.08, 2.4, 21); addC(tx, h + 1, tz + (tz < 0 ? 1.2 : -1.2), 20);
  });
  for (const [rx, tx, tz] of [[-42, -24, 4], [-15, -6, 6], [15, 6, 6], [42, 24, 4]]) {
    const pd = pos(new G(), rx, 26.5, -42.2); pd.lookAt(tx, 0, tz); pd.add(box(7.2, 1.9, 0.85, mM), pos(pln(6.6, 1.4, lM), 0, 0, 0.46)); sc.add(pd);
    addB(rx, 26.2, -41.8, tx, 0, tz, 1.9, 15.5); addC(rx, 26.4, -41.2, 14.5);
  }
  ms.instanceMatrix.needsUpdate = true; sc.add(ms);

  const tifoMats = [[-36, 9.2, -50.8, 0, 14, 2.3, 'home'], [36, 9.2, -50.8, 0, 14, 2.3, 'away'], [-59.4, 2.2, -16, 1.571, 13, 2, 'home'], [-59.4, 2.2, 16, 1.571, 13, 2, 'home'], [59.4, 2.2, -16, -1.571, 13, 2, 'home'], [59.4, 2.2, 16, -1.571, 13, 2, 'away']].map(([x, y, z, ry, w, h, side]) => {
    const [cv, ctx] = mkCv(256, 48), tex = mkT(cv), m = pos(pln(w, h, bas({ map: tex })), x, y, z); m.rotation.y = ry; sc.add(m); return { ctx, tex, side };
  });
  const [jcv, jctx] = mkCv(512, 128), jtex = mkT(jcv), jg = pos(new G(), 0, 22.8, -47.5), jbm = std(0x101826, 0.4, 0.72);
  jg.add(box(18.6, 5, 0.9, jbm), pos(pln(17.6, 4.3, bas({ map: jtex })), 0, 0, 0.48), pos(box(0.35, 5.2, 0.35, jbm), -6.5, 4.6, 0), pos(box(0.35, 5.2, 0.35, jbm), 6.5, 4.6, 0)); sc.add(jg);
  const [lcv, lctx] = mkCv(1024, 64), ltex = mkT(lcv, true); ltex.wrapT = T.ClampToEdgeWrapping; const lm = bas({ map: ltex }), sg = scUv(new PG(68, 1.15), 2.15);
  const lw = pos(new M(sg, lm), -58.2, 0.62, 0), le = pos(new M(sg, lm), 58.2, 0.62, 0); lw.rotation.y = 1.571; le.rotation.y = -1.571;
  sc.add(pos(new M(scUv(new PG(108, 1.15), 3.4), lm), 0, 0.62, -38.4), lw, le);
  const fm = std(0x1e293b, 0.45, 0.65), gm = std(0x93c5fd, 0.15, 0.2, { transparent: true, opacity: 0.38, side: DS });
  const dugoutTrims = [-18, 18].map((dx, i) => { const g = pos(new G(), dx, 0, -36.8), b = pos(box(8.6, 0.24, 2.5, fm), 0, 0.12, 0); b.castShadow = b.receiveShadow = true; const cp = pos(box(8.6, 0.12, 2.3, gm), 0, 2.08, -0.1); cp.rotation.x = 0.18; const tm = bas({ color: i ? 0x38bdf8 : 0xf6b71d }); g.add(b, pos(box(7.6, 0.72, 0.55, fm), 0, 0.56, -0.58), cp, pos(pln(8.4, 1.9, gm), 0, 1.05, -1.15), pos(box(8.6, 0.14, 0.14, tm), 0, 2.28, 1.02)); sc.add(g); return tm; });
  const { halfLength: hl, halfWidth: hw } = P, pm = new IM(new CG(0.04, 0.04, 1.78, 6), std(0xf8fafc, 0.35, 0.25), 4); pm.frustumCulled = false;
  const flags = [[-hl, -hw, 0.3], [-hl, hw, 1.7], [hl, -hw, 3.1], [hl, hw, 4.5]].map(([cx2, cz, ph], i) => {
    dm.position.set(cx2, 0.89, cz); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); pm.setMatrixAt(i, dm.matrix);
    const geo = new PG(0.76, 0.46, 6, 2), p = geo.attributes.position, uF = new Float32Array(p.count);
    for (let vi = 0; vi < p.count; vi++) { const px = p.getX(vi) + 0.38, u = clamp(px / 0.76, 0, 1); uF[vi] = u; p.setXYZ(vi, px, p.getY(vi) * (1 - u * 0.72), 0); }
    const mat = std(i < 2 ? 0xf6b71d : 0x38bdf8, 0.6, 0, { side: DS }), cl = pos(new M(geo, mat), cx2, 1.52, cz); cl.rotation.y = cx2 < 0 ? -0.35 : Math.PI + 0.35; sc.add(cl); return { geo, base: new Float32Array(p.array), uF, ph, mat };
  });
  pm.instanceMatrix.needsUpdate = true; sc.add(pm);

  const tg = pos(new G(), -2.5, 0, 0); tg.visible = false; const gd = std(0xfacc15, 0.22, 0.88, { emissive: 0x92400e, emissiveIntensity: 0.32 }), tbm = std(0x0f172a, 0.35, 0.65);
  const cyl = (r0, r1, h, m, y) => pos(new M(new CG(r0, r1, h, 20), m), 0, y, 0);
  tg.add(cyl(2.8, 3.3, 0.65, tbm, 0.32), cyl(2.85, 2.85, 0.14, bas({ color: 0xfde047 }), 0.68), cyl(0.95, 1.25, 1.3, tbm, 1.3));
  const cup = pos(new G(), 0, 2, 0); cup.add(new M(new T.LatheGeometry([[0.2, 0], [0.42, 0.25], [0.22, 0.75], [0.85, 1.55], [0.95, 2.15], [0.78, 2.2]].map(([r, y]) => new T.Vector2(r, y)), 20), gd));
  for (const s of [-1, 1]) { const h = pos(new M(new T.TorusGeometry(0.42, 0.08, 8, 16, Math.PI), gd), s * 0.85, 1.65, 0); h.rotation.z = s * -1.571; cup.add(h); }
  const { material: spM } = createFloodlightBeamMaterial(); spM.uniforms.uColor.value.setHex(0xfef08a); spM.uniforms.uOpacity.value = 0.24;
  tg.add(cup, pos(new M(new CG(1.4, 5.2, 22, 18, 1, true), spM), 0, 11.5, 0)); sc.add(tg);
  return { beamUniforms, jumbotron: { canvas: jcv, ctx: jctx, tex: jtex }, led: { canvas: lcv, ctx: lctx, tex: ltex }, dugoutTrims, flags, accentFascia, tifoMats, trophy: { group: tg, cup } };
}

function renderStadiumSignage(s, kind, hS, aS, a1, a2, a3, a4, a5) {
  const tx = (x, txt, px, py, sz, col, al = 'center', wt = 900) => { x.fillStyle = col; x.font = `${wt} ${sz}px "Trebuchet MS",sans-serif`; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(txt, px, py); };
  if (kind === 'tifo') { for (const t of s.tifoMats) { const c = t.side === 'home' ? hS : aS, x = t.ctx; x.fillStyle = c.secondary; x.fillRect(0, 0, 256, 48); x.fillStyle = c.primary; x.fillRect(0, 0, 256, 7); x.fillRect(0, 41, 256, 7); tx(x, t.side === 'home' ? `★ ${c.name} ★` : `◆ ${c.name} ◆`, 128, 25, 22, c.primary === '#F8FAFC' ? '#FFF' : '#FEF9C3'); t.tex.needsUpdate = true; } return; }
  if (kind === 'led') {
    const x = s.led.ctx;
    if (a1) { x.fillStyle = a2 ? '#dc2626' : '#f59e0b'; x.fillRect(0, 0, 1024, 64); tx(x, 'GOAL!   GOAL!   GOAL!   SOLARIA NIGHT CUP', 512, 34, 36, a2 ? '#fef08a' : '#fff'); }
    else { const gr = x.createLinearGradient(0, 0, 1024, 0); gr.addColorStop(0, '#0c1b36'); gr.addColorStop(0.5, '#132b54'); gr.addColorStop(1, '#0c1b36'); x.fillStyle = gr; x.fillRect(0, 0, 1024, 64); x.fillStyle = hS.primary; x.fillRect(0, 0, 1024, 5); x.fillStyle = aS.accent; x.fillRect(0, 59, 1024, 5); tx(x, `SOLARIA NIGHT CUP  •  ${hS.name} vs ${aS.name}  •  SHAPE THE MOVE`, 512, 34, 24, '#f8fafc', 'center', 800); }
    s.led.tex.needsUpdate = true; return;
  }
  const x = s.jumbotron.ctx; x.fillStyle = '#071122'; x.fillRect(0, 0, 512, 128);
  if ((a4 === 'goal_celebration' || a4 === 'goal_replay') && a5) { const g = x.createLinearGradient(0, 0, 512, 128); g.addColorStop(0, '#b91c1c'); g.addColorStop(0.5, '#f59e0b'); g.addColorStop(1, '#b91c1c'); x.fillStyle = g; x.fillRect(4, 4, 504, 120); tx(x, 'GOAL!', 256, 48, 44, '#fff'); tx(x, `${(a5.scorerName || 'STRIKER').toUpperCase()}  ${a5.minute || 1}'  •  ${a1} - ${a2}`, 256, 95, 22, '#fef9c3', 'center', 800); }
  else { x.strokeStyle = '#2b4774'; x.lineWidth = 3; x.strokeRect(4, 4, 504, 120); x.fillStyle = hS.primary; x.fillRect(18, 28, 14, 72); x.fillStyle = aS.secondary; x.fillRect(480, 28, 14, 72); tx(x, hS.short, 44, 66, 36, '#f8fafc', 'left'); tx(x, aS.short, 468, 66, 36, '#f8fafc', 'right'); tx(x, `${a1}  -  ${a2}`, 256, 56, 48, '#fde047'); const mn = Math.floor(a3), sc2 = Math.floor((a3 - mn) * 60); tx(x, `SOLARIA NIGHT CUP  •  ${a4 === 'halftime' ? 'HALF TIME' : a4 === 'fulltime' ? 'FULL TIME · 90:00' : `${String(mn).padStart(2, '0')}:${String(sc2).padStart(2, '0')}`}`, 256, 102, 20, '#93c5fd', 'center', 700); }
  s.jumbotron.tex.needsUpdate = true;
}

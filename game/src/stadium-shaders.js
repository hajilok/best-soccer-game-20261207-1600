// Custom GLSL stadium shaders & procedural PBR turf materials: atmospheric sky dome,
// floodlit wet-sheen grass pitch with blade bump map, volumetric floodlight shafts, and dual-layer shot comet ribbon.
import * as T from 'three';
import { PITCH_DIMENSIONS as P } from './match-rules.js';

export function createSkyDomeMaterial() {
  const uniforms = { uZenith: { value: new T.Color(0x050e24) }, uMid: { value: new T.Color(0x163166) }, uHorizon: { value: new T.Color(0x7b4562) } };
  const material = new T.ShaderMaterial({
    uniforms, side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 uZenith,uMid,uHorizon;varying vec3 vD;void main(){float h=clamp(vD.y,0.,1.);vec3 c=mix(uHorizon,uMid,smoothstep(0.,.26,h));c=mix(c,uZenith,smoothstep(.20,.68,h));c+=uHorizon*(exp(-pow((h-.10)*6.5,2.))*.34);float st=step(.9975,fract(sin(dot(floor(vD.xz*260.),vec2(12.9898,78.233)))*43758.5453))*smoothstep(.25,.65,h);c+=vec3(.85,.92,1.)*st*.45;gl_FragColor=vec4(c,1.);}',
  });
  return { material, uniforms };
}

export function createPitchTurfMaterial() {
  const W = 2048, H = 1024, [c, x] = createShaderCanvas(W, H), [rc, rx] = createShaderCanvas(512, 256), [bc, bx] = createShaderCanvas(512, 256);
  for (let i = 0; i < 18; i++) { x.fillStyle = i & 1 ? '#268f41' : '#1b7834'; x.fillRect(Math.floor(i * W / 18), 0, Math.ceil(W / 18) + 1, H); rx.fillStyle = i & 1 ? 'rgb(122,122,122)' : 'rgb(162,162,162)'; rx.fillRect(Math.floor(i * 512 / 18), 0, Math.ceil(512 / 18) + 1, 256); }
  for (let r = 0; r < 10; r++) { x.fillStyle = r & 1 ? 'rgba(5,28,12,.036)' : 'rgba(255,255,235,.032)'; x.fillRect(0, r * H / 10, W, H / 10); }
  bx.fillStyle = 'rgb(128,128,128)'; bx.fillRect(0, 0, 512, 256);
  let sd = 0x51a7c3d1; const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 0x100000000);
  for (let i = 0; i < 20000; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(8,44,16,.09)' : 'rgba(138,224,130,.068)'; x.fillRect(rnd() * W, rnd() * H, 2.2, 1.4); if (i < 9000) { const v = rnd() < 0.5 ? 92 : 172; bx.fillStyle = `rgb(${v},${v},${v})`; bx.fillRect(rnd() * 512, rnd() * 256, 1.5, 1.5); } }
  const { halfLength: hl, halfWidth: hw, penaltyLength: pL, penaltyHalfWidth: pH, goalAreaLength: gL, goalAreaHalfWidth: gH, centerCircleRadius: cR, penaltySpotOffset: pO } = P, sx = W / (hl * 2), sy = H / (hw * 2), mx = (v) => (v + hl) * sx;
  const rg = (px, py, r0, r1, c0, c1, ax, ay, aw, ah) => { const g = x.createRadialGradient(px, py, r0, px, py, r1); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(ax, ay, aw, ah); };
  for (const s of [-1, 1]) { const px = mx(s * (hl - 4.2)); rg(px, 512, 6, 132, 'rgba(128,108,64,.2)', 'rgba(128,108,64,0)', px - 140, 372, 280, 280); rx.fillStyle = 'rgba(218,218,218,.55)'; rx.beginPath(); rx.arc(px / 4, 128, 26, 0, 6.283); rx.fill(); }
  for (const [fx, fy] of [[0.24, 0.26], [0.76, 0.26], [0.24, 0.74], [0.76, 0.74]]) rg(fx * W, fy * H, 40, 760, 'rgba(255,250,224,.085)', 'rgba(255,250,224,0)', 0, 0, W, H);
  const el = (px, py, rx2, ry2, a0 = 0, a1 = 6.283, f = false) => { x.beginPath(); x.ellipse(px, py, rx2, ry2, 0, a0, a1); f ? x.fill() : x.stroke(); };
  const drawL = (lw, col) => {
    x.strokeStyle = x.fillStyle = col; x.lineWidth = lw; x.strokeRect(4, 4, W - 8, H - 8); x.beginPath(); x.moveTo(1024, 4); x.lineTo(1024, H - 4); x.stroke(); el(1024, 512, cR * sx, cR * sy);
    for (const [l, hw2] of [[pL, pH], [gL, gH]]) { x.strokeRect(4, 512 - hw2 * sy, l * sx, hw2 * sy * 2); x.strokeRect(W - 4 - l * sx, 512 - hw2 * sy, l * sx, hw2 * sy * 2); }
    const dA = Math.acos((pL - pO) / cR), wX = mx(-hl + pO), eX = mx(hl - pO); el(wX, 512, cR * sx, cR * sy, -dA, dA); el(eX, 512, cR * sx, cR * sy, Math.PI - dA, Math.PI + dA);
    for (const [cx, cy, a0, a1] of [[4, 4, 0, 1.57], [W - 4, 4, 1.57, 3.14], [W - 4, H - 4, 3.14, 4.71], [4, H - 4, 4.71, 6.28]]) el(cx, cy, 1.25 * sx, 1.25 * sy, a0, a1);
    if (lw < 5) for (const [dx, r] of [[1024, 0.34], [wX, 0.28], [eX, 0.28]]) el(dx, 512, r * sx, r * sy, 0, 6.283, true);
  };
  drawL(8.5, 'rgba(235,252,244,.28)'); drawL(3.8, '#f8fcff');
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, roughnessMap: new T.CanvasTexture(rc), bumpMap: new T.CanvasTexture(bc), bumpScale: 0.08, roughness: 0.92, metalness: 0.06 });
}

export function createFloodlightBeamMaterial() {
  const uniforms = { uColor: { value: new T.Color(0xdceeff) }, uOpacity: { value: 0.17 } };
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    vertexShader: 'varying vec2 vUv;varying vec3 vN,vV;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 uColor;uniform float uOpacity;varying vec2 vUv;varying vec3 vN,vV;void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),1.35);float ax=smoothstep(0.,.14,vUv.y)*pow(1.-vUv.y,1.55);gl_FragColor=vec4(uColor,f*ax*uOpacity);}',
  });
  return { material, uniforms };
}

export function createShotCometMaterial() {
  const uniforms = { uColor: { value: new T.Color(0xffb703) }, uOpacity: { value: 0.98 } };
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, fog: false, side: T.DoubleSide,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 uColor;uniform float uOpacity;varying vec2 vUv;void main(){float edge=1.-abs(vUv.y*2.-1.);float core=smoothstep(.42,.92,edge);float glow=pow(edge,1.15);float tail=.48+.52*pow(vUv.x,.75);vec3 col=mix(uColor,vec3(1.,.98,.84),core*.72);gl_FragColor=vec4(col,(glow*.86+core*.34)*tail*uOpacity);}',
  });
  return { material, uniforms };
}

function createShaderCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

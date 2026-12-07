// 2.5D broadcast stadium & pitch renderer: perspective projection, textured floodlit night turf,
// packed tiered grandstands, illuminated fascia, high-contrast LED boards, dugouts, and chalk lines.
import { CLUBS, PALETTE, PITCH_DIMENSIONS, clamp } from './config.js';

export function projectWorldToScreen(wx, wy, wz, camera, viewW, viewH) {
  const zoom = camera.zoom ?? 1.0;
  const relX = wx - (camera.focusX ?? 0);
  const relY = wy - (camera.focusY ?? 0);
  const persp = clamp(1 + relY * 0.0044, 0.72, 1.34);
  const scaleX = (viewW / 124.0) * zoom;
  const shakeX = camera.shake ? Math.sin(camera.shake * 55) * camera.shake * 4.5 : 0;
  const shakeY = camera.shake ? Math.cos(camera.shake * 47) * camera.shake * 3.0 : 0;
  return {
    x: viewW * 0.5 + relX * scaleX * persp + shakeX,
    y: viewH * 0.565 + relY * (1 + relY * 0.0022) * scaleX * 0.565 - wz * scaleX * 1.28 * persp + shakeY,
    scale: persp * zoom,
    pxPerMeter: scaleX * persp,
  };
}

export function screenToWorldGround(sx, sy, camera, viewW, viewH) {
  const zoom = camera.zoom ?? 1.0;
  const scaleX = (viewW / 124.0) * zoom;
  const rawY = (sy - viewH * 0.565) / (scaleX * 0.565);
  let relY = rawY;
  for (let i = 0; i < 3; i += 1) relY -= (relY * (1 + 0.0022 * relY) - rawY) / (1 + 0.0044 * relY || 1);
  const persp = clamp(1 + relY * 0.0044, 0.72, 1.34);
  return {
    x: clamp((camera.focusX ?? 0) + (sx - viewW * 0.5) / (scaleX * persp), -PITCH_DIMENSIONS.halfLength - 2, PITCH_DIMENSIONS.halfLength + 2),
    y: clamp((camera.focusY ?? 0) + relY, -PITCH_DIMENSIONS.halfWidth - 2, PITCH_DIMENSIONS.halfWidth + 2),
  };
}

export function drawProjectedQuad(ctx, pts, camera, viewW, viewH) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const p = projectWorldToScreen(pts[i][0], pts[i][1], pts[i][2] ?? 0, camera, viewW, viewH);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

export function drawProjectedLine(ctx, ax, ay, az, bx, by, bz, camera, viewW, viewH) {
  const p1 = projectWorldToScreen(ax, ay, az, camera, viewW, viewH);
  const p2 = projectWorldToScreen(bx, by, bz, camera, viewW, viewH);
  ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
}

export function renderStadiumAndPitch(ctx, match, camera, viewW, viewH) {
  const { halfLength: hl, halfWidth: hw } = PITCH_DIMENSIONS;
  const sky = ctx.createLinearGradient(0, 0, 0, viewH * 0.46);
  sky.addColorStop(0, PALETTE.skyTop); sky.addColorStop(0.55, PALETTE.skyMid); sky.addColorStop(0.86, PALETTE.skyHorizon); sky.addColorStop(1, '#583A3B');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, viewW, viewH);

  const dusk = ctx.createRadialGradient(viewW * 0.5, viewH * 0.14, 14, viewW * 0.5, viewH * 0.16, viewW * 0.48);
  dusk.addColorStop(0, 'rgba(245,160,82,0.36)'); dusk.addColorStop(0.55, 'rgba(217,119,6,0.12)'); dusk.addColorStop(1, 'rgba(7,17,33,0)');
  ctx.fillStyle = dusk; ctx.fillRect(0, 0, viewW, viewH * 0.46);

  const bowlTop = Math.max(0, projectWorldToScreen(0, -hw - 16, 0, camera, viewW, viewH).y - 25);
  ctx.fillStyle = '#0B1525'; ctx.fillRect(0, bowlTop, viewW, viewH - bowlTop);

  renderNorthStandArchitecture(ctx, camera, viewW, viewH);
  renderStandSpectators(ctx, match.crowd, ['north', 'west', 'east'], camera, viewW, viewH);
  renderPerimeterLedBoards(ctx, match, camera, viewW, viewH);

  drawProjectedQuad(ctx, [[-hl - 10, -hw - 3.6, 0], [hl + 10, -hw - 3.6, 0], [hl + 10, hw + 6, 0], [-hl - 10, hw + 6, 0]], camera, viewW, viewH);
  ctx.fillStyle = PALETTE.turfApron; ctx.fill();
  renderTeamDugouts(ctx, camera, viewW, viewH);

  const sw = (hl * 2) / 14;
  for (let i = 0; i < 14; i += 1) {
    const x0 = -hl + i * sw;
    drawProjectedQuad(ctx, [[x0, -hw, 0], [x0 + sw, -hw, 0], [x0 + sw, hw, 0], [x0, hw, 0]], camera, viewW, viewH);
    ctx.fillStyle = i % 2 === 0 ? PALETTE.turfLight : PALETTE.turfDark; ctx.fill();
  }

  ctx.save();
  drawProjectedQuad(ctx, [[-hl, -hw, 0], [hl, -hw, 0], [hl, hw, 0], [-hl, hw, 0]], camera, viewW, viewH);
  ctx.clip();
  const grain = getTurfGrainPattern(ctx);
  if (grain) { ctx.globalAlpha = 0.24; ctx.fillStyle = grain; ctx.fillRect(0, 0, viewW, viewH); ctx.globalAlpha = 1; }
  const bh = (hw * 2) / 6;
  for (let b = 0; b < 6; b += 2) {
    drawProjectedQuad(ctx, [[-hl, -hw + b * bh, 0], [hl, -hw + b * bh, 0], [hl, -hw + (b + 1) * bh, 0], [-hl, -hw + (b + 1) * bh, 0]], camera, viewW, viewH);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.032)'; ctx.fill();
  }
  for (const sign of [-1, 1]) {
    const gp = projectWorldToScreen(sign * (hl - 2.8), 0, 0, camera, viewW, viewH);
    const worn = ctx.createRadialGradient(gp.x, gp.y, 4, gp.x, gp.y, 52 * gp.scale);
    worn.addColorStop(0, 'rgba(182,165,98,0.14)'); worn.addColorStop(1, 'rgba(182,165,98,0)');
    ctx.fillStyle = worn; ctx.beginPath(); ctx.ellipse(gp.x, gp.y, 54 * gp.scale, 36 * gp.scale, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const px of [-32, 0, 32]) {
    const lp = projectWorldToScreen(px, 0, 0, camera, viewW, viewH);
    const pool = ctx.createRadialGradient(lp.x, lp.y, 12, lp.x, lp.y, 260 * camera.zoom);
    pool.addColorStop(0, px === 0 ? 'rgba(205,255,214,0.15)' : 'rgba(195,252,210,0.10)'); pool.addColorStop(1, 'rgba(20,80,42,0)');
    ctx.fillStyle = pool; ctx.fillRect(0, 0, viewW, viewH);
  }
  const cP = projectWorldToScreen(0, 0, 0, camera, viewW, viewH);
  const vig = ctx.createRadialGradient(cP.x, cP.y, viewW * 0.25, cP.x, cP.y, viewW * 0.65);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(4,14,20,0.24)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, viewW, viewH);
  ctx.restore();

  renderPitchMarkings(ctx, match, camera, viewW, viewH);
  renderFloodlightBeams(ctx, camera, viewW, viewH);
}

export function renderPitchMarkings(ctx, match, camera, viewW, viewH) {
  const { halfLength: hl, halfWidth: hw, penaltyLength: pl, penaltyHalfWidth: phw, sixYardLength: sl, sixYardHalfWidth: shw, penaltySpotDist: psd, centerCircleRadius: ccr, penaltyArcRadius: par, cornerArcRadius: car } = PITCH_DIMENSIONS;
  ctx.save();
  ctx.strokeStyle = PALETTE.chalk; ctx.fillStyle = PALETTE.chalk;
  ctx.lineWidth = Math.max(1.8, 2.3 * camera.zoom); ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  drawProjectedQuad(ctx, [[-hl, -hw, 0], [hl, -hw, 0], [hl, hw, 0], [-hl, hw, 0]], camera, viewW, viewH); ctx.stroke();
  drawProjectedLine(ctx, 0, -hw, 0, 0, hw, 0, camera, viewW, viewH);

  ctx.beginPath();
  for (let i = 0; i <= 48; i += 1) {
    const a = (i / 48) * Math.PI * 2;
    const p = projectWorldToScreen(Math.cos(a) * ccr, Math.sin(a) * ccr, 0, camera, viewW, viewH);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  const cSpot = projectWorldToScreen(0, 0, 0, camera, viewW, viewH);
  ctx.beginPath(); ctx.arc(cSpot.x, cSpot.y, 3.6 * cSpot.scale, 0, Math.PI * 2); ctx.fill();

  for (const sign of [-1, 1]) {
    const glX = sign * hl; const penX = sign * (hl - pl); const sixX = sign * (hl - sl); const spotX = sign * (hl - psd);
    drawProjectedQuad(ctx, [[glX, -phw, 0], [penX, -phw, 0], [penX, phw, 0], [glX, phw, 0]], camera, viewW, viewH); ctx.stroke();
    drawProjectedQuad(ctx, [[glX, -shw, 0], [sixX, -shw, 0], [sixX, shw, 0], [glX, shw, 0]], camera, viewW, viewH); ctx.stroke();
    const sp = projectWorldToScreen(spotX, 0, 0, camera, viewW, viewH);
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 3.1 * sp.scale, 0, Math.PI * 2); ctx.fill();

    const halfArc = Math.acos(clamp((pl - psd) / par, -1, 1));
    ctx.beginPath();
    for (let i = 0; i <= 24; i += 1) {
      const t = -halfArc + (i / 24) * halfArc * 2;
      const p = projectWorldToScreen(spotX - sign * Math.cos(t) * par, Math.sin(t) * par, 0, camera, viewW, viewH);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  const wave = Math.sin(match.elapsedRealSeconds * 6.5);
  [[-hl, -hw, 0, 0.5], [hl, -hw, 0.5, 1], [hl, hw, 1, 1.5], [-hl, hw, 1.5, 2]].forEach(([cx, cy, a0, a1], idx) => {
    ctx.beginPath();
    for (let i = 0; i <= 10; i += 1) {
      const a = (a0 + (i / 10) * (a1 - a0)) * Math.PI;
      const p = projectWorldToScreen(cx + Math.cos(a) * car, cy + Math.sin(a) * car, 0, camera, viewW, viewH);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    const base = projectWorldToScreen(cx, cy, 0, camera, viewW, viewH);
    const top = projectWorldToScreen(cx, cy, 1.65, camera, viewW, viewH);
    ctx.strokeStyle = '#F8FAFC'; ctx.lineWidth = Math.max(1.4, 2.0 * base.scale);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.fillStyle = cx < 0 ? CLUBS.home.primary : CLUBS.away.secondary;
    ctx.beginPath(); ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + 11.5 * top.scale, top.y + (2.5 + (idx % 2 === 0 ? wave : -wave) * 3.0) * top.scale);
    ctx.lineTo(top.x, top.y + 6.8 * top.scale); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = PALETTE.chalk;
  });
  ctx.restore();
}

export function renderStandSpectators(ctx, crowd, stands, camera, viewW, viewH) {
  const erupting = crowd.eruptionTimer > 0;
  for (let i = 0; i < crowd.spectators.length; i += 1) {
    const fan = crowd.spectators[i];
    if (!stands.includes(fan.stand)) continue;
    const p = projectWorldToScreen(fan.x, fan.y, fan.z + fan.jumpOffset, camera, viewW, viewH);
    if (p.x < -24 || p.x > viewW + 24 || p.y < -24 || p.y > viewH + 24) continue;
    const s = p.scale; const bw = 7.4 * s; const bh = 8.4 * s;
    ctx.fillStyle = fan.shirtColor; ctx.beginPath(); ctx.roundRect(p.x - bw * 0.5, p.y - bh * 0.68, bw, bh, 2.2 * s); ctx.fill();
    ctx.fillStyle = fan.skinTone; ctx.beginPath(); ctx.arc(p.x, p.y - bh * 0.94, 2.45 * s, 0, Math.PI * 2); ctx.fill();
    if (fan.armRaise > 0.28 || (erupting && fan.excitement > 0.45)) {
      const lift = (2.8 + fan.armRaise * 5.8) * s;
      ctx.strokeStyle = fan.shirtColor; ctx.lineWidth = Math.max(1.3, 1.9 * s);
      ctx.beginPath();
      ctx.moveTo(p.x - bw * 0.42, p.y - bh * 0.4); ctx.lineTo(p.x - bw * 0.85, p.y - bh * 0.4 - lift);
      ctx.moveTo(p.x + bw * 0.42, p.y - bh * 0.4); ctx.lineTo(p.x + bw * 0.85, p.y - bh * 0.4 - lift);
      ctx.stroke();
      if (fan.armRaise > 0.45) {
        const sx = Math.cos(fan.scarfAngle) * 11 * s; const sy = Math.sin(fan.scarfAngle) * 5 * s;
        ctx.strokeStyle = fan.scarfColor; ctx.lineWidth = Math.max(1.9, 2.8 * s);
        ctx.beginPath();
        ctx.moveTo(p.x - sx * 0.5, p.y - bh * 1.16 - lift * 0.72 - sy * 0.5);
        ctx.lineTo(p.x + sx * 0.5, p.y - bh * 1.16 - lift * 0.72 + sy * 0.5);
        ctx.stroke();
      }
    }
  }
  if (!stands.includes('north')) return;
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const fl of crowd.flashes) {
    const a = Math.max(0, fl.life / fl.maxLife);
    if (a <= 0.02) continue;
    const p = projectWorldToScreen(fl.x, fl.y, fl.z, camera, viewW, viewH);
    const r = fl.radius * p.pxPerMeter * (0.62 + 0.55 * a);
    const g = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.96 * a})`); g.addColorStop(0.35, `rgba(255,244,200,${0.58 * a})`); g.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function renderSouthTerrace(ctx, crowd, camera, viewW, viewH) {
  const { halfLength: hl, halfWidth: hw } = PITCH_DIMENSIONS;
  drawProjectedQuad(ctx, [[-hl - 18, hw + 4.4, 0], [hl + 18, hw + 4.4, 0], [hl + 18, hw + 11.5, 0], [-hl - 18, hw + 11.5, 0]], camera, viewW, viewH);
  ctx.fillStyle = '#0A1322'; ctx.fill();
  renderStandSpectators(ctx, crowd, ['south'], camera, viewW, viewH);
  const fade = ctx.createLinearGradient(0, viewH - 96, 0, viewH);
  fade.addColorStop(0, 'rgba(6,13,25,0)'); fade.addColorStop(0.42, 'rgba(6,13,25,0.72)'); fade.addColorStop(1, 'rgba(6,13,25,0.94)');
  ctx.fillStyle = fade; ctx.fillRect(0, viewH - 96, viewW, 96);
}

// --- Internal stadium architecture, floodlights, LED boards & procedural turf texture ---
let cachedTurfPattern = null;
function getTurfGrainPattern(ctx) {
  if (cachedTurfPattern !== null || typeof document === 'undefined') return cachedTurfPattern;
  try {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d'); let seed = 0x1a2b3c4d;
    for (let i = 0; i < 1600; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const x = (seed >>> 16) & 127;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const y = (seed >>> 16) & 127;
      g.fillStyle = (i & 1) === 0 ? 'rgba(210,255,210,0.16)' : 'rgba(5,28,12,0.22)'; g.fillRect(x, y, 2, 1);
    }
    cachedTurfPattern = ctx.createPattern(c, 'repeat');
    return cachedTurfPattern;
  } catch { return null; }
}

function renderNorthStandArchitecture(ctx, camera, viewW, viewH) {
  const { halfLength: hl, halfWidth: hw } = PITCH_DIMENSIONS;
  const span = hl + 24;
  for (const [y0, y1, z0, z1, col] of [[-hw - 15, -hw - 11.4, 8.6, 6.2, '#172742'], [-hw - 11.4, -hw - 8.2, 6.2, 4.1, '#1C3050'], [-hw - 8.2, -hw - 5.4, 4.1, 2.1, '#21385C'], [-hw - 5.4, -hw - 3.3, 2.1, 0.6, '#264068']]) {
    drawProjectedQuad(ctx, [[-span, y0, z0], [span, y0, z0], [span, y1, z1], [-span, y1, z1]], camera, viewW, viewH);
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = 'rgba(203,213,225,0.18)'; ctx.lineWidth = 1.1; ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(246,183,29,0.28)'; ctx.lineWidth = 2.4;
  for (const ax of [-44, -22, 0, 22, 44]) drawProjectedLine(ctx, ax, -hw - 14.8, 8.4, ax, -hw - 3.5, 0.7, camera, viewW, viewH);

  for (const s of [-1, 1]) {
    drawProjectedQuad(ctx, [[s * (hl + 25), -hw - 8, 8.2], [s * (hl + 13), -hw - 4, 4.2], [s * (hl + 13), hw + 8, 4.2], [s * (hl + 25), hw + 10, 8.2]], camera, viewW, viewH);
    ctx.fillStyle = s < 0 ? '#241729' : '#132445'; ctx.fill();
    drawProjectedQuad(ctx, [[s * (hl + 13), -hw - 4, 4.2], [s * (hl + 5.2), -hw + 2, 0.7], [s * (hl + 5.2), hw + 4, 0.7], [s * (hl + 13), hw + 8, 4.2]], camera, viewW, viewH);
    ctx.fillStyle = s < 0 ? '#301E33' : '#1A3059'; ctx.fill();
  }

  drawProjectedQuad(ctx, [[-span - 4, -hw - 17, 14.4], [span + 4, -hw - 17, 14.4], [span, -hw - 11.4, 11.0], [-span, -hw - 11.4, 11.0]], camera, viewW, viewH);
  const roof = ctx.createLinearGradient(0, 15, 0, 150); roof.addColorStop(0, '#091221'); roof.addColorStop(1, '#1A2B46');
  ctx.fillStyle = roof; ctx.fill(); ctx.strokeStyle = 'rgba(246,183,29,0.42)'; ctx.lineWidth = 2; ctx.stroke();

  drawProjectedQuad(ctx, [[-15.5, -hw - 15.2, 10.3], [15.5, -hw - 15.2, 10.3], [15.5, -hw - 15.2, 8.85], [-15.5, -hw - 15.2, 8.85]], camera, viewW, viewH);
  ctx.fillStyle = '#0D1B33'; ctx.fill(); ctx.strokeStyle = 'rgba(246,183,29,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
  const mp = projectWorldToScreen(0, -hw - 15.2, 9.55, camera, viewW, viewH);
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.max(8, Math.round(10 * mp.scale))}px "Trebuchet MS", sans-serif`; ctx.fillStyle = '#FEF3C7';
  ctx.fillText('ESTADIO SOLARIA  ·  NIGHT CUP', mp.x, mp.y); ctx.restore();

  for (const tx of [-44, -16, 16, 44]) {
    const p = projectWorldToScreen(tx, -hw - 11.8, 11.6, camera, viewW, viewH);
    const halo = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 48 * p.scale);
    halo.addColorStop(0, 'rgba(255,250,224,0.95)'); halo.addColorStop(0.28, 'rgba(255,232,168,0.40)'); halo.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(p.x, p.y, 48 * p.scale, 0, Math.PI * 2); ctx.fill();
    const bw = 28 * p.scale; const bh = 9 * p.scale;
    ctx.fillStyle = '#0F172A'; ctx.fillRect(p.x - bw * 0.5, p.y - bh * 0.5, bw, bh);
    ctx.fillStyle = '#FFFBEB';
    for (let c = 0; c < 5; c += 1) ctx.fillRect(p.x - bw * 0.38 + (c / 4) * bw * 0.76 - 1.8 * p.scale, p.y - 2.6 * p.scale, 3.6 * p.scale, 5.2 * p.scale);
  }
}

function renderTeamDugouts(ctx, camera, viewW, viewH) {
  const hw = PITCH_DIMENSIONS.halfWidth;
  for (const [x0, x1, acc] of [[-25, -16, CLUBS.home.primary], [16, 25, CLUBS.away.secondary]]) {
    drawProjectedQuad(ctx, [[x0, -hw - 2.5, 0.55], [x1, -hw - 2.5, 0.55], [x1, -hw - 1.3, 0.05], [x0, -hw - 1.3, 0.05]], camera, viewW, viewH);
    ctx.fillStyle = 'rgba(12,24,42,0.85)'; ctx.fill(); ctx.strokeStyle = acc; ctx.lineWidth = 1.6; ctx.stroke();
  }
}

function renderFloodlightBeams(ctx, camera, viewW, viewH) {
  const hw = PITCH_DIMENSIONS.halfWidth;
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (const [srcX, dstX, dstY] of [[-44, -24, -6], [-16, -5, 4], [16, 8, 4], [44, 28, -6]]) {
    const src = projectWorldToScreen(srcX, -hw - 11.8, 11.6, camera, viewW, viewH);
    const dst = projectWorldToScreen(dstX, dstY, 0, camera, viewW, viewH);
    const g = ctx.createLinearGradient(src.x, src.y, dst.x, dst.y);
    g.addColorStop(0, 'rgba(255,246,210,0.14)'); g.addColorStop(0.55, 'rgba(255,244,200,0.036)'); g.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(src.x - 10, src.y); ctx.lineTo(src.x + 10, src.y);
    ctx.lineTo(dst.x + 125 * camera.zoom, dst.y); ctx.lineTo(dst.x - 125 * camera.zoom, dst.y); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function renderPerimeterLedBoards(ctx, match, camera, viewW, viewH) {
  const { halfLength: hl, halfWidth: hw } = PITCH_DIMENSIONS;
  const isGoal = match.crowd.eruptionTimer > 0;
  drawProjectedQuad(ctx, [[-hl - 6, -hw - 3.6, 1.55], [hl + 6, -hw - 3.6, 1.55], [hl + 6, -hw - 3.6, 0], [-hl - 6, -hw - 3.6, 0]], camera, viewW, viewH);
  ctx.fillStyle = isGoal ? (match.crowd.eruptionSide !== 'away' ? '#991B1B' : '#1E3A8A') : '#081427'; ctx.fill();
  ctx.strokeStyle = isGoal ? '#FDE047' : 'rgba(246,183,29,0.72)'; ctx.lineWidth = 1.6; ctx.stroke();

  const sc = `${match.score.home}-${match.score.away}`;
  const scorerClub = match.crowd.eruptionSide === 'away' ? 'BOREALIS' : 'SOLARIS';
  const labels = isGoal ? [`GOAL! ${scorerClub} ${sc}`, 'GOAL! GOAL! GOAL!', `SOLARIA NIGHT CUP · ${sc}`, 'GOAL! GOAL! GOAL!'] : ['SOLARIS FC', 'ESTADIO SOLARIA · NIGHT CUP', 'SHAPE THE MOVE', 'BOREALIS SC'];
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  [-38, -11, 17, 41].forEach((x, i) => {
    const p = projectWorldToScreen(x, -hw - 3.6, 0.78, camera, viewW, viewH);
    ctx.font = `900 ${Math.max(8, Math.round(11 * p.scale))}px "Trebuchet MS", sans-serif`;
    ctx.fillStyle = isGoal ? '#FEF08A' : (i === 0 ? '#F6B71D' : i === 3 ? '#93C5FD' : '#F8FAFC');
    ctx.fillText(labels[i], p.x, p.y);
  });
  ctx.restore();
}

// Dynamic pitch entities: articulated directional players, 3D rising ball with ground-shadow arc,
// spring-mesh goals, tactical press/pass overlays, and perimeter celebration confetti.
import { CLUBS, PALETTE, PITCH_DIMENSIONS, STAMINA_RULES, clamp } from './config.js';
import { drawProjectedLine, drawProjectedQuad, projectWorldToScreen, renderSouthTerrace } from './stadium-renderer.js';

export function renderTacticalPressOverlay(ctx, match, camera, viewW, viewH) {
  if (match.phase === 'kickoff_menu' || match.phase === 'fulltime') return;
  const { ball, players } = match;
  const active = players.find((p) => p.id === match.controlledId) ?? null;
  const owner = players.find((p) => p.id === ball.ownerId) ?? null;
  ctx.save();

  if (match.tacticalOverlay && match.pressTrap) {
    const trap = match.pressTrap;
    const trapAlpha = trap.timer != null ? clamp(trap.timer / 0.35, 0.2, 1) : 1;
    const pT = projectWorldToScreen(trap.x, trap.y, 0.06, camera, viewW, viewH);
    ctx.save();
    ctx.globalAlpha *= trapAlpha;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)'; ctx.strokeStyle = 'rgba(251, 146, 60, 0.88)';
    ctx.lineWidth = 2.4; ctx.setLineDash([7, 4]);
    ctx.beginPath(); ctx.ellipse(pT.x, pT.y, 44 * pT.scale, 25 * pT.scale, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    for (const pid of trap.presserIds) {
      const pr = players.find((p) => p.id === pid);
      if (!pr) continue;
      const pPr = projectWorldToScreen(pr.x, pr.y, 0.06, camera, viewW, viewH);
      drawDashedArrow(ctx, pPr.x, pPr.y, pT.x, pT.y, 'rgba(251, 146, 60, 0.92)', 2.6, 12 * pPr.scale);
      drawGroundRing(ctx, pPr.x, pPr.y, 15 * pPr.scale, 8.5 * pPr.scale, '#FB923C', 2.4);
    }
    ctx.restore();
  } else if (match.tacticalOverlay && match.pressAssignments) {
    for (const [id, task] of match.pressAssignments.entries()) {
      const def = players.find((p) => p.id === id);
      if (!def || task.role !== 'press') continue;
      const pD = projectWorldToScreen(def.x, def.y, 0.05, camera, viewW, viewH);
      const pB = projectWorldToScreen(ball.x, ball.y, 0.05, camera, viewW, viewH);
      const isH = def.team === 'home';
      drawDashedArrow(ctx, pD.x, pD.y, pB.x, pB.y, isH ? 'rgba(251, 146, 60, 0.72)' : 'rgba(96, 165, 250, 0.56)', 2.0, 14 * pD.scale);
      drawGroundRing(ctx, pD.x, pD.y, 14 * pD.scale, 7.8 * pD.scale, isH ? 'rgba(251, 146, 60, 0.85)' : 'rgba(96, 165, 250, 0.65)', 2.0);
    }
  }

  if (match.tacticalOverlay && (owner?.team === 'home' || ball.lastTouchTeam === 'home')) {
    for (const p of players) {
      if (p.team !== 'home' || !p.makingRun || p.id === owner?.id) continue;
      const sP = projectWorldToScreen(p.x, p.y, 0.05, camera, viewW, viewH);
      const eP = projectWorldToScreen(p.runTargetX, p.runTargetY, 0.05, camera, viewW, viewH);
      const d = Math.hypot(eP.x - sP.x, eP.y - sP.y);
      if (d < 18) continue;
      const trim = Math.min(d, 72 * sP.scale);
      drawDashedArrow(ctx, sP.x, sP.y, sP.x + ((eP.x - sP.x) / d) * trim, sP.y + ((eP.y - sP.y) / d) * trim, 'rgba(253, 224, 71, 0.85)', 2.5, 0);
    }
  }

  if (match.passPreview && owner?.team === 'home') {
    const { targetX, targetY, isThrough } = match.passPreview;
    const pF = projectWorldToScreen(owner.x, owner.y, 0.06, camera, viewW, viewH);
    const pT = projectWorldToScreen(targetX, targetY, 0.06, camera, viewW, viewH);
    const col = isThrough ? '#38BDF8' : '#FDE047';
    drawDashedArrow(ctx, pF.x, pF.y, pT.x, pT.y, col, 2.6, 12 * pT.scale);
    drawGroundRing(ctx, pT.x, pT.y, 15.5 * pT.scale, 8.8 * pT.scale, col, 2.5);
  } else if (ball.ownerId === null && ball.passTargetId && (ball.kind === 'pass' || ball.kind === 'through')) {
    const rec = players.find((p) => p.id === ball.passTargetId);
    if (rec) {
      const pB = projectWorldToScreen(ball.x, ball.y, 0.05, camera, viewW, viewH);
      const pR = projectWorldToScreen(rec.x, rec.y, 0.05, camera, viewW, viewH);
      const col = ball.kind === 'through' ? '#38BDF8' : '#FDE047';
      drawDashedArrow(ctx, pB.x, pB.y, pR.x, pR.y, col, 2.6, 14 * pR.scale);
      drawGroundRing(ctx, pR.x, pR.y, 16.5 * pR.scale, 9.2 * pR.scale, col, 2.8);
    }
  }

  if (active) {
    const pA = projectWorldToScreen(active.x, active.y, 0.05, camera, viewW, viewH);
    const rx = 18 * pA.scale; const ry = 10.2 * pA.scale;
    drawGroundRing(ctx, pA.x, pA.y, rx, ry, active.stamina < STAMINA_RULES.lowThreshold ? '#F97316' : '#FDE047', 2.8);
    const aimP = projectWorldToScreen(match.aimWorldX, match.aimWorldY, 0.05, camera, viewW, viewH);
    const ang = Math.atan2(aimP.y - pA.y, aimP.x - pA.x);
    const tx = pA.x + Math.cos(ang) * (rx + 9.5 * pA.scale);
    const ty = pA.y + Math.sin(ang) * (ry + 7.5 * pA.scale);
    ctx.fillStyle = match.chargeKind === 'shot' ? '#FF5A36' : '#FDE047';
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.lineTo(tx - Math.cos(ang - 0.52) * 8.5 * pA.scale, ty - Math.sin(ang - 0.52) * 8.5 * pA.scale);
    ctx.lineTo(tx - Math.cos(ang + 0.52) * 8.5 * pA.scale, ty - Math.sin(ang + 0.52) * 8.5 * pA.scale);
    ctx.closePath(); ctx.fill();

    if (match.chargeKind && match.chargeRatio > 0.02) {
      const bw = 42 * pA.scale; const bh = 6 * pA.scale; const bx = pA.x - bw * 0.5; const by = pA.y + ry + 5 * pA.scale;
      ctx.fillStyle = 'rgba(7, 15, 28, 0.9)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = match.chargeKind === 'shot' ? (match.chargeRatio > 0.85 ? '#EF4444' : '#F97316') : match.chargeKind === 'through' ? '#38BDF8' : '#22C55E';
      ctx.fillRect(bx, by, bw * match.chargeRatio, bh);
    }
  }
  ctx.restore();
}

export function renderGoalsAndNetMesh(ctx, match, layer, camera, viewW, viewH) {
  for (const side of ['west', 'east']) {
    if (layer === 'back') renderGoalBack(ctx, match, side, camera, viewW, viewH);
    else renderGoalFront(ctx, match, side, camera, viewW, viewH);
  }
}

export function renderArticulatedPlayers(ctx, player, match, camera, viewW, viewH) {
  const p = projectWorldToScreen(player.x, player.y, 0, camera, viewW, viewH);
  const s = p.scale * 1.16;
  const club = CLUBS[player.team];
  const isGK = player.role === 'GK';
  const isDiving = player.diveTimer > 0;
  const dirX = Math.cos(player.facing) >= 0 ? 1 : -1;
  const speed = Math.hypot(player.vx, player.vy);
  const stride = speed > 0.5 ? Math.sin(player.stridePhase) : 0;
  const celebrateGoal = match.phase === 'goal_celebration' && match.goalBanner?.scoringTeam === player.team && match.phaseTimer < 2.55;
  const celebrateFull = match.phase === 'fulltime' && ((player.team === 'home' && match.score.home >= match.score.away) || (player.team === 'away' && match.score.away > match.score.home));
  const isScorer = match.goalBanner && player.name === match.goalBanner.scorerName && player.team === match.goalBanner.scoringTeam;

  ctx.save();
  ctx.fillStyle = 'rgba(4, 15, 10, 0.48)';
  ctx.beginPath();
  ctx.ellipse(p.x + clamp(player.x * 0.06, -3.5, 3.5) * s, p.y + 2.4 * s, (isDiving ? 20 : 12.2) * s, 5.4 * s, 0.08 * dirX, 0, Math.PI * 2);
  ctx.fill();

  if (!isGK) {
    const ratio = clamp(player.stamina / STAMINA_RULES.max, 0, 1);
    const low = player.stamina < STAMINA_RULES.lowThreshold;
    const bw = (low ? 27 : 23) * s; const bh = (low ? 4.4 : 3.4) * s;
    const bx = p.x - bw * 0.5; const by = p.y + 7.2 * s;
    ctx.fillStyle = low ? 'rgba(127, 29, 29, 0.92)' : 'rgba(7, 15, 28, 0.80)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = ratio > 0.52 ? PALETTE.emerald : ratio > 0.27 ? PALETTE.amber : PALETTE.danger;
    ctx.fillRect(bx, by, bw * ratio, bh);
  }

  if (isDiving) {
    const prog = 1 - player.diveTimer / (player.diveDuration || 0.78);
    ctx.translate(p.x, p.y - 11 * s - Math.sin(prog * Math.PI) * 15.5 * s);
    ctx.rotate((player.diveDir >= 0 ? 1 : -1) * 1.18);
    ctx.fillStyle = club.gkSecondary; ctx.fillRect(-4 * s, 4 * s, 8 * s, 11.5 * s);
    ctx.fillStyle = club.gkPrimary; ctx.beginPath(); ctx.roundRect(-6.4 * s, -9.5 * s, 12.8 * s, 14.5 * s, 3 * s); ctx.fill();
    ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = club.gkPrimary; ctx.lineWidth = 3.9 * s;
    ctx.beginPath(); ctx.moveTo(-4 * s, -7 * s); ctx.lineTo(-5.5 * s, -22.5 * s); ctx.moveTo(4 * s, -7 * s); ctx.lineTo(5.5 * s, -22.5 * s); ctx.stroke();
    ctx.fillStyle = '#FEF08A'; ctx.beginPath(); ctx.arc(-5.5 * s, -23.5 * s, 3.5 * s, 0, Math.PI * 2); ctx.arc(5.5 * s, -23.5 * s, 3.5 * s, 0, Math.PI * 2); ctx.fill();
    drawHead(ctx, 0, -13.5 * s, 4.6 * s, player.skin, player.hair, 0);
    ctx.restore();
    return;
  }

  const kicking = player.kickAnim > 0;
  const kPh = kicking ? Math.sin((player.kickAnim / 0.28) * Math.PI) : 0;
  const footY = p.y - (celebrateFull ? Math.abs(Math.sin(player.celebratePhase + player.number)) * 7.5 * s : Math.abs(stride) * 2.1 * s);

  ctx.save();
  ctx.translate(p.x, footY);
  ctx.rotate(kicking ? dirX * 0.19 * kPh : clamp(player.vx * 0.022, -0.18, 0.18));

  const strideX = stride * 6.2 * s * dirX;
  const sockCol = isGK ? club.gkSecondary : club.socks;
  const legs = [
    [-2.4 * s * dirX, -2.2 * s * dirX - strideX * 0.85, -1.2 * s - Math.max(0, -stride) * 2.8 * s, true],
    [2.4 * s * dirX, 2.2 * s * dirX + strideX + (kicking ? dirX * 9.5 * s * kPh : 0), -1.2 * s - Math.max(0, stride) * 2.8 * s - (kicking ? 6.2 * s * kPh : 0), false],
  ];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [hipX, fx, fy, dim] of legs) {
    const kx = (hipX + fx) * 0.5 + dirX * 2.2 * s; const ky = (-10.5 * s + fy) * 0.5 - 0.6 * s;
    ctx.strokeStyle = dim ? 'rgba(15, 23, 42, 0.35)' : sockCol; ctx.lineWidth = Math.max(2.6, 3.6 * s);
    ctx.beginPath(); ctx.moveTo(hipX, -10.5 * s); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = sockCol; ctx.lineWidth = Math.max(2.1, 3.0 * s);
    ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = '#0F172A'; ctx.beginPath(); ctx.ellipse(fx + dirX * 1.4 * s, fy + 0.5 * s, 3.4 * s, 1.8 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = club.accent; ctx.fillRect(fx + dirX * 1.0 * s, fy - 0.2 * s, 1.8 * s, 1.0 * s);
  }

  ctx.fillStyle = isGK ? club.gkSecondary : club.shorts;
  ctx.beginPath(); ctx.roundRect(-6.4 * s, -15.2 * s, 12.8 * s, 6.8 * s, 2.4 * s); ctx.fill();

  const armCol = isGK ? club.gkPrimary : (player.team === 'home' ? club.primary : club.secondary);
  const armSw = stride * 5.2 * s * dirX;
  ctx.strokeStyle = armCol; ctx.lineWidth = Math.max(2.2, 3.0 * s);
  ctx.beginPath(); ctx.moveTo(-5.8 * s * dirX, -23.4 * s);
  if (kicking) ctx.lineTo(-10.8 * s * dirX, -17.5 * s);
  else if (celebrateFull || (celebrateGoal && isScorer)) ctx.lineTo(-9.5 * s * dirX, -31.5 * s);
  else ctx.lineTo(-7.6 * s * dirX - armSw * 0.7, -16.8 * s - Math.abs(stride) * 1.5 * s);
  ctx.stroke();

  const tx = -7.3 * s; const ty = -26.8 * s; const tw = 14.6 * s; const th = 12.8 * s;
  ctx.fillStyle = isGK ? club.gkPrimary : club.primary;
  ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 3.4 * s); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 3.4 * s); ctx.clip();
  if (isGK) {
    ctx.fillStyle = club.gkSecondary; ctx.fillRect(tx, ty, tw, 3.4 * s);
  } else if (player.team === 'home') {
    ctx.fillStyle = club.secondary;
    ctx.beginPath(); ctx.moveTo(tx - 2, ty + th * 0.14); ctx.lineTo(tx + tw * 0.42, ty);
    ctx.lineTo(tx + tw + 2, ty + th * 0.86); ctx.lineTo(tx + tw * 0.58, ty + th); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = club.secondary; ctx.fillRect(tx, ty, tw, 4.2 * s);
    ctx.fillRect(tx, ty, 2.7 * s, th); ctx.fillRect(tx + tw - 2.7 * s, ty, 2.7 * s, th);
  }
  const shade = ctx.createLinearGradient(tx, ty, tx, ty + th);
  shade.addColorStop(0, 'rgba(255,255,255,0.22)'); shade.addColorStop(0.55, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(8,15,28,0.26)');
  ctx.fillStyle = shade; ctx.fillRect(tx, ty, tw, th);
  ctx.restore();

  ctx.strokeStyle = 'rgba(10, 18, 30, 0.85)'; ctx.lineWidth = Math.max(1.0, 1.35 * s);
  ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 3.4 * s); ctx.stroke();

  ctx.strokeStyle = armCol; ctx.lineWidth = Math.max(2.2, 3.0 * s);
  ctx.beginPath(); ctx.moveTo(5.8 * s * dirX, -23.4 * s);
  if (kicking) ctx.lineTo(9.8 * s * dirX, -20.5 * s);
  else if (celebrateFull || (celebrateGoal && isScorer)) ctx.lineTo(10.2 * s * dirX, -33.2 * s);
  else if (celebrateGoal && player.number % 2 === 1) ctx.lineTo(10.6 * s * dirX, -28.0 * s);
  else ctx.lineTo(7.4 * s * dirX + armSw * 0.7, -17.2 * s - Math.max(0, stride) * 2.2 * s);
  ctx.stroke();

  if (isGK) {
    ctx.fillStyle = '#FEF08A'; ctx.beginPath();
    ctx.arc(-7.4 * s * dirX, -16.8 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.arc(7.4 * s * dirX, -16.8 * s, 2.5 * s, 0, Math.PI * 2); ctx.fill();
  }

  ctx.font = `900 ${Math.max(7, Math.round(9.0 * s))}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = Math.max(1.9, 2.5 * s);
  ctx.strokeStyle = isGK ? '#07111F' : club.numberStroke; ctx.strokeText(String(player.number), 0, ty + th * 0.56);
  ctx.fillStyle = isGK ? '#FFFFFF' : club.numberColor; ctx.fillText(String(player.number), 0, ty + th * 0.56);

  drawHead(ctx, dirX * 0.85 * s, ty - 4.9 * s, 4.9 * s, player.skin, player.hair, dirX);
  ctx.restore();

  if (player.id === match.controlledId && match.phase !== 'kickoff_menu' && match.phase !== 'fulltime') {
    const triY = footY - 41.5 * s;
    ctx.fillStyle = '#FDE047'; ctx.strokeStyle = '#0F172A'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(p.x, triY + 5.8 * s); ctx.lineTo(p.x - 5.0 * s, triY - 2.0 * s); ctx.lineTo(p.x + 5.0 * s, triY - 2.0 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.font = `800 ${Math.max(8, Math.round(9.5 * s))}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tag = `#${player.number} ${player.name.toUpperCase()}`;
    const lw = ctx.measureText(tag).width + 10;
    ctx.fillStyle = 'rgba(8, 16, 29, 0.86)'; ctx.beginPath(); ctx.roundRect(p.x - lw * 0.5, p.y + 12.6 * s, lw, 13.8 * s, 3.5); ctx.fill();
    ctx.fillStyle = '#FEF08A'; ctx.fillText(tag, p.x, p.y + 19.5 * s);
  }
  ctx.restore();
}

export function renderBallAndRisingArc(ctx, ball, camera, viewW, viewH) {
  ctx.save();
  const groundP = projectWorldToScreen(ball.x, ball.y, 0, camera, viewW, viewH);
  const ballP = projectWorldToScreen(ball.x, ball.y, ball.z, camera, viewW, viewH);
  const heightAbove = Math.max(0, ball.z - 0.44);
  const shadowShrink = 1 / (1 + heightAbove * 0.16);
  const isShot = ball.kind === 'shot';
  const isThrough = ball.kind === 'through';

  if (ball.trail.length >= 2 && ball.ownerId === null && (isShot || isThrough)) {
    for (let i = 1; i < ball.trail.length; i += 1) {
      const a = ball.trail[i - 1]; const b = ball.trail[i]; const r = i / ball.trail.length;
      const ga = projectWorldToScreen(a.x, a.y, 0.03, camera, viewW, viewH);
      const gb = projectWorldToScreen(b.x, b.y, 0.03, camera, viewW, viewH);
      ctx.strokeStyle = isShot ? `rgba(5, 16, 12, ${0.56 * r})` : `rgba(5, 16, 12, ${0.34 * r})`;
      ctx.lineWidth = Math.max(2.4, (isShot ? 7.6 : 4.5) * r * gb.scale); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ga.x, ga.y); ctx.lineTo(gb.x, gb.y); ctx.stroke();
      if (isShot && b.z > 0.68 && i % 5 === 0) {
        const pb = projectWorldToScreen(b.x, b.y, b.z, camera, viewW, viewH);
        ctx.strokeStyle = `rgba(255, 232, 145, ${0.52 * r})`; ctx.lineWidth = 1.4; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(gb.x, gb.y); ctx.lineTo(pb.x, pb.y); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }

  ctx.fillStyle = `rgba(4, 15, 10, ${0.68 * shadowShrink + 0.16})`;
  ctx.beginPath();
  ctx.ellipse(groundP.x, groundP.y + 1.5 * groundP.scale, 10.6 * groundP.scale * shadowShrink, 5.4 * groundP.scale * shadowShrink, 0, 0, Math.PI * 2);
  ctx.fill();

  if (heightAbove > 0.45) {
    ctx.strokeStyle = isShot ? 'rgba(255, 232, 138, 0.72)' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.8; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(groundP.x, groundP.y); ctx.lineTo(ballP.x, ballP.y); ctx.stroke(); ctx.setLineDash([]);
  }

  if (ball.trail.length >= 2 && ball.ownerId === null) {
    for (let i = 1; i < ball.trail.length; i += 1) {
      const a = ball.trail[i - 1]; const b = ball.trail[i]; const r = i / ball.trail.length;
      const pa = projectWorldToScreen(a.x, a.y, a.z, camera, viewW, viewH);
      const pb = projectWorldToScreen(b.x, b.y, b.z, camera, viewW, viewH);
      const wScale = Math.pow(r, 0.75) * pb.scale;
      ctx.strokeStyle = isShot ? `rgba(255, 159, 28, ${0.90 * Math.pow(r, 0.65)})` : isThrough ? `rgba(56, 189, 248, ${0.86 * r})` : `rgba(255, 244, 179, ${0.78 * r})`;
      ctx.lineWidth = Math.max(2.6, (isShot ? 14.0 : isThrough ? 10.2 : 8.6) * wScale); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.92 * Math.pow(r, 0.7)})`;
      ctx.lineWidth = Math.max(1.2, (isShot ? 5.2 : 3.4) * wScale);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
  }

  const r = clamp((7.8 + heightAbove * 0.45) * ballP.scale, 5.8, 14.8);
  if (Math.hypot(ball.vx, ball.vy) > 7) {
    const aura = ctx.createRadialGradient(ballP.x, ballP.y, r * 0.4, ballP.x, ballP.y, r * 2.3);
    aura.addColorStop(0, isShot ? 'rgba(255, 224, 120, 0.72)' : 'rgba(255, 255, 255, 0.52)');
    aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(ballP.x, ballP.y, r * 2.3, 0, Math.PI * 2); ctx.fill();
  }

  const grad = ctx.createRadialGradient(ballP.x - r * 0.32, ballP.y - r * 0.35, r * 0.12, ballP.x, ballP.y, r);
  grad.addColorStop(0, '#FFFFFF'); grad.addColorStop(0.72, '#E2E8F0'); grad.addColorStop(1, '#94A3B8');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(ballP.x, ballP.y, r, 0, Math.PI * 2); ctx.fill();

  ctx.save(); ctx.beginPath(); ctx.arc(ballP.x, ballP.y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#0F172A';
  const ox = Math.sin(ball.rotX) * r * 0.42; const oy = Math.sin(ball.rotY) * r * 0.42;
  for (const [dx, dy, pr] of [[0, 0, 0.36], [0.78, -0.35, 0.31], [-0.76, 0.32, 0.31], [-0.15, -0.85, 0.28], [0.22, 0.84, 0.28]]) {
    drawPentagon(ctx, ballP.x + ox + dx * r, ballP.y + oy + dy * r, pr * r);
  }
  ctx.restore();

  ctx.strokeStyle = '#0F172A'; ctx.lineWidth = Math.max(1.4, 1.7 * ballP.scale);
  ctx.beginPath(); ctx.arc(ballP.x, ballP.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath(); ctx.arc(ballP.x - r * 0.3, ballP.y - r * 0.32, r * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function renderPlayersAndBall(ctx, match, camera, viewW, viewH) {
  renderGoalsAndNetMesh(ctx, match, 'back', camera, viewW, viewH);
  const drawables = match.players.map((item) => ({ sortY: item.y, kind: 'player', item }));
  drawables.push({ sortY: match.ball.y + 0.15, kind: 'ball', item: match.ball });
  drawables.sort((a, b) => a.sortY - b.sortY);
  for (const entry of drawables) {
    if (entry.kind === 'player') renderArticulatedPlayers(ctx, entry.item, match, camera, viewW, viewH);
    else renderBallAndRisingArc(ctx, entry.item, camera, viewW, viewH);
  }
  renderGoalsAndNetMesh(ctx, match, 'front', camera, viewW, viewH);
  renderSouthTerrace(ctx, match.crowd, camera, viewW, viewH);
  renderStadiumConfetti(ctx, match.crowd, camera, viewW, viewH);
}

// --- Internal drawing primitives ---
function drawGroundRing(ctx, x, y, rx, ry, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
}

function drawHead(ctx, hx, hy, r, skin, hair, dirX) {
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.68)'; ctx.lineWidth = 1.0; ctx.stroke();
  ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(hx - dirX * 0.14 * r, hy - 0.24 * r, r, Math.PI * 0.95, Math.PI * 2.05); ctx.closePath(); ctx.fill();
}

function drawDashedArrow(ctx, x1, y1, x2, y2, color, width, stopShort = 0) {
  const dx = x2 - x1; const dy = y2 - y1; const len = Math.hypot(dx, dy);
  if (len < stopShort + 10) return;
  const ex = x1 + (dx / len) * (len - stopShort); const ey = y1 + (dy / len) * (len - stopShort);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash([7, 5]);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
  const a = Math.atan2(dy, dx);
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(ex, ey);
  ctx.lineTo(ex - Math.cos(a - 0.5) * 9, ey - Math.sin(a - 0.5) * 9);
  ctx.lineTo(ex - Math.cos(a + 0.5) * 9, ey - Math.sin(a + 0.5) * 9); ctx.closePath(); ctx.fill();
}

function drawPentagon(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
}

function renderGoalBack(ctx, match, side, camera, viewW, viewH) {
  const { halfLength, goalHalfWidth: gw, goalHeight: gh, goalDepth } = PITCH_DIMENSIONS;
  const sign = side === 'east' ? 1 : -1;
  const glX = sign * halfLength; const bkX = sign * (halfLength + goalDepth);
  const net = match.crowd.nets[side];
  ctx.save();
  drawProjectedQuad(ctx, [[glX, -gw, 0], [bkX, -gw, 0], [bkX, gw, 0], [glX, gw, 0]], camera, viewW, viewH);
  ctx.fillStyle = 'rgba(5, 16, 12, 0.36)'; ctx.fill();

  const cols = net ? net.cols : 9; const rows = net ? net.rows : 5;
  const pt = (c, r) => projectWorldToScreen(bkX + sign * (net ? net.displacements[r * cols + c] : 0) * 1.7, -gw + (c / (cols - 1)) * gw * 2, (r / (rows - 1)) * gh, camera, viewW, viewH);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.62)'; ctx.lineWidth = Math.max(1.0, 1.3 * camera.zoom);
  for (let r = 0; r < rows; r += 1) { ctx.beginPath(); for (let c = 0; c < cols; c += 1) { const p = pt(c, r); if (c === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke(); }
  for (let c = 0; c < cols; c += 1) { ctx.beginPath(); for (let r = 0; r < rows; r += 1) { const p = pt(c, r); if (r === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke(); }

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)'; ctx.lineWidth = Math.max(0.85, 1.05 * camera.zoom);
  for (let d = 1; d <= 4; d += 1) { const wx = glX + (bkX - glX) * (d / 4); drawProjectedLine(ctx, wx, -gw, 0, wx, -gw, gh, camera, viewW, viewH); drawProjectedLine(ctx, wx, -gw, gh, wx, gw, gh, camera, viewW, viewH); }
  for (let r = 1; r < rows; r += 1) drawProjectedLine(ctx, glX, -gw, (r / (rows - 1)) * gh, bkX, -gw, (r / (rows - 1)) * gh, camera, viewW, viewH);
  for (let c = 1; c < cols - 1; c += 1) drawProjectedLine(ctx, glX, -gw + (c / (cols - 1)) * gw * 2, gh, bkX, -gw + (c / (cols - 1)) * gw * 2, gh, camera, viewW, viewH);

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.82)'; ctx.lineWidth = Math.max(1.8, 2.5 * camera.zoom);
  for (const [ax, ay, az, bx, by, bz] of [[bkX, -gw, 0, bkX, gw, 0], [bkX, -gw, 0, bkX, -gw, gh], [bkX, gw, 0, bkX, gw, gh], [bkX, -gw, gh, bkX, gw, gh], [glX, -gw, gh, bkX, -gw, gh], [glX, -gw, 0, bkX, -gw, 0]]) {
    drawProjectedLine(ctx, ax, ay, az, bx, by, bz, camera, viewW, viewH);
  }
  if (net && net.impactTimer > 0) {
    const a = Math.min(1, net.impactTimer / 1.1);
    const hp = projectWorldToScreen(bkX + sign * 0.8, net.impactY, net.impactZ, camera, viewW, viewH);
    const rad = (28 + (1 - a) * 28) * hp.scale;
    const g = ctx.createRadialGradient(hp.x, hp.y, 2, hp.x, hp.y, rad);
    g.addColorStop(0, `rgba(255, 248, 200, ${0.82 * a})`); g.addColorStop(0.5, `rgba(246, 183, 29, ${0.38 * a})`); g.addColorStop(1, 'rgba(246, 183, 29, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hp.x, hp.y, rad, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function renderGoalFront(ctx, match, side, camera, viewW, viewH) {
  const { halfLength, goalHalfWidth: gw, goalHeight: gh, goalDepth } = PITCH_DIMENSIONS;
  const sign = side === 'east' ? 1 : -1;
  const glX = sign * halfLength; const bkX = sign * (halfLength + goalDepth);
  ctx.save();
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.40)'; ctx.lineWidth = Math.max(0.85, 1.05 * camera.zoom);
  for (let d = 1; d <= 4; d += 1) drawProjectedLine(ctx, glX + (bkX - glX) * (d / 4), gw, 0, glX + (bkX - glX) * (d / 4), gw, gh, camera, viewW, viewH);
  for (let r = 1; r < 4; r += 1) drawProjectedLine(ctx, glX, gw, (r / 4) * gh, bkX, gw, (r / 4) * gh, camera, viewW, viewH);

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.82)'; ctx.lineWidth = Math.max(1.8, 2.4 * camera.zoom);
  drawProjectedLine(ctx, glX, gw, gh, bkX, gw, gh, camera, viewW, viewH);
  drawProjectedLine(ctx, glX, gw, 0, bkX, gw, 0, camera, viewW, viewH);

  const postW = Math.max(3.4, 4.6 * camera.zoom); ctx.lineCap = 'round';
  const frame = [[glX, -gw, 0, glX, -gw, gh], [glX, gw, 0, glX, gw, gh], [glX, -gw, gh, glX, gw, gh]];
  for (const [col, w] of [['rgba(15, 23, 42, 0.78)', postW + 2.2], ['#FFFFFF', postW]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    for (const [ax, ay, az, bx, by, bz] of frame) drawProjectedLine(ctx, ax, ay, az, bx, by, bz, camera, viewW, viewH);
  }
  ctx.restore();
}

function renderStadiumConfetti(ctx, crowd, camera, viewW, viewH) {
  if (!crowd.confetti?.length) return;
  ctx.save();
  for (const c of crowd.confetti) {
    const p = projectWorldToScreen(c.x, c.y, c.z, camera, viewW, viewH);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(c.angle);
    ctx.globalAlpha = Math.min(1, clamp(c.life / Math.max(0.1, c.maxLife), 0, 1) * 1.4);
    ctx.fillStyle = c.color;
    const sz = c.size * p.pxPerMeter;
    ctx.fillRect(-sz, -sz * 0.45, sz * 2, sz * 0.9);
    ctx.restore();
  }
  ctx.restore();
}

// Broadcast TV scoreboard, match clock, active player stamina/power HUD, live tactical radar,
// goal celebration lower-third banner, kickoff lobby, and full-time 90:00 match report.
import { CLUBS, FORMATIONS, PALETTE, PITCH_DIMENSIONS, STAMINA_RULES, TACTIC_MODES, clamp } from './config.js';

const FONT = '"Trebuchet MS", sans-serif';

export function formatMatchClock(clockMinutes) {
  const c = clamp(clockMinutes, 0, 90);
  const mins = Math.floor(c);
  return `${String(mins).padStart(2, '0')}:${String(Math.floor((c - mins) * 60)).padStart(2, '0')}`;
}

export function renderScoreboardHud(ctx, match, viewW) {
  const x = 22; const y = 16; const bw = 414; const bh = 56;
  ctx.save();
  drawBox(ctx, x, y, bw, bh, 10, 'rgba(7, 15, 29, 0.92)', 'rgba(255, 255, 255, 0.22)', 1.5);
  drawBox(ctx, x + 2, y + 2, 6, bh - 4, [8, 0, 0, 8], CLUBS.home.primary);

  drawClubCrest(ctx, x + 28, y + 24, 13, 'home');
  drawText(ctx, 'SOLARIS', x + 48, y + 24, `800 17px ${FONT}`, '#FEF3C7', 'left');
  drawBox(ctx, x + 132, y + 7, 86, 34, 7, 'rgba(255, 255, 255, 0.10)');
  drawText(ctx, `${match.score.home}  -  ${match.score.away}`, x + 175, y + 25, `900 25px ${FONT}`, '#FFFFFF');
  drawText(ctx, 'BOREALIS', x + 312, y + 24, `800 17px ${FONT}`, '#DBEAFE', 'right');
  drawClubCrest(ctx, x + 330, y + 24, 13, 'away');

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x + 349, y + 8); ctx.lineTo(x + 349, y + 40); ctx.stroke();

  const half = match.phase === 'fulltime' ? 'FT' : match.phase === 'halftime' ? 'HT' : match.half === 1 ? '1ST' : '2ND';
  drawText(ctx, formatMatchClock(match.clockMinutes), x + 382, y + 20, '900 18px "Trebuchet MS", monospace', match.phase === 'fulltime' ? '#FDE047' : '#34D399');
  drawText(ctx, half, x + 382, y + 36, `700 10px ${FONT}`, '#CBD5E1');

  const poss = match.stats.home.possessionTicks / Math.max(1, match.stats.home.possessionTicks + match.stats.away.possessionTicks);
  ctx.fillStyle = CLUBS.away.secondary; ctx.fillRect(x + 12, y + 46, bw - 24, 4);
  ctx.fillStyle = CLUBS.home.primary; ctx.fillRect(x + 12, y + 46, (bw - 24) * poss, 4);

  const tactic = TACTIC_MODES[match.homeTactic] ?? TACTIC_MODES.balanced;
  const rw = 328; const rx = viewW - rw - 22;
  drawBox(ctx, rx, y, rw, 42, 9, 'rgba(7, 15, 29, 0.90)', 'rgba(255, 255, 255, 0.20)', 1.4);
  ctx.fillStyle = tactic.color; ctx.beginPath(); ctx.arc(rx + 18, y + 21, 5.5, 0, Math.PI * 2); ctx.fill();
  drawText(ctx, `${match.homeFormation}  ·  PRESS: ${tactic.shortLabel}`, rx + 32, y + 21, `800 13px ${FONT}`, '#F8FAFC', 'left');
  drawText(ctx, '[1-3]', rx + rw - 12, y + 21, `700 11px ${FONT}`, '#94A3B8', 'right');

  if (match.eventToast && match.phase !== 'fulltime' && match.phase !== 'goal_celebration') {
    const t = match.eventToast;
    ctx.globalAlpha = clamp(t.timer * 2.2, 0, 1);
    drawBox(ctx, rx, y + 49, rw, 28, 7, t.team === 'home' ? 'rgba(246, 183, 29, 0.95)' : 'rgba(37, 99, 235, 0.95)');
    drawText(ctx, t.text, rx + rw * 0.5, y + 63, `800 12px ${FONT}`, t.team === 'home' ? '#111827' : '#FFFFFF');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export function renderPlayerControlBar(ctx, match, viewW, viewH) {
  if (match.phase === 'kickoff_menu' || match.phase === 'fulltime') return;
  const active = match.players.find((p) => p.id === match.controlledId) ?? match.players[0];
  if (!active) return;

  ctx.save();
  const cw = 312; const ch = 68; const x = 22; const y = viewH - ch - 12;
  drawBox(ctx, x, y, cw, ch, 10, 'rgba(7, 15, 29, 0.93)', 'rgba(255, 255, 255, 0.20)', 1.4);
  drawBox(ctx, x + 10, y + 11, 38, 46, 7, CLUBS.home.primary);
  drawText(ctx, String(active.number), x + 29, y + 34, `900 20px ${FONT}`, '#1B1114');
  drawText(ctx, `${active.name.toUpperCase()}  ·  ${active.role}`, x + 58, y + 19, `800 14px ${FONT}`, '#F8FAFC', 'left');

  const pct = Math.round(clamp(active.stamina, 0, STAMINA_RULES.max));
  const r = pct / 100;
  drawText(ctx, `STAMINA ${pct}%`, x + cw - 14, y + 19, `800 12px ${FONT}`, r > 0.52 ? '#4ADE80' : r > 0.27 ? '#FBBF24' : '#F87171', 'right');
  const bx = x + 58; const bw = cw - 72;
  drawBox(ctx, bx, y + 30, bw, 9, 4, 'rgba(255, 255, 255, 0.14)');
  drawBox(ctx, bx, y + 30, Math.max(4, bw * r), 9, 4, r > 0.52 ? PALETTE.emerald : r > 0.27 ? PALETTE.amber : PALETTE.danger);

  const live = match.chargeKind && match.chargeRatio > 0.02;
  const recent = !live && match.lastPowerDisplay ? match.lastPowerDisplay : null;
  const kind = live ? match.chargeKind : recent?.kind ?? null;
  const val = live ? match.chargeRatio : recent ? recent.ratio : (match.secondManPressActive ? 0.85 : 0);
  const lbl = kind === 'shot' ? `RISING SHOT ${Math.round(val * 100)}%`
    : kind === 'through' ? `THROUGH PACE ${Math.round(val * 100)}%`
    : kind === 'pass' ? `PASS POWER ${Math.round(val * 100)}%`
    : (match.secondManPressActive ? 'TEAM PRESS ACTIVE' : 'SHOT / PASS POWER');

  drawText(ctx, lbl, bx, y + 51, `800 10px ${FONT}`, kind || match.secondManPressActive ? '#FDE047' : '#94A3B8', 'left');
  drawBox(ctx, bx + 124, y + 47, bw - 124, 8, 4, 'rgba(255, 255, 255, 0.14)');
  if (val > 0.01) drawBox(ctx, bx + 124, y + 47, (bw - 124) * val, 8, 4, kind === 'shot' ? '#F97316' : kind === 'through' ? '#38BDF8' : '#FACC15');

  const lw = 424; const lh = 54; const lx = viewW - lw - 22; const ly = viewH - lh - 12;
  drawBox(ctx, lx, ly, lw, lh, 9, 'rgba(7, 15, 29, 0.90)', 'rgba(255, 255, 255, 0.16)', 1.2);
  drawText(ctx, 'WASD Move  ·  SHIFT Sprint  ·  LMB Pass/Tackle  ·  SPACE/RMB Rising Shot', lx + lw * 0.5, ly + 19, `700 11.5px ${FONT}`, '#E2E8F0');
  drawText(ctx, 'F Through-Ball  ·  Q Run/Switch  ·  C Team Press  ·  1-3 Tactics  ·  T Overlay', lx + lw * 0.5, ly + 38, `700 11.5px ${FONT}`, '#94A3B8');
  ctx.restore();
}

export function renderTacticalRadar(ctx, match, viewW, viewH) {
  if (match.phase === 'kickoff_menu' || match.phase === 'fulltime') return;
  const rw = 166; const rh = 96; const rx = (viewW - rw) * 0.5; const ry = viewH - rh - 10;
  const pad = 7; const iw = rw - pad * 2; const ih = rh - pad * 2;
  const { halfLength, halfWidth } = PITCH_DIMENSIONS;

  ctx.save();
  drawBox(ctx, rx, ry, rw, rh, 7, 'rgba(11, 46, 26, 0.92)', 'rgba(255, 255, 255, 0.30)', 1.5);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)'; ctx.lineWidth = 1;
  ctx.strokeRect(rx + pad, ry + pad, iw, ih);
  ctx.beginPath(); ctx.moveTo(rx + rw * 0.5, ry + pad); ctx.lineTo(rx + rw * 0.5, ry + rh - pad); ctx.stroke();
  ctx.beginPath(); ctx.arc(rx + rw * 0.5, ry + rh * 0.5, 11, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(rx + pad, ry + rh * 0.5 - 22, 22, 44);
  ctx.strokeRect(rx + rw - pad - 22, ry + rh * 0.5 - 22, 22, 44);

  const mx = (wx) => rx + pad + ((wx + halfLength) / (halfLength * 2)) * iw;
  const my = (wy) => ry + pad + ((wy + halfWidth) / (halfWidth * 2)) * ih;
  for (const p of match.players) {
    const px = mx(p.x); const py = my(p.y);
    ctx.fillStyle = CLUBS[p.team].primary; ctx.strokeStyle = CLUBS[p.team].secondary; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(px, py, p.id === match.controlledId ? 4.4 : 3.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (p.id === match.controlledId) {
      ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px, py, 6.8, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#0F172A'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(mx(match.ball.x), my(match.ball.y), 3.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function renderGoalBanner(ctx, match, viewW, viewH) {
  if (match.phase !== 'goal_celebration' || !match.goalBanner) return;
  const g = match.goalBanner;
  const bw = 668; const bh = 74; const bx = (viewW - bw) * 0.5; const by = viewH - 180;
  ctx.save();
  const bg = ctx.createLinearGradient(bx, by, bx + bw, by);
  const stops = g.scoringTeam === 'home'
    ? [[0, 'rgba(180,22,32,0.96)'], [0.45, 'rgba(14,24,42,0.96)'], [1, 'rgba(202,138,4,0.96)']]
    : [[0, 'rgba(29,78,216,0.96)'], [0.5, 'rgba(14,24,42,0.96)'], [1, 'rgba(37,99,235,0.96)']];
  stops.forEach(([o, c]) => bg.addColorStop(o, c));
  drawBox(ctx, bx, by, bw, bh, 12, bg, '#FFFFFF', 2.4);
  drawClubCrest(ctx, bx + 42, by + bh * 0.5, 22, g.scoringTeam);
  drawText(ctx, 'GOAL!', bx + 78, by + 29, `900 34px ${FONT}`, '#FDE047', 'left');
  drawText(ctx, `${CLUBS[g.scoringTeam].name}  ·  ${g.minute}' #${g.scorerNumber} ${g.scorerName.toUpperCase()}  —  ${g.shotStyle}`, bx + 78, by + 56, `800 15px ${FONT}`, '#F8FAFC', 'left');
  drawBox(ctx, bx + bw - 122, by + 13, 106, 48, 8, 'rgba(7, 15, 29, 0.88)');
  drawText(ctx, `${match.score.home} - ${match.score.away}`, bx + bw - 69, by + 38, `900 28px ${FONT}`, '#FFFFFF');
  ctx.restore();
}

export function renderFullTimeOverlay(ctx, match, viewW, viewH) {
  if (match.phase !== 'fulltime') return;
  match.uiHitboxes = [];
  const cw = 768; const ch = 496; const cx = (viewW - cw) * 0.5; const cy = (viewH - ch) * 0.5 + 14;
  const homeWin = match.score.home > match.score.away;
  const draw = match.score.home === match.score.away;
  const headline = homeWin ? 'SOLARIS FC WIN THE NIGHT CUP' : draw ? 'HONORS EVEN AT ESTADIO SOLARIA' : 'BOREALIS SC CLAIM FULL-TIME VICTORY';

  ctx.save();
  ctx.fillStyle = 'rgba(6, 13, 25, 0.44)'; ctx.fillRect(0, 0, viewW, viewH);
  drawBox(ctx, cx, cy, cw, ch, 16, 'rgba(8, 17, 33, 0.94)', homeWin ? 'rgba(246, 183, 29, 0.78)' : 'rgba(96, 165, 250, 0.78)', 2.6);
  drawBox(ctx, cx + 2, cy + 2, cw - 4, 46, [14, 14, 0, 0], homeWin ? '#F6B71D' : draw ? '#34D399' : '#2563EB');
  drawText(ctx, 'FULL TIME   ·   90:00', viewW * 0.5, cy + 26, `900 23px ${FONT}`, homeWin || draw ? '#0B1320' : '#FFFFFF');
  drawText(ctx, headline, viewW * 0.5, cy + 72, `800 16px ${FONT}`, '#FDE68A');

  drawClubCrest(ctx, cx + 64, cy + 128, 28, 'home');
  drawClubCrest(ctx, cx + cw - 64, cy + 128, 28, 'away');
  drawText(ctx, 'SOLARIS FC', cx + 106, cy + 128, `900 25px ${FONT}`, '#FEF3C7', 'left');
  drawText(ctx, 'BOREALIS SC', cx + cw - 106, cy + 128, `900 25px ${FONT}`, '#DBEAFE', 'right');
  drawText(ctx, `${match.score.home}  -  ${match.score.away}`, viewW * 0.5, cy + 128, `900 52px ${FONT}`, '#FFFFFF');

  const gStr = (team) => match.goalEvents.filter((e) => e.team === team).map((e) => `${e.minute}' ${e.scorerName}`).join('   •   ') || '—';
  drawText(ctx, gStr('home'), cx + 58, cy + 176, `800 13.5px ${FONT}`, '#FCD34D', 'left');
  drawText(ctx, gStr('away'), cx + cw - 58, cy + 176, `800 13.5px ${FONT}`, '#93C5FD', 'right');

  const h = match.stats.home; const a = match.stats.away;
  const hPoss = Math.round((h.possessionTicks / Math.max(1, h.possessionTicks + a.possessionTicks)) * 100);
  const hPass = h.passesAttempted > 0 ? Math.round((h.passesCompleted / h.passesAttempted) * 100) : 0;
  const aPass = a.passesAttempted > 0 ? Math.round((a.passesCompleted / a.passesAttempted) * 100) : 0;
  const avgS = (t) => Math.round(match.players.filter((p) => p.team === t && p.role !== 'GK').reduce((s, p) => s + p.stamina, 0) / 6);
  const hStam = avgS('home'); const aStam = avgS('away');

  const rows = [
    ['POSSESSION', hPoss, 100 - hPoss, `${hPoss}%`, `${100 - hPoss}%`],
    ['SHOTS (ON TARGET)', h.shots, a.shots, `${h.shots} (${h.shotsOnTarget})`, `${a.shots} (${a.shotsOnTarget})`],
    ['PASS ACCURACY', hPass, aPass, `${hPass}%`, `${aPass}%`],
    ['PRESS RECOVERIES', h.pressRecoveries, a.pressRecoveries, String(h.pressRecoveries), String(a.pressRecoveries)],
    ['AVG STAMINA LEFT', hStam, aStam, `${hStam}%`, `${aStam}%`],
  ];
  const barW = 492; const barX = viewW * 0.5 - barW * 0.5;
  rows.forEach(([label, hv, av, ht, at], idx) => {
    const ry = cy + 210 + idx * 38;
    drawText(ctx, label, viewW * 0.5, ry, `800 13px ${FONT}`, '#CBD5E1');
    drawText(ctx, ht, cx + 54, ry + 13, `900 16px ${FONT}`, '#FDE047', 'left');
    drawText(ctx, at, cx + cw - 54, ry + 13, `900 16px ${FONT}`, '#93C5FD', 'right');
    const share = clamp(hv / Math.max(1, hv + av), 0.08, 0.92);
    drawBox(ctx, barX, ry + 11, barW, 9, 4, 'rgba(255, 255, 255, 0.14)');
    drawBox(ctx, barX, ry + 11, barW * share - 1.5, 9, [4, 0, 0, 4], CLUBS.home.primary);
    drawBox(ctx, barX + barW * share + 1.5, ry + 11, barW * (1 - share) - 1.5, 9, [0, 4, 4, 0], CLUBS.away.secondary);
  });

  const btnY = cy + 418; const bw = 268; const bh = 54;
  const rxB = viewW * 0.5 - bw - 12; const fxB = viewW * 0.5 + 12;
  drawBox(ctx, rxB, btnY, bw, bh, 10, '#F6B71D');
  drawText(ctx, 'PLAY REMATCH  [R]', rxB + bw * 0.5, btnY + bh * 0.5, `900 19px ${FONT}`, '#0F172A');
  match.uiHitboxes.push({ id: 'rematch', x: rxB, y: btnY, w: bw, h: bh });

  drawBox(ctx, fxB, btnY, bw, bh, 10, 'rgba(255, 255, 255, 0.10)', 'rgba(255, 255, 255, 0.28)', 1.6);
  drawText(ctx, `FORMATION: ${match.homeFormation}`, fxB + bw * 0.5, btnY + bh * 0.5, `800 16px ${FONT}`, '#F8FAFC');
  match.uiHitboxes.push({ id: 'cycle-formation', x: fxB, y: btnY, w: bw, h: bh });
  ctx.restore();
}

export function renderKickoffOverlay(ctx, match, viewW, viewH) {
  if (match.phase !== 'kickoff_menu') return;
  match.uiHitboxes = [];
  const cw = 680; const ch = 420; const cx = (viewW - cw) * 0.5; const cy = (viewH - ch) * 0.5 + 14;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 13, 25, 0.52)'; ctx.fillRect(0, 0, viewW, viewH);
  drawBox(ctx, cx, cy, cw, ch, 16, 'rgba(8, 17, 32, 0.94)', 'rgba(246, 183, 29, 0.60)', 2.2);
  drawText(ctx, 'ESTADIO SOLARIA  ·  7v7 FLOODLIT TACTICAL FOOTBALL', viewW * 0.5, cy + 32, `800 13px ${FONT}`, '#F6B71D');
  drawText(ctx, 'SOLARIA NIGHT CUP', viewW * 0.5, cy + 72, `900 42px ${FONT}`, '#FFFFFF');

  drawClubCrest(ctx, viewW * 0.5 - 222, cy + 130, 24, 'home');
  drawClubCrest(ctx, viewW * 0.5 + 222, cy + 130, 24, 'away');
  drawText(ctx, 'SOLARIS FC', viewW * 0.5 - 48, cy + 130, `800 20px ${FONT}`, '#FEF3C7', 'right');
  drawText(ctx, 'BOREALIS SC', viewW * 0.5 + 48, cy + 130, `800 20px ${FONT}`, '#DBEAFE', 'left');
  drawText(ctx, 'VS', viewW * 0.5, cy + 130, `900 15px ${FONT}`, '#94A3B8');

  const keys = Object.keys(FORMATIONS);
  const fW = 186; const fH = 38; const fX0 = viewW * 0.5 - (keys.length * fW + (keys.length - 1) * 14) * 0.5;
  keys.forEach((k, i) => {
    const bx = fX0 + i * (fW + 14); const by = cy + 178; const sel = match.homeFormation === k;
    drawBox(ctx, bx, by, fW, fH, 8, sel ? 'rgba(246, 183, 29, 0.26)' : 'rgba(255, 255, 255, 0.06)', sel ? '#F6B71D' : 'rgba(255, 255, 255, 0.18)', sel ? 2 : 1.2);
    drawText(ctx, FORMATIONS[k].label, bx + fW * 0.5, by + fH * 0.5, `800 12.5px ${FONT}`, sel ? '#FEF08A' : '#CBD5E1');
    match.uiHitboxes.push({ id: `formation:${k}`, x: bx, y: by, w: fW, h: fH });
  });

  drawBox(ctx, cx + 38, cy + 234, cw - 76, 82, 10, 'rgba(255, 255, 255, 0.05)');
  drawText(ctx, 'WASD / Arrows: Move   ·   Mouse: Aim   ·   Shift: Sprint (Stamina)', viewW * 0.5, cy + 258, `700 13.5px ${FONT}`, '#E2E8F0');
  drawText(ctx, 'Left Click / J: Ground Pass or Tackle   ·   Right Click / Space: Rising Shot', viewW * 0.5, cy + 281, `700 13.5px ${FONT}`, '#E2E8F0');
  drawText(ctx, 'F: Through-Ball   ·   Q: Trigger Run / Switch   ·   C: Team Press   ·   1–3: Pressing Line', viewW * 0.5, cy + 302, `700 13.5px ${FONT}`, '#93C5FD');

  const ctaW = 290; const ctaH = 54; const ctaX = viewW * 0.5 - ctaW * 0.5; const ctaY = cy + 338;
  const g = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY + ctaH);
  g.addColorStop(0, '#F6B71D'); g.addColorStop(1, '#F59E0B');
  drawBox(ctx, ctaX, ctaY, ctaW, ctaH, 11, g);
  drawText(ctx, 'KICK OFF MATCH', viewW * 0.5, ctaY + ctaH * 0.5, `900 20px ${FONT}`, '#0F172A');
  match.uiHitboxes.push({ id: 'kickoff', x: ctaX, y: ctaY, w: ctaW, h: ctaH });
  ctx.restore();
}

export function renderPausedOverlay(ctx, match, viewW, viewH) {
  if (match.phase !== 'paused') return;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 13, 25, 0.62)'; ctx.fillRect(0, 0, viewW, viewH);
  drawBox(ctx, viewW * 0.5 - 210, viewH * 0.5 - 86, 420, 172, 14, 'rgba(10, 20, 38, 0.94)', 'rgba(246, 183, 29, 0.55)', 2);
  drawText(ctx, 'MATCH PAUSED', viewW * 0.5, viewH * 0.5 - 24, `900 32px ${FONT}`, '#FFFFFF');
  drawText(ctx, 'Press P or ESC to resume  ·  Press R for instant rematch', viewW * 0.5, viewH * 0.5 + 24, `700 15px ${FONT}`, '#CBD5E1');
  ctx.restore();
}

// --- Internal HUD drawing helpers ---
function drawBox(ctx, x, y, w, h, r, fill, stroke = null, lw = 1) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawText(ctx, text, x, y, font, fill, align = 'center') {
  ctx.font = font; ctx.fillStyle = fill; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawClubCrest(ctx, x, y, r, clubId) {
  ctx.save(); ctx.translate(x, y); ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.86, -r * 0.56); ctx.lineTo(r * 0.72, r * 0.48);
  ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, r * 0.48); ctx.lineTo(-r * 0.86, -r * 0.56); ctx.closePath();
  if (clubId === 'home') {
    ctx.fillStyle = CLUBS.home.primary; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = CLUBS.home.secondary;
    ctx.beginPath(); ctx.moveTo(-r * 0.95, -r * 0.55); ctx.lineTo(-r * 0.32, -r * 0.95);
    ctx.lineTo(r * 0.95, r * 0.52); ctx.lineTo(r * 0.32, r * 0.95); ctx.closePath(); ctx.fill(); ctx.restore();
    drawStar(ctx, 16, r * 0.36, r * 0.16, '#FFF7D6'); ctx.strokeStyle = '#FFF7D6';
  } else {
    ctx.fillStyle = CLUBS.away.secondary; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = '#0F2752'; ctx.fillRect(-r, 0, r * 2, r); ctx.restore();
    drawStar(ctx, 8, r * 0.42, r * 0.15, '#F8FAFC'); ctx.strokeStyle = '#DBEAFE';
  }
  ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
}

function drawStar(ctx, pts, rOut, rIn, color) {
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < pts; i += 1) {
    const a = (i * Math.PI * 2) / pts; const rr = i % 2 === 0 ? rOut : rIn;
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}

// Broadcast TV HUD overlay: scorebug, tactic ticker, player card, live radar, action chips,
// world-projected controlled name tag, goal/replay banners, kickoff lobby, and 90:00 full-time report.
import { FORMATIONS, PITCH_DIMENSIONS as P, STADIUM_THEMES, TACTIC_MODES, getClubSpec, clamp } from './config.js';
import { projectWorldToHud2D } from './scene-3d.js';

const F = '"Trebuchet MS","Segoe UI",system-ui,sans-serif';
const D = 'rgba(7,15,31,0.92)'; const W2 = 'rgba(255,255,255,0.20)'; const G1 = '#F6B71D'; const G2 = '#FDE047';
const bx = (ctx, x, y, w, h, r, fl, st = null, lw = 1) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fl) { ctx.fillStyle = fl; ctx.fill(); } if (st) { ctx.strokeStyle = st; ctx.lineWidth = lw; ctx.stroke(); } };
const tx = (ctx, s, x, y, sz, wt, fl, al = 'center') => { ctx.font = `${wt} ${sz}px ${F}`; ctx.fillStyle = fl; ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); };
const stCol = (sp) => (sp > 45 ? '#34D399' : sp > 24 ? '#F59E0B' : '#EF4444');

export function renderBroadcastHud(ctx, match, scene3d, vw, vh) {
  ctx.clearRect(0, 0, vw, vh); renderScorebug(ctx, match);
  if (match.phase === 'kickoff_menu') { renderKickoffLobby(ctx, match, vw, vh); return; }
  if (match.phase === 'fulltime') { renderFullTimeReport(ctx, match, vw, vh); return; }
  const isGoal = match.phase === 'goal_celebration' || match.phase === 'goal_replay';
  if (!isGoal) {
    renderWorldPlayerTag(ctx, match, scene3d, vw, vh); renderTacticAndTicker(ctx, match, vw);
    renderActivePlayerCard(ctx, match, vh); renderTacticalRadar(ctx, match, vw, vh);
    renderCompactActionChips(ctx, vw, vh);
  }
  renderGoalReplayHud(ctx, match, vw, vh);
  if (match.phase === 'paused') renderPausedOverlay(ctx, vw, vh);
}

export function renderGoalReplayHud(ctx, match, vw, vh) {
  const isRep = match.phase === 'goal_replay' && match.camera3d?.replayActive;
  if (match.phase === 'goal_celebration' || isRep) {
    ctx.save(); bx(ctx, vw - 266, 18, 244, 38, 9, isRep ? 'rgba(185,28,28,0.94)' : D, G2, 1.8);
    tx(ctx, isRep ? 'INSTANT REPLAY  ·  [SPACE] SKIP' : 'GOAL CAM  ·  LIVE STADIUM', vw - 144, 37.5, 12, 900, '#FFF'); ctx.restore();
  }
  if ((match.phase !== 'goal_celebration' && match.phase !== 'goal_replay') || !match.goalBanner) return;
  const g = match.goalBanner; const c = getClubSpec(g.scoringTeam === 'home' ? match.homeClub : match.awayClub);
  const bw = 724; const bh = 78; const x = (vw - bw) * 0.5; const y = vh - 104;
  ctx.save();
  const bg = ctx.createLinearGradient(x, y, x + bw, y); bg.addColorStop(0, c.secondary); bg.addColorStop(0.45, 'rgba(10,19,36,0.95)'); bg.addColorStop(1, c.primary);
  bx(ctx, x, y, bw, bh, 12, bg, '#FFF', 2.4); drawClubCrest(ctx, x + 44, y + 39, 23, c);
  tx(ctx, 'GOAL!', x + 82, y + 29, 36, 900, G2, 'left');
  tx(ctx, `${c.name}  ·  ${g.minute}' #${g.scorerNumber} ${g.scorerName.toUpperCase()}  —  ${g.shotStyle}`, x + 82, y + 57, 14.5, 800, '#F8FAFC', 'left');
  bx(ctx, x + bw - 124, y + 14, 108, 50, 8, D); tx(ctx, `${match.score.home} - ${match.score.away}`, x + bw - 70, y + 40, 29, 900, '#FFF');
  ctx.restore();
}

export function renderKickoffLobby(ctx, match, vw, vh) {
  match.uiHitboxes = [];
  const h = getClubSpec(match.homeClub); const a = getClubSpec(match.awayClub); const th = STADIUM_THEMES[match.stadiumTheme] ?? STADIUM_THEMES.twilight;
  const cw = 720; const ch = 432; const cx = (vw - cw) * 0.5; const cy = (vh - ch) * 0.5 + 18;
  ctx.save(); ctx.fillStyle = 'rgba(5,11,22,0.34)'; ctx.fillRect(0, 0, vw, vh);
  bx(ctx, cx, cy, cw, ch, 16, D, 'rgba(246,183,29,0.72)', 2.4);
  tx(ctx, 'SOLARIA NIGHT CUP 3D', vw * 0.5, cy + 40, 32, 900, '#F8FAFC');
  tx(ctx, 'FLOODLIT 7v7 BROADCAST STADIUM SOCCER · SHAPE THE MOVE', vw * 0.5, cy + 68, 13, 800, G2);

  drawClubCrest(ctx, cx + 106, cy + 128, 28, h); drawClubCrest(ctx, cx + cw - 106, cy + 128, 28, a);
  tx(ctx, h.name, cx + 150, cy + 118, 20, 900, h.accent, 'left'); tx(ctx, 'CLICK TO CYCLE HOME', cx + 150, cy + 140, 11, 700, '#94A3B8', 'left');
  tx(ctx, a.name, cx + cw - 150, cy + 118, 20, 900, a.accent, 'right'); tx(ctx, 'CLICK TO CYCLE AWAY', cx + cw - 150, cy + 140, 11, 700, '#94A3B8', 'right');
  tx(ctx, 'VS', vw * 0.5, cy + 128, 22, 900, '#94A3B8');
  match.uiHitboxes.push({ id: 'cycle-home-club', x: cx + 72, y: cy + 94, w: 248, h: 66 }, { id: 'cycle-away-club', x: cx + cw - 320, y: cy + 94, w: 248, h: 66 });

  tx(ctx, 'FORMATION', cx + 190, cy + 188, 11.5, 800, '#CBD5E1');
  Object.keys(FORMATIONS).forEach((f, i) => {
    const x = cx + 68 + i * 86; const y = cy + 202; const sel = match.homeFormation === f;
    bx(ctx, x, y, 76, 36, 8, sel ? G1 : 'rgba(255,255,255,0.09)', sel ? '#FFF' : W2, 1.5);
    tx(ctx, f, x + 38, y + 19, 14, 900, sel ? '#0B1320' : '#E2E8F0'); match.uiHitboxes.push({ id: `formation:${f}`, x, y, w: 76, h: 36 });
  });
  tx(ctx, 'STADIUM LIGHTING', cx + cw - 190, cy + 188, 11.5, 800, '#CBD5E1');
  bx(ctx, cx + cw - 318, cy + 202, 250, 36, 8, 'rgba(30,58,138,0.55)', 'rgba(147,197,253,0.65)', 1.5);
  tx(ctx, `${th.label}  ↻`, cx + cw - 193, cy + 221, 12.5, 800, '#F8FAFC'); match.uiHitboxes.push({ id: 'toggle-theme', x: cx + cw - 318, y: cy + 202, w: 250, h: 36 });

  bx(ctx, cx + 48, cy + 258, cw - 96, 68, 10, 'rgba(15,23,42,0.80)', W2, 1.2);
  tx(ctx, 'WASD Move · SHIFT Sprint · LMB Pass / Tackle · F Through-Ball / Slide · E Lofted Cross', vw * 0.5, cy + 281, 13, 700, '#E2E8F0');
  tx(ctx, 'SPACE / RMB Rising Shot & Volley · Q 1-2 Run / Switch · C Team Press · 1-3 Tactics · V Camera', vw * 0.5, cy + 306, 12.5, 700, '#94A3B8');
  const kX = (vw - 290) * 0.5; const kY = cy + 346;
  bx(ctx, kX, kY, 290, 54, 10, G1, '#FFF', 2.2); tx(ctx, 'KICK OFF MATCH', kX + 145, kY + 28, 19, 900, '#0B1320');
  match.uiHitboxes.push({ id: 'kickoff', x: kX, y: kY, w: 290, h: 54 }); ctx.restore();
}

export function renderFullTimeReport(ctx, match, vw, vh) {
  match.uiHitboxes = [];
  const h = getClubSpec(match.homeClub); const a = getClubSpec(match.awayClub);
  const cw = 776; const ch = 516; const cx = (vw - cw) * 0.5; const cy = (vh - ch) * 0.5 + 14;
  const hw = match.score.home > match.score.away; const dr = match.score.home === match.score.away;
  ctx.save(); ctx.fillStyle = 'rgba(5,11,22,0.36)'; ctx.fillRect(0, 0, vw, vh);
  bx(ctx, cx, cy, cw, ch, 16, D, hw ? 'rgba(246,183,29,0.80)' : 'rgba(96,165,250,0.80)', 2.5);
  bx(ctx, cx + 2, cy + 2, cw - 4, 46, [14, 14, 0, 0], hw ? G1 : dr ? '#34D399' : '#2563EB');
  tx(ctx, 'FULL TIME   ·   90:00', vw * 0.5, cy + 26, 23, 900, hw || dr ? '#0B1320' : '#FFF');
  tx(ctx, hw ? `${h.name} CLAIM THE SOLARIA NIGHT CUP` : dr ? 'HONORS EVEN AT ESTADIO SOLARIA' : `${a.name} WIN AT FULL TIME`, vw * 0.5, cy + 72, 15.5, 800, '#FDE68A');

  drawClubCrest(ctx, cx + 66, cy + 126, 28, h); drawClubCrest(ctx, cx + cw - 66, cy + 126, 28, a);
  tx(ctx, h.name, cx + 108, cy + 126, 23, 900, '#FEF3C7', 'left'); tx(ctx, a.name, cx + cw - 108, cy + 126, 23, 900, '#DBEAFE', 'right');
  tx(ctx, `${match.score.home}  -  ${match.score.away}`, vw * 0.5, cy + 127, 44, 900, '#FFF');
  const gl = (t) => match.goalEvents.filter((e) => e.team === t).map((e) => `${e.minute}' ${e.scorerName}`).join('  ·  ') || '—';
  tx(ctx, gl('home'), cx + 56, cy + 168, 12.5, 700, G2, 'left'); tx(ctx, gl('away'), cx + cw - 56, cy + 168, 12.5, 700, '#93C5FD', 'right');

  const m = pickManOfTheMatch(match);
  bx(ctx, vw * 0.5 - 165, cy + 184, 330, 26, 13, 'rgba(246,183,29,0.18)', 'rgba(246,183,29,0.65)', 1.2);
  tx(ctx, `PLAYER OF THE MATCH · #${m.number} ${m.name.toUpperCase()} (${m.rating})`, vw * 0.5, cy + 198, 11.5, 800, G2);

  const sh = match.stats.home; const sa = match.stats.away;
  const pH = Math.round((sh.possessionTicks / Math.max(1, sh.possessionTicks + sa.possessionTicks)) * 100);
  const pA = (s) => s.passesAttempted ? Math.round((s.passesCompleted / s.passesAttempted) * 100) : 100;
  const av = (t) => { const ps = match.players.filter((p) => p.team === t && p.role !== 'GK'); return Math.round(ps.reduce((ac, p) => ac + p.stamina, 0) / Math.max(1, ps.length)); };
  [['POSSESSION', `${pH}%`, `${100 - pH}%`, pH / 100], ['SHOTS (ON TARGET)', `${sh.shots} (${sh.shotsOnTarget})`, `${sa.shots} (${sa.shotsOnTarget})`, sh.shots / Math.max(1, sh.shots + sa.shots)],
    ['PASS ACCURACY', `${pA(sh)}%`, `${pA(sa)}%`, pA(sh) / Math.max(1, pA(sh) + pA(sa))], ['PRESS RECOVERIES', `${sh.pressRecoveries}`, `${sa.pressRecoveries}`, sh.pressRecoveries / Math.max(1, sh.pressRecoveries + sa.pressRecoveries)],
    ['AVG STAMINA LEFT', `${av('home')}%`, `${av('away')}%`, av('home') / Math.max(1, av('home') + av('away'))],
  ].forEach(([l, lv, rv, fr], i) => {
    const ry = cy + 234 + i * 38;
    tx(ctx, l, vw * 0.5, ry, 11.5, 800, '#94A3B8'); tx(ctx, lv, cx + 62, ry + 13, 15, 800, '#FEF08A', 'left'); tx(ctx, rv, cx + cw - 62, ry + 13, 15, 800, '#BFDBFE', 'right');
    bx(ctx, cx + 154, ry + 10, cw - 308, 8, 4, 'rgba(37,99,235,0.78)'); bx(ctx, cx + 154, ry + 10, Math.max(8, (cw - 308) * clamp(fr, 0.08, 0.92)), 8, 4, h.primary);
  });
  const by = cy + 440;
  bx(ctx, cx + 96, by, 266, 50, 10, G1, '#FFF', 2); tx(ctx, 'PLAY REMATCH  [R]', cx + 229, by + 26, 17, 900, '#0B1320');
  bx(ctx, cx + cw - 362, by, 266, 50, 10, 'rgba(30,41,59,0.92)', 'rgba(148,163,184,0.65)', 1.5); tx(ctx, `FORMATION: ${match.homeFormation}`, cx + cw - 229, by + 26, 15, 800, '#E2E8F0');
  match.uiHitboxes.push({ id: 'rematch', x: cx + 96, y: by, w: 266, h: 50 }, { id: 'cycle-formation', x: cx + cw - 362, y: by, w: 266, h: 50 }); ctx.restore();
}

export function renderPausedOverlay(ctx, vw, vh) {
  ctx.save(); ctx.fillStyle = 'rgba(5,11,22,0.56)'; ctx.fillRect(0, 0, vw, vh);
  bx(ctx, vw * 0.5 - 220, vh * 0.5 - 86, 440, 172, 14, D, G1, 2.2);
  tx(ctx, 'MATCH PAUSED', vw * 0.5, vh * 0.5 - 36, 28, 900, '#FFF');
  tx(ctx, 'Press P or ESC to Resume  ·  Press R for Rematch', vw * 0.5, vh * 0.5 + 12, 15, 700, '#CBD5E1');
  tx(ctx, 'V Camera · T Tactical Overlay · M Audio · 1-3 Tactics', vw * 0.5, vh * 0.5 + 48, 13, 700, '#94A3B8'); ctx.restore();
}

function renderScorebug(ctx, match) {
  const h = getClubSpec(match.homeClub); const a = getClubSpec(match.awayClub);
  ctx.save(); bx(ctx, 22, 16, 368, 54, 10, D, W2, 1.5);
  ctx.fillStyle = h.primary; ctx.fillRect(24, 20, 4, 46); ctx.fillStyle = a.secondary; ctx.fillRect(298, 20, 4, 46);
  drawClubCrest(ctx, 48, 43, 14, h); tx(ctx, h.short, 70, 44, 16, 900, '#F8FAFC', 'left');
  bx(ctx, 114, 25, 92, 36, 7, 'rgba(15,23,42,0.98)', W2, 1.2); tx(ctx, `${match.score.home}  -  ${match.score.away}`, 160, 44, 24, 900, '#FFF');
  tx(ctx, a.short, 250, 44, 16, 900, '#E2E8F0', 'right'); drawClubCrest(ctx, 274, 43, 14, a);
  const m = Math.floor(match.clockMinutes); const s = Math.floor((match.clockMinutes - m) * 60);
  tx(ctx, match.phase === 'fulltime' ? '90:00' : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`, 346, 38, 18, 900, match.phase === 'fulltime' ? G2 : '#34D399');
  tx(ctx, match.phase === 'fulltime' ? 'FT' : match.phase === 'halftime' ? 'HT' : match.half === 1 ? '1ST' : '2ND', 346, 57, 10.5, 800, '#94A3B8'); ctx.restore();
}

function renderTacticAndTicker(ctx, match, vw) {
  const tac = TACTIC_MODES[match.homeTactic] ?? TACTIC_MODES.balanced; const rx = vw - 352;
  ctx.save(); bx(ctx, rx, 16, 330, 42, 10, D, W2, 1.3);
  ctx.fillStyle = tac.color; ctx.beginPath(); ctx.arc(rx + 20, 37, 5.5, 0, 6.283); ctx.fill();
  tx(ctx, `${match.homeFormation}  ·  ${tac.label}`, rx + 34, 38, 13.5, 800, '#F8FAFC', 'left');
  tx(ctx, `${match.camera3d?.mode?.toUpperCase() ?? 'BROADCAST'} [V]`, rx + 316, 38, 11, 700, '#94A3B8', 'right');
  if (match.eventToast) {
    const isH = match.eventToast.team === 'home';
    bx(ctx, rx, 66, 330, 32, 8, isH ? 'rgba(246,183,29,0.94)' : 'rgba(37,99,235,0.94)', '#FFF', 1.2);
    tx(ctx, match.eventToast.text, rx + 165, 83, 12.5, 900, isH ? '#0B1320' : '#FFF');
  }
  ctx.restore();
}

function renderWorldPlayerTag(ctx, match, scene3d, vw, vh) {
  if (!scene3d || match.camera3d?.replayActive) return;
  const a = match.players.find((p) => p.id === match.controlledId); if (!a) return;
  const p = projectWorldToHud2D(scene3d, a.x, a.y, 0, vw, vh); if (!p.visible || p.y < 85 || p.y > vh - 125) return;
  const lbl = `#${a.number} ${a.name.toUpperCase()}`; ctx.save(); ctx.font = `800 11px ${F}`;
  const tw = ctx.measureText(lbl).width + 16; const x0 = p.x - tw * 0.5;
  bx(ctx, x0, p.y + 13, tw, 24, 5, D, 'rgba(253,224,71,0.72)', 1);
  tx(ctx, lbl, p.x, p.y + 22, 11, 800, '#FEF08A');
  const sp = clamp(a.stamina / 100, 0, 1); const sc = stCol(a.stamina);
  bx(ctx, x0 + 6, p.y + 30.5, tw - 12, 3.5, 2, W2); bx(ctx, x0 + 6, p.y + 30.5, Math.max(4, (tw - 12) * sp), 3.5, 2, sc); ctx.restore();
}

function renderActivePlayerCard(ctx, match, vh) {
  const a = match.players.find((p) => p.id === match.controlledId); if (!a) return;
  const c = getClubSpec(match.homeClub); const x = 22; const y = vh - 80; const w = 318;
  ctx.save(); bx(ctx, x, y, w, 64, 10, D, W2, 1.3);
  bx(ctx, x + 10, y + 10, 42, 44, 7, c.primary); tx(ctx, String(a.number), x + 31, y + 33, 22, 900, c.primary === '#1E293B' ? G2 : '#0B1320');
  tx(ctx, `${a.name.toUpperCase()} · ${a.role}`, x + 62, y + 20, 14, 800, '#F8FAFC', 'left');
  const sp = Math.round(a.stamina); const sc = stCol(sp);
  tx(ctx, `STAMINA ${sp}%`, x + w - 12, y + 20, 12.5, 800, sc, 'right');
  const gx = x + 62; const gw = w - 74; bx(ctx, gx, y + 30, gw, 9, 4.5, W2); bx(ctx, gx, y + 30, Math.max(4, gw * (sp / 100)), 9, 4.5, sc);
  const k = match.chargeKind ?? match.lastPowerDisplay?.kind ?? null; const v = match.chargeKind ? match.chargeRatio : (match.lastPowerDisplay?.ratio ?? 0);
  const lb = k ? `${{ shot: 'RISING SHOT', through: 'THROUGH-BALL', cross: 'LOFTED CROSS' }[k] ?? 'PASS POWER'} ${Math.round(v * 100)}%` : (match.secondManPressActive ? 'TEAM PRESS ACTIVE' : 'SHOT / PASS POWER');
  tx(ctx, lb, gx, y + 51, 10, 800, k || match.secondManPressActive ? G2 : '#94A3B8', 'left');
  bx(ctx, gx + 126, y + 47, gw - 126, 8, 4, W2);
  if (v > 0.01) bx(ctx, gx + 126, y + 47, (gw - 126) * v, 8, 4, { shot: '#F97316', through: '#38BDF8', cross: '#34D399' }[k] ?? '#FACC15');
  ctx.restore();
}

function renderTacticalRadar(ctx, match, vw, vh) {
  const rw = 174; const rh = 100; const rx = (vw - rw) * 0.5; const ry = vh - 110;
  const home = getClubSpec(match.homeClub); const away = getClubSpec(match.awayClub);
  ctx.save(); bx(ctx, rx, ry, rw, rh, 8, 'rgba(9,44,24,0.90)', 'rgba(255,255,255,0.30)', 1.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.36)'; ctx.lineWidth = 1;
  ctx.strokeRect(rx + 7, ry + 7, 160, 86); ctx.strokeRect(rx + 7, ry + 28, 22, 44); ctx.strokeRect(rx + 145, ry + 28, 22, 44);
  ctx.beginPath(); ctx.moveTo(rx + 87, ry + 7); ctx.lineTo(rx + 87, ry + 93); ctx.stroke();
  ctx.beginPath(); ctx.arc(rx + 87, ry + 50, 11, 0, 6.283); ctx.stroke();
  const mx = (wx) => rx + 7 + ((wx + P.halfLength) / (P.halfLength * 2)) * 160; const my = (wy) => ry + 7 + ((wy + P.halfWidth) / (P.halfWidth * 2)) * 86;
  for (const p of match.players) {
    const px = mx(p.x); const py = my(p.y); const c = p.team === 'home' ? home : away;
    ctx.fillStyle = c.primary; ctx.strokeStyle = c.secondary; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(px, py, p.id === match.controlledId ? 4.3 : 3.2, 0, 6.283); ctx.fill(); ctx.stroke();
    if (p.id === match.controlledId) { ctx.strokeStyle = '#FDE047'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(px, py, 6.8, 0, 6.283); ctx.stroke(); }
  }
  ctx.fillStyle = '#FFF'; ctx.strokeStyle = '#0F172A'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(mx(match.ball.x), my(match.ball.y), 3.1, 0, 6.283); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function renderCompactActionChips(ctx, vw, vh) {
  const chips = [['LMB', 'PASS'], ['F', 'THROUGH'], ['E', 'CROSS'], ['SPACE', 'SHOT'], ['C', 'PRESS'], ['1-3', 'TACTIC']];
  const y = vh - 46; let x = vw - 22; ctx.save();
  for (let i = chips.length - 1; i >= 0; i--) {
    const [k, act] = chips[i]; ctx.font = `800 10.5px ${F}`;
    const kw = ctx.measureText(k).width + 12; const aw = ctx.measureText(act).width + 12; const bw = kw + aw + 6; x -= bw;
    bx(ctx, x, y, bw, 32, 7, 'rgba(7,15,31,0.86)', 'rgba(255,255,255,0.16)', 1.1);
    bx(ctx, x + 4, y + 5, kw, 22, 4, 'rgba(246,183,29,0.24)', 'rgba(246,183,29,0.65)', 1);
    tx(ctx, k, x + 4 + kw * 0.5, y + 16.5, 10, 900, '#FDE047'); tx(ctx, act, x + 4 + kw + aw * 0.5, y + 16.5, 10, 700, '#E2E8F0'); x -= 6;
  }
  ctx.restore();
}

function pickManOfTheMatch(match) {
  const cnt = new Map(); for (const e of match.goalEvents) cnt.set(`${e.team}:${e.scorerName}`, (cnt.get(`${e.team}:${e.scorerName}`) ?? 0) + 1);
  let best = match.players.find((p) => p.team === 'home' && p.role === 'ST') ?? match.players[0]; let bs = -1;
  for (const p of match.players) { const sc = (cnt.get(`${p.team}:${p.name}`) ?? 0) * 3 + p.stamina / 100 + (p.role === 'ST' ? 0.5 : 0); if (sc > bs) { bs = sc; best = p; } }
  return { name: best.name, number: best.number, rating: clamp(7.4 + (cnt.get(`${best.team}:${best.name}`) ?? 0) * 0.8, 7.4, 9.8).toFixed(1) };
}

function drawClubCrest(ctx, cx, cy, r, club) {
  ctx.save(); const sh = new Path2D();
  sh.moveTo(cx, cy - r); sh.lineTo(cx + r * 0.84, cy - r * 0.5); sh.lineTo(cx + r * 0.72, cy + r * 0.42);
  sh.lineTo(cx, cy + r); sh.lineTo(cx - r * 0.72, cy + r * 0.42); sh.lineTo(cx - r * 0.84, cy - r * 0.5); sh.closePath();
  const isL = club.primary === '#F8FAFC'; ctx.fillStyle = club.secondary; ctx.fill(sh);
  ctx.save(); ctx.clip(sh); ctx.fillStyle = isL ? '#1E3A8A' : club.primary;
  ctx.beginPath(); ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r * 0.42, cy - r); ctx.lineTo(cx - r * 0.25, cy + r); ctx.lineTo(cx - r, cy + r); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.strokeStyle = '#FFF'; ctx.lineWidth = 1.8; ctx.stroke(sh); ctx.fillStyle = isL ? '#E0F2FE' : '#FFF'; ctx.beginPath();
  const sp = club.key === 'solaris' ? 8 : 4;
  for (let i = 0; i < sp * 2; i++) { const rd = i % 2 === 0 ? r * 0.44 : r * 0.18; const a = (i / (sp * 2)) * 6.283 - 1.571; const px = cx + Math.cos(a) * rd; const py = cy + Math.sin(a) * rd; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

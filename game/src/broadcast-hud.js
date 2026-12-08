// Broadcast TV HUD overlay: scorebug, tactic/rhythm ticker, stamina-contrast world pills,
// active player card, live radar, keycap chips, bold Goal-Cam banner, Kickoff Lobby, and Split Full-Time Drawer.
import { FORMATIONS, PITCH_DIMENSIONS as P, STADIUM_THEMES, TACTIC_MODES, getClubSpec, clamp } from './match-rules.js';
import { projectWorldToHud2D } from './stadium-3d.js';

export function renderBroadcastHud(c, m, s3, vw, vh) {
  c.clearRect(0, 0, vw, vh); if (m.phase === 'fulltime') { renderFullTimeReport(c, m, vw, vh); return; }
  renderScorebug(c, m); if (m.phase === 'kickoff_menu') { renderKickoffLobby(c, m, vw, vh); return; }
  if (m.phase !== 'goal_celebration' && m.phase !== 'goal_replay') { renderWorldTags(c, m, s3, vw, vh); renderTacticTicker(c, m, vw); renderActivePlayerCard(c, m, vh); renderTacticalRadar(c, m, vw, vh); renderControlChips(c, vw, vh); }
  renderGoalReplayHud(c, m, vw, vh); if (m.phase === 'paused') renderPausedOverlay(c, vw, vh);
}
export function renderGoalReplayHud(c, m, vw, vh) {
  const [bx, tx, Q] = hudTools(), rep = m.phase === 'goal_replay' && m.camera3d?.replayActive;
  if (m.phase === 'goal_celebration' || rep) { c.save(); bx(c, vw - 274, 18, 252, 40, 9, rep ? 'rgba(185,28,28,.94)' : Q.bg, Q.y, 1.8); tx(c, rep ? 'INSTANT REPLAY  ·  [SPACE] SKIP' : 'GOAL CAM  ·  LIVE STADIUM', vw - 148, 38.5, 13, 900, '#FFF'); c.restore(); }
  if ((m.phase !== 'goal_celebration' && m.phase !== 'goal_replay') || !m.goalBanner) return;
  const g = m.goalBanner, cl = getClubSpec(g.scoringTeam === 'home' ? m.homeClub : m.awayClub), bw = 780, x = (vw - bw) / 2, y = vh - 110; c.save();
  const bg = c.createLinearGradient(x, y, x + bw, y); bg.addColorStop(0, cl.secondary); bg.addColorStop(0.42, 'rgba(10,19,36,.96)'); bg.addColorStop(1, cl.primary);
  bx(c, x, y, bw, 86, 12, bg, '#FFF', 2.6); drawClubCrest(c, x + 46, y + 43, 25, cl);
  tx(c, 'GOAL!', x + 86, y + 31, 40, 900, Q.y, 'left'); tx(c, `${g.minute}' #${g.scorerNumber} ${g.scorerName.toUpperCase()}  ·  ${g.shotStyle}`, x + 86, y + 63, 18.5, 900, Q.w, 'left');
  bx(c, x + bw - 134, y + 14, 118, 58, 9, Q.bg); tx(c, `${m.score.home} - ${m.score.away}`, x + bw - 75, y + 44, 34, 900, '#FFF'); c.restore();
}
export function renderKickoffLobby(c, m, vw, vh) {
  m.uiHitboxes = []; const [bx, tx, Q] = hudTools(), h = getClubSpec(m.homeClub), a = getClubSpec(m.awayClub), th = STADIUM_THEMES[m.stadiumTheme] ?? STADIUM_THEMES.twilight;
  const cw = 720, cx = (vw - cw) / 2, cy = (vh - 432) / 2 + 18, mx = vw / 2; c.save();
  c.fillStyle = 'rgba(5,11,22,.34)'; c.fillRect(0, 0, vw, vh); bx(c, cx, cy, cw, 432, 16, Q.bg, 'rgba(246,183,29,.72)', 2.4);
  tx(c, 'SOLARIA NIGHT CUP 3D', mx, cy + 40, 32, 900, Q.w); tx(c, 'FLOODLIT 7v7 BROADCAST STADIUM SOCCER · SHAPE THE MOVE', mx, cy + 68, 13, 800, Q.y);
  drawClubCrest(c, cx + 106, cy + 128, 28, h); drawClubCrest(c, cx + cw - 106, cy + 128, 28, a);
  tx(c, h.name, cx + 150, cy + 118, 20, 900, h.accent, 'left'); tx(c, 'CLICK TO CYCLE HOME', cx + 150, cy + 140, 11, 700, Q.m, 'left');
  tx(c, a.name, cx + cw - 150, cy + 118, 20, 900, a.accent, 'right'); tx(c, 'CLICK TO CYCLE AWAY', cx + cw - 150, cy + 140, 11, 700, Q.m, 'right');
  tx(c, 'VS', mx, cy + 128, 22, 900, Q.m);
  m.uiHitboxes.push({ id: 'cycle-home-club', x: cx + 72, y: cy + 94, w: 248, h: 66 }, { id: 'cycle-away-club', x: cx + cw - 320, y: cy + 94, w: 248, h: 66 });
  tx(c, 'FORMATION', cx + 190, cy + 188, 11.5, 800, Q.s);
  Object.keys(FORMATIONS).forEach((f, i) => { const x = cx + 68 + i * 86, y = cy + 202, s = m.homeFormation === f; bx(c, x, y, 76, 36, 8, s ? Q.g : 'rgba(255,255,255,.09)', s ? '#FFF' : Q.b, 1.5); tx(c, f, x + 38, y + 19, 14, 900, s ? Q.k : Q.l); m.uiHitboxes.push({ id: `formation:${f}`, x, y, w: 76, h: 36 }); });
  tx(c, 'STADIUM LIGHTING', cx + cw - 190, cy + 188, 11.5, 800, Q.s); bx(c, cx + cw - 318, cy + 202, 250, 36, 8, 'rgba(30,58,138,.55)', 'rgba(147,197,253,.65)', 1.5);
  tx(c, `${th.label}  ↻`, cx + cw - 193, cy + 221, 12.5, 800, Q.w); m.uiHitboxes.push({ id: 'toggle-theme', x: cx + cw - 318, y: cy + 202, w: 250, h: 36 });
  bx(c, cx + 48, cy + 258, cw - 96, 68, 10, 'rgba(15,23,42,.8)', Q.b, 1.2);
  tx(c, 'WASD Move · SHIFT Sprint · LMB Pass / Tackle · F Through-Ball / Slide · E Lofted Cross', mx, cy + 281, 13, 700, Q.l);
  tx(c, 'SPACE / RMB Rising Shot & Volley · Q 1-2 Run / Switch · C Team Press · 1-3 Tactics · V Camera', mx, cy + 306, 12.5, 700, Q.m);
  const kX = (vw - 290) / 2, kY = cy + 346; bx(c, kX, kY, 290, 54, 10, Q.g, '#FFF', 2.2); tx(c, 'KICK OFF MATCH', kX + 145, kY + 28, 19, 900, Q.k);
  m.uiHitboxes.push({ id: 'kickoff', x: kX, y: kY, w: 290, h: 54 }); c.restore();
}
export function renderFullTimeReport(c, m, vw, vh) {
  m.uiHitboxes = []; const [bx, tx, Q] = hudTools(), h = getClubSpec(m.homeClub), a = getClubSpec(m.awayClub), hw = m.score.home > m.score.away, dr = m.score.home === m.score.away;
  const cw = 468, cx = vw - cw - 22, cy = Math.round((vh - 596) / 2) + 6, mx = cx + cw / 2; c.save();
  bx(c, 22, vh - 96, 590, 72, 12, Q.d, dr ? 'rgba(52,211,153,.88)' : 'rgba(246,183,29,.88)', 2.2); drawClubCrest(c, 60, vh - 60, 23, hw || dr ? h : a);
  tx(c, hw ? `CHAMPIONS · ${h.name}` : dr ? 'HONORS EVEN · ESTADIO SOLARIA' : `WINNERS · ${a.name}`, 96, vh - 71, 22, 900, Q.y, 'left');
  tx(c, dr ? 'SOLARIA NIGHT CUP · FINAL WHISTLE' : 'SOLARIA NIGHT CUP · TROPHY CEREMONY', 96, vh - 43, 13.5, 800, Q.l, 'left');
  bx(c, cx, cy, cw, 596, 16, Q.d, hw ? 'rgba(246,183,29,.88)' : 'rgba(96,165,250,.88)', 2.5);
  bx(c, cx + 2, cy + 2, cw - 4, 56, [14, 14, 0, 0], hw ? Q.g : dr ? '#34D399' : '#2563EB');
  tx(c, 'FULL TIME  ·  90:00', mx, cy + 31, 26, 900, hw || dr ? Q.k : '#FFF');
  drawClubCrest(c, cx + 52, cy + 108, 25, h); drawClubCrest(c, cx + cw - 52, cy + 108, 25, a);
  tx(c, h.short, cx + 88, cy + 108, 22, 900, '#FEF3C7', 'left'); tx(c, a.short, cx + cw - 88, cy + 108, 22, 900, '#DBEAFE', 'right'); tx(c, `${m.score.home} - ${m.score.away}`, mx, cy + 109, 44, 900, '#FFF');
  const gl = (t) => m.goalEvents.filter((e) => e.team === t).map((e) => `${e.minute}' ${e.scorerName}`).join(' · ') || '—';
  tx(c, gl('home'), cx + 24, cy + 154, 13.5, 800, Q.y, 'left'); tx(c, gl('away'), cx + cw - 24, cy + 154, 13.5, 800, '#93C5FD', 'right');
  const mt = computeManOfTheMatch(m); bx(c, cx + 24, cy + 178, cw - 48, 36, 9, 'rgba(246,183,29,.2)', 'rgba(246,183,29,.75)', 1.5);
  tx(c, `MAN OF THE MATCH · #${mt.number} ${mt.name.toUpperCase()} (${mt.rating})`, mx, cy + 196.5, 14, 900, Q.y);
  const sh = m.stats.home, sa = m.stats.away, pH = Math.round((sh.possessionTicks / Math.max(1, sh.possessionTicks + sa.possessionTicks)) * 100);
  const pA = (s) => (s.passesAttempted ? Math.round((s.passesCompleted / s.passesAttempted) * 100) : 100), fr = (a0, b0) => a0 / Math.max(1, a0 + b0);
  [['POSSESSION', `${pH}%`, `${100 - pH}%`, pH / 100], ['SHOTS (ON TARGET)', `${sh.shots} (${sh.shotsOnTarget})`, `${sa.shots} (${sa.shotsOnTarget})`, fr(sh.shots, sa.shots)],
    ['PASS ACCURACY', `${pA(sh)}%`, `${pA(sa)}%`, fr(pA(sh), pA(sa))], ['PRESS RECOVERIES', `${sh.pressRecoveries}`, `${sa.pressRecoveries}`, fr(sh.pressRecoveries, sa.pressRecoveries)],
  ].forEach(([l, lv, rv, r], i) => { const ry = cy + 244 + i * 58; tx(c, l, mx, ry, 13.5, 900, Q.s); tx(c, lv, cx + 26, ry + 24, 18.5, 900, '#FEF08A', 'left'); tx(c, rv, cx + cw - 26, ry + 24, 18.5, 900, '#BFDBFE', 'right'); bx(c, cx + 112, ry + 18, cw - 224, 12, 6, 'rgba(37,99,235,.85)'); bx(c, cx + 112, ry + 18, Math.max(10, (cw - 224) * clamp(r, 0.08, 0.92)), 12, 6, h.primary); });
  const by = cy + 478; bx(c, cx + 24, by, cw - 48, 52, 10, Q.g, '#FFF', 2.2); tx(c, 'PLAY REMATCH  [R]', mx, by + 27, 19, 900, Q.k);
  bx(c, cx + 24, by + 62, cw - 48, 38, 9, 'rgba(30,41,59,.92)', 'rgba(148,163,184,.65)', 1.4); tx(c, `FORMATION: ${m.homeFormation}  ·  CLICK TO CYCLE`, mx, by + 81.5, 13.5, 800, Q.l);
  m.uiHitboxes.push({ id: 'rematch', x: cx + 24, y: by, w: cw - 48, h: 52 }, { id: 'cycle-formation', x: cx + 24, y: by + 62, w: cw - 48, h: 38 }); c.restore();
}
export function renderPausedOverlay(c, vw, vh) {
  const [bx, tx, Q] = hudTools(), mx = vw / 2, my = vh / 2; c.save(); c.fillStyle = 'rgba(5,11,22,.56)'; c.fillRect(0, 0, vw, vh); bx(c, mx - 220, my - 86, 440, 172, 14, Q.bg, Q.g, 2.2);
  tx(c, 'MATCH PAUSED', mx, my - 36, 28, 900, '#FFF'); tx(c, 'Press P or ESC to Resume  ·  Press R for Rematch', mx, my + 12, 15, 700, Q.s);
  tx(c, 'V Camera · T Tactical Overlay · M Audio · 1-3 Tactics', mx, my + 48, 13, 700, Q.m); c.restore();
}
function drawHudBox(c, x, y, w, h, r, fl, st = null, lw = 1) { c.beginPath(); c.roundRect(x, y, w, h, r); if (fl) { c.fillStyle = fl; c.fill(); } if (st) { c.strokeStyle = st; c.lineWidth = lw; c.stroke(); } }
function drawHudText(c, s, x, y, sz, wt, fl, al = 'center') { c.font = `${wt} ${sz}px "Trebuchet MS",system-ui,sans-serif`; c.fillStyle = fl; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(s, x, y); }
function staminaHex(sp) { return sp > 45 ? '#34D399' : sp > 24 ? '#F59E0B' : '#EF4444'; }
function hudTools() { return [drawHudBox, drawHudText, HUD_PALETTE]; }
const HUD_PALETTE = { bg: 'rgba(7,15,31,.92)', d: 'rgba(7,15,31,.9)', b: 'rgba(255,255,255,.2)', g: '#F6B71D', y: '#FDE047', w: '#F8FAFC', l: '#E2E8F0', s: '#CBD5E1', m: '#94A3B8', k: '#0B1320' };
function renderScorebug(c, m) {
  const [bx, tx, Q] = hudTools(), h = getClubSpec(m.homeClub), a = getClubSpec(m.awayClub); c.save(); bx(c, 22, 16, 368, 54, 10, Q.bg, Q.b, 1.5);
  c.fillStyle = h.primary; c.fillRect(24, 20, 4, 46); c.fillStyle = a.secondary; c.fillRect(298, 20, 4, 46);
  drawClubCrest(c, 48, 43, 14, h); tx(c, h.short, 70, 44, 16, 900, Q.w, 'left'); bx(c, 114, 25, 92, 36, 7, 'rgba(15,23,42,.98)', Q.b, 1.2); tx(c, `${m.score.home}  -  ${m.score.away}`, 160, 44, 24, 900, '#FFF');
  tx(c, a.short, 250, 44, 16, 900, Q.l, 'right'); drawClubCrest(c, 274, 43, 14, a);
  const mn = Math.floor(m.clockMinutes), s = Math.floor((m.clockMinutes - mn) * 60);
  tx(c, `${String(mn).padStart(2, '0')}:${String(s).padStart(2, '0')}`, 346, 38, 18, 900, '#34D399'); tx(c, m.phase === 'halftime' ? 'HT' : m.half === 1 ? '1ST' : '2ND', 346, 57, 10.5, 800, Q.m); c.restore();
}
function renderTacticTicker(c, m, vw) {
  const [bx, tx, Q] = hudTools(), tac = TACTIC_MODES[m.homeTactic] ?? TACTIC_MODES.balanced, rx = vw - 392; c.save(); bx(c, rx, 16, 370, 44, 10, Q.bg, Q.b, 1.4);
  c.fillStyle = tac.color; c.beginPath(); c.arc(rx + 20, 38, 6, 0, 6.283); c.fill();
  tx(c, `${m.homeFormation}  ·  ${tac.label}`, rx + 35, 39, 15, 900, Q.w, 'left'); tx(c, `${m.camera3d?.mode?.toUpperCase() ?? 'BROADCAST'} [V]`, rx + 356, 39, 11.5, 700, Q.m, 'right');
  if (m.eventToast) { const iH = m.eventToast.team === 'home'; bx(c, rx, 68, 370, 36, 9, iH ? 'rgba(246,183,29,.96)' : 'rgba(37,99,235,.96)', '#FFF', 1.5); tx(c, m.eventToast.text, rx + 185, 87, 14.5, 900, iH ? Q.k : '#FFF'); }
  c.restore();
}
function renderWorldTags(c, m, s3, vw, vh) {
  if (!s3 || m.camera3d?.replayActive) return;
  const [bx, tx, Q] = hudTools();
  const pill = (pl, bd, lb, yo) => {
    const p = projectWorldToHud2D(s3, pl.x, pl.y, 0, vw, vh); if (!p.visible || p.y < 88 || p.y > vh - 125) return;
    c.save(); c.font = '900 12px "Trebuchet MS",system-ui,sans-serif'; const tw = c.measureText(lb).width + 18, x0 = p.x - tw / 2, y0 = p.y + yo;
    bx(c, x0, y0, tw, 26, 5, Q.d, bd, 1.4); tx(c, lb, p.x, y0 + 10, 11.5, 900, bd === '#EF4444' ? '#FCA5A5' : '#FEF08A');
    bx(c, x0 + 6, y0 + 19, tw - 12, 4, 2, Q.b); bx(c, x0 + 6, y0 + 19, Math.max(4, (tw - 12) * clamp(pl.stamina / 100, 0, 1)), 4, 2, staminaHex(pl.stamina)); c.restore();
  };
  const a = m.players.find((p) => p.id === m.controlledId); if (a) pill(a, 'rgba(253,224,71,.85)', `#${a.number} ${a.name.toUpperCase()}`, 14);
  const f = m.players.filter((p) => p.team === 'away' && p.role !== 'GK' && p.stamina < 28).sort((x, y) => x.stamina - y.stamina)[0];
  if (f) pill(f, '#EF4444', `#${f.number} ${f.name.toUpperCase()} ${Math.round(f.stamina)}%`, 16);
}
function renderActivePlayerCard(c, m, vh) {
  const a = m.players.find((p) => p.id === m.controlledId); if (!a) return;
  const [bx, tx, Q] = hudTools(), cl = getClubSpec(m.homeClub), x = 22, y = vh - 80, w = 318; c.save();
  bx(c, x, y, w, 64, 10, Q.bg, Q.b, 1.3); bx(c, x + 10, y + 10, 42, 44, 7, cl.primary); tx(c, String(a.number), x + 31, y + 33, 22, 900, cl.primary === '#1E293B' ? Q.y : Q.k);
  tx(c, `${a.name.toUpperCase()} · ${a.role}`, x + 62, y + 20, 14, 800, Q.w, 'left'); const sp = Math.round(a.stamina); tx(c, `STAMINA ${sp}%`, x + w - 12, y + 20, 12.5, 800, staminaHex(sp), 'right');
  const gx = x + 62, gw = w - 74; bx(c, gx, y + 30, gw, 9, 4.5, Q.b); bx(c, gx, y + 30, Math.max(4, gw * (sp / 100)), 9, 4.5, staminaHex(sp));
  const k = m.chargeKind ?? m.lastPowerDisplay?.kind ?? null, v = m.chargeKind ? m.chargeRatio : (m.lastPowerDisplay?.ratio ?? 0);
  tx(c, k ? `${{ shot: 'RISING SHOT', through: 'THROUGH-BALL', cross: 'LOFTED CROSS' }[k] ?? 'PASS POWER'} ${Math.round(v * 100)}%` : (m.secondManPressActive ? 'TEAM PRESS ACTIVE' : 'SHOT / PASS POWER'), gx, y + 51, 10, 800, k || m.secondManPressActive ? Q.y : Q.m, 'left');
  bx(c, gx + 126, y + 47, gw - 126, 8, 4, Q.b); if (v > 0.01) bx(c, gx + 126, y + 47, (gw - 126) * v, 8, 4, { shot: '#F97316', through: '#38BDF8', cross: '#7DD3FC' }[k] ?? '#FACC15'); c.restore();
}
function renderTacticalRadar(c, m, vw, vh) {
  const rx = (vw - 174) / 2, ry = vh - 110, hm = getClubSpec(m.homeClub), aw = getClubSpec(m.awayClub); c.save();
  drawHudBox(c, rx, ry, 174, 100, 8, 'rgba(9,44,24,.9)', 'rgba(255,255,255,.3)', 1.5); c.strokeStyle = 'rgba(255,255,255,.36)'; c.lineWidth = 1;
  c.strokeRect(rx + 7, ry + 7, 160, 86); c.strokeRect(rx + 7, ry + 28, 22, 44); c.strokeRect(rx + 145, ry + 28, 22, 44);
  c.beginPath(); c.moveTo(rx + 87, ry + 7); c.lineTo(rx + 87, ry + 93); c.stroke(); c.beginPath(); c.arc(rx + 87, ry + 50, 11, 0, 6.283); c.stroke();
  const mx = (w) => rx + 7 + ((w + P.halfLength) / (P.halfLength * 2)) * 160, my = (w) => ry + 7 + ((w + P.halfWidth) / (P.halfWidth * 2)) * 86;
  for (const p of m.players) { const cl = p.team === 'home' ? hm : aw; c.fillStyle = cl.primary; c.strokeStyle = cl.secondary; c.lineWidth = 1.4; c.beginPath(); c.arc(mx(p.x), my(p.y), p.id === m.controlledId ? 4.3 : 3.2, 0, 6.283); c.fill(); c.stroke(); if (p.id === m.controlledId) { c.strokeStyle = '#FDE047'; c.lineWidth = 1.6; c.beginPath(); c.arc(mx(p.x), my(p.y), 6.8, 0, 6.283); c.stroke(); } }
  c.fillStyle = '#FFF'; c.strokeStyle = '#0F172A'; c.lineWidth = 1.2; c.beginPath(); c.arc(mx(m.ball.x), my(m.ball.y), 3.1, 0, 6.283); c.fill(); c.stroke(); c.restore();
}
function renderControlChips(c, vw, vh) {
  const bx = drawHudBox, tx = drawHudText, Q = HUD_PALETTE, ch = [['LMB', 'PASS'], ['F', 'THROUGH'], ['E', 'CROSS'], ['SPACE', 'SHOT'], ['C', 'PRESS'], ['1-3', 'TACTIC']], y = vh - 46; let x = vw - 22; c.save();
  for (let i = ch.length - 1; i >= 0; i--) { const [k, a] = ch[i]; c.font = '800 10.5px "Trebuchet MS",system-ui,sans-serif'; const kw = c.measureText(k).width + 12, aw = c.measureText(a).width + 12, bw = kw + aw + 6; x -= bw; bx(c, x, y, bw, 32, 7, Q.d, 'rgba(255,255,255,.16)', 1.1); bx(c, x + 4, y + 5, kw, 22, 4, 'rgba(246,183,29,.24)', 'rgba(246,183,29,.65)', 1); tx(c, k, x + 4 + kw / 2, y + 16.5, 10, 900, Q.y); tx(c, a, x + 4 + kw + aw / 2, y + 16.5, 10, 700, Q.l); x -= 6; }
  c.restore();
}
function computeManOfTheMatch(m) {
  const ct = new Map(); for (const e of m.goalEvents) ct.set(`${e.team}:${e.scorerName}`, (ct.get(`${e.team}:${e.scorerName}`) ?? 0) + 1);
  let b = m.players.find((p) => p.team === 'home' && p.role === 'ST') ?? m.players[0], bs = -1;
  for (const p of m.players) { const s = (ct.get(`${p.team}:${p.name}`) ?? 0) * 3 + p.stamina / 100 + (p.role === 'ST' ? 0.5 : 0); if (s > bs) { bs = s; b = p; } }
  return { name: b.name, number: b.number, rating: clamp(7.4 + (ct.get(`${b.team}:${b.name}`) ?? 0) * 0.8, 7.4, 9.8).toFixed(1) };
}
function drawClubCrest(c, cx, cy, r, cl) {
  c.save(); const sh = new Path2D(); sh.moveTo(cx, cy - r); sh.lineTo(cx + r * 0.84, cy - r * 0.5); sh.lineTo(cx + r * 0.72, cy + r * 0.42); sh.lineTo(cx, cy + r); sh.lineTo(cx - r * 0.72, cy + r * 0.42); sh.lineTo(cx - r * 0.84, cy - r * 0.5); sh.closePath();
  const l = cl.primary === '#F8FAFC'; c.fillStyle = cl.secondary; c.fill(sh); c.save(); c.clip(sh); c.fillStyle = l ? '#1E3A8A' : cl.primary; c.beginPath(); c.moveTo(cx - r, cy - r); c.lineTo(cx + r * 0.42, cy - r); c.lineTo(cx - r * 0.25, cy + r); c.lineTo(cx - r, cy + r); c.closePath(); c.fill(); c.restore();
  c.strokeStyle = '#FFF'; c.lineWidth = 1.8; c.stroke(sh); c.fillStyle = l ? '#E0F2FE' : '#FFF'; c.beginPath();
  const sp = cl.key === 'solaris' ? 8 : 4; for (let i = 0; i < sp * 2; i++) { const rd = i & 1 ? r * 0.18 : r * 0.44, a = (i / (sp * 2)) * 6.283 - 1.571, px = cx + Math.cos(a) * rd, py = cy + Math.sin(a) * rd; i ? c.lineTo(px, py) : c.moveTo(px, py); }
  c.closePath(); c.fill(); c.restore();
}

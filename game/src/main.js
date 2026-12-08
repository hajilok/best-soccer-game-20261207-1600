// Entry point: WebGL2 stadium + athletes + tactical overlays + HUD lifecycle, match loop, and UI dispatch.
import { CLUB_ORDER, FORMATIONS, MATCH_CLOCK, VIEWPORT, createSeededRng, getClubSpec } from './match-rules.js';
import { createMatchState, placeKickoffPositions, recordMatchEvent, stepMatchSimulation } from './match-engine.js';
import { applyStadiumTheme3D, createStadiumScene3D, updateStadiumScene3D } from './stadium-3d.js';
import { createPlayersAndBall3D, syncPlayersAndBall3D } from './athletes-3d.js';
import { createTacticalOverlays3D, syncTacticalOverlays3D } from './tactical-overlays-3d.js';
import { createCrowdAndVfx3D, recolorCrowdStands, syncCrowdAndVfx3D } from './crowd-vfx-3d.js';
import { renderBroadcastHud } from './broadcast-hud.js';
import { createMatchAudio } from './stadium-audio.js';
import { clearHeldActions, createMatchInput, readControlsSnapshot } from './player-controls.js';

export function bootstrapSoccerGame() {
  const gl = document.getElementById('pitch-3d'), hud = document.getElementById('hud'), st = document.getElementById('match-status');
  if (!gl || !hud) return;
  const raw = Number.parseInt(new URLSearchParams(window.location.search).get('seed') ?? '', 10);
  startMatchLoop(gl, hud, st, Number.isInteger(raw) ? raw : Math.floor(Math.random() * 4294967296));
}

export function startMatchLoop(glCanvas, hudCanvas, statusEl, seed) {
  const hudCtx = hudCanvas.getContext('2d'), rng = createSeededRng(seed), audio = createMatchAudio(), input = createMatchInput(hudCanvas);
  const match = createMatchState(rng, { startInMenu: true }), scene3d = createStadiumScene3D(glCanvas, match.stadiumTheme);
  const e3 = createPlayersAndBall3D(scene3d.scene, match), o3 = createTacticalOverlays3D(scene3d.scene), v3 = createCrowdAndVfx3D(scene3d.scene, match);
  const ann = (m) => { if (statusEl) statusEl.textContent = m; };
  let acc = 0, lastNow = performance.now(), lastScore = '0-0';
  document.addEventListener('visibilitychange', () => { if (document.hidden && match.phase === 'playing') { match.phase = 'paused'; ann('Match paused.'); } });
  function tick(now) {
    requestAnimationFrame(tick);
    const { viewW, viewH } = configureCanvases(hudCanvas, hudCtx, scene3d), c = readControlsSnapshot(input, scene3d);
    if (c.muteTap) { audio.setMuted(!audio.isMuted()); recordMatchEvent(match, 'audio', audio.isMuted() ? 'AUDIO MUTED' : 'STADIUM AUDIO ON', 'home'); }
    if (c.pauseTap && (match.phase === 'playing' || match.phase === 'paused')) { match.phase = match.phase === 'playing' ? 'paused' : 'playing'; ann(match.phase === 'paused' ? 'Match paused.' : 'Match resumed.'); }
    let tr = false;
    if (match.phase === 'kickoff_menu') { tr = dispatchUiClick(match, c, rng, audio, scene3d, v3, viewW, viewH, ann, input); if (!tr && c.confirmTap) { handleKickoff(match, audio, ann, input); tr = true; } }
    else if (match.phase === 'fulltime') { tr = dispatchUiClick(match, c, rng, audio, scene3d, v3, viewW, viewH, ann, input); if (!tr && (c.rematchTap || c.confirmTap)) { handleRematch(match, rng, audio, ann, input); tr = true; } }
    else if (match.phase === 'paused' && c.rematchTap) { handleRematch(match, rng, audio, ann, input); tr = true; }
    if (c.passHeld || c.shootHeld || c.throughHeld || c.crossHeld) audio.unlock();
    if (tr) { acc = 0; lastNow = now; }
    else { acc += Math.min((now - lastNow) / 1000, 0.2); lastNow = now; while (acc >= MATCH_CLOCK.fixedStep) { stepMatchSimulation(match, c, MATCH_CLOCK.fixedStep, rng, audio); acc -= MATCH_CLOCK.fixedStep; } }
    const sk = `${match.score.home}-${match.score.away}`;
    if (sk !== lastScore) { lastScore = sk; ann(`Goal! ${getClubSpec(match.homeClub).name} ${match.score.home}, ${getClubSpec(match.awayClub).name} ${match.score.away}.`); }
    updateStadiumScene3D(scene3d, match, MATCH_CLOCK.fixedStep); syncPlayersAndBall3D(e3, match, match.elapsedRealSeconds);
    syncTacticalOverlays3D(o3, match, match.elapsedRealSeconds, Boolean(match.camera3d?.replayActive)); syncCrowdAndVfx3D(v3, match, match.elapsedRealSeconds);
    scene3d.renderer.render(scene3d.scene, scene3d.camera); renderBroadcastHud(hudCtx, match, scene3d, viewW, viewH);
  }
  ann('Solaria Night Cup 3D ready. Click Kick Off Match or press Space to start.'); requestAnimationFrame(tick);
}

export function handleKickoff(m, audio, ann, input = null) {
  audio.unlock(); clearHeldActions(input);
  const s0 = () => ({ possessionTicks: 1, shots: 0, shotsOnTarget: 0, passesAttempted: 0, passesCompleted: 0, pressRecoveries: 0, tacklesWon: 0 });
  m.phase = 'playing'; m.clockMinutes = 0; m.half = 1; m.score = { home: 0, away: 0 }; m.goalEvents = []; m.stats = { home: s0(), away: s0() };
  placeKickoffPositions(m, 'home'); audio.playRefereeWhistle('kickoff');
  const h = getClubSpec(m.homeClub).name, a = getClubSpec(m.awayClub).name;
  recordMatchEvent(m, 'kickoff', `KICKOFF · ${h} vs ${a}`, 'home'); ann(`Kickoff! ${h} versus ${a}.`);
}

export function handleRematch(m, rng, audio, ann, input = null) {
  clearHeldActions(input);
  Object.assign(m, createMatchState(rng, { startInMenu: false, homeClub: m.homeClub, awayClub: m.awayClub, stadiumTheme: m.stadiumTheme, homeFormation: m.homeFormation, awayFormation: m.awayFormation, homeTactic: m.homeTactic, awayTactic: m.awayTactic }));
  audio.unlock(); audio.playRefereeWhistle('kickoff'); recordMatchEvent(m, 'kickoff', 'REMATCH KICKOFF · ESTADIO SOLARIA', 'home'); ann('Rematch started. Score 0 to 0.');
}

function configureCanvases(hc, hctx, s3) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), pw = Math.round(VIEWPORT.width * dpr), ph = Math.round(VIEWPORT.height * dpr);
  if (hc.width !== pw || hc.height !== ph) { hc.width = pw; hc.height = ph; s3.renderer.setPixelRatio(dpr); s3.renderer.setSize(VIEWPORT.width, VIEWPORT.height, false); }
  hctx.setTransform(dpr, 0, 0, dpr, 0, 0); return { viewW: VIEWPORT.width, viewH: VIEWPORT.height };
}

function dispatchUiClick(m, c, rng, audio, s3, v3, vw, vh, ann, input) {
  if (!c.uiClick || !m.uiHitboxes?.length) return false;
  const cx = c.uiClick.normX * vw, cy = c.uiClick.normY * vh;
  for (const b of m.uiHitboxes) {
    if (cx < b.x || cx > b.x + b.w || cy < b.y || cy > b.y + b.h) continue;
    audio.unlock();
    if (b.id === 'kickoff') { handleKickoff(m, audio, ann, input); return true; }
    if (b.id === 'rematch') { handleRematch(m, rng, audio, ann, input); return true; }
    if (b.id === 'cycle-home-club' || b.id === 'cycle-away-club') {
      const sd = b.id === 'cycle-home-club' ? 'homeClub' : 'awayClub', ot = sd === 'homeClub' ? 'awayClub' : 'homeClub';
      let n = (CLUB_ORDER.indexOf(m[sd]) + 1) % CLUB_ORDER.length; if (CLUB_ORDER[n] === m[ot]) n = (n + 1) % CLUB_ORDER.length;
      m[sd] = CLUB_ORDER[n]; Object.assign(m, createMatchState(rng, { startInMenu: true, homeClub: m.homeClub, awayClub: m.awayClub, stadiumTheme: m.stadiumTheme, homeFormation: m.homeFormation, awayFormation: m.awayFormation }));
      recolorCrowdStands(v3, m); ann(`${sd === 'homeClub' ? 'Home' : 'Away'} club set to ${getClubSpec(m[sd]).name}.`); return false;
    }
    if (b.id === 'toggle-theme') { m.stadiumTheme = m.stadiumTheme === 'twilight' ? 'dusk' : 'twilight'; applyStadiumTheme3D(s3, m.stadiumTheme); ann(`Stadium lighting switched to ${m.stadiumTheme}.`); return false; }
    if (b.id === 'cycle-formation') { const k = Object.keys(FORMATIONS); m.homeFormation = k[(k.indexOf(m.homeFormation) + 1) % k.length]; ann(`Formation switched to ${m.homeFormation}.`); return false; }
    if (b.id.startsWith('formation:')) { m.homeFormation = b.id.slice(10); placeKickoffPositions(m, 'home'); ann(`Formation set to ${m.homeFormation}.`); return false; }
  }
  return false;
}

bootstrapSoccerGame();

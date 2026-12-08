// Entry point for Solaria Night Cup 3D: WebGL2 stadium + 2D Broadcast HUD lifecycle,
// fixed-step match loop, keyboard/mouse UI dispatch, audio, and accessibility announcements.
import { CLUB_ORDER, FORMATIONS, MATCH_CLOCK, VIEWPORT, getClubSpec } from './config.js';
import { createMatchState, placeKickoffPositions, recordMatchEvent, stepMatchSimulation } from './match-engine.js';
import { applyStadiumTheme3D, createStadiumScene3D, updateStadiumScene3D } from './scene-3d.js';
import { createPlayersAndBall3D, syncPlayersAndBall3D } from './players-3d.js';
import { createCrowdAndVfx3D, recolorCrowdStands, syncCrowdAndVfx3D } from './crowd-vfx-3d.js';
import { renderBroadcastHud } from './broadcast-hud.js';
import { createMatchAudio } from './audio-synth.js';
import { clearHeldActions, createMatchInput, readControlsSnapshot } from './input.js';
import { createSeededRng } from './random.js';

export function bootstrapSoccerGame() {
  const gl = document.getElementById('pitch-3d'); const hud = document.getElementById('hud'); const st = document.getElementById('match-status');
  if (!gl || !hud) return;
  const raw = Number.parseInt(new URLSearchParams(window.location.search).get('seed') ?? '', 10);
  startMatchLoop(gl, hud, st, Number.isInteger(raw) ? raw : Math.floor(Math.random() * 4294967296));
}

export function startMatchLoop(glCanvas, hudCanvas, statusEl, seed) {
  const hudCtx = hudCanvas.getContext('2d'); const rng = createSeededRng(seed); const audio = createMatchAudio();
  const input = createMatchInput(hudCanvas); const match = createMatchState(rng, { startInMenu: true });
  const scene3d = createStadiumScene3D(glCanvas, match.stadiumTheme);
  const entities3d = createPlayersAndBall3D(scene3d.scene, match);
  const vfx3d = createCrowdAndVfx3D(scene3d.scene, match);
  const announce = (m) => { if (statusEl) statusEl.textContent = m; };
  let acc = 0; let lastNow = performance.now(); let lastScore = '0-0';

  document.addEventListener('visibilitychange', () => { if (document.hidden && match.phase === 'playing') { match.phase = 'paused'; announce('Match paused.'); } });

  function tick(now) {
    requestAnimationFrame(tick);
    const { viewW, viewH } = configureCanvases(hudCanvas, hudCtx, scene3d);
    const controls = readControlsSnapshot(input, scene3d);
    if (controls.muteTap) { audio.setMuted(!audio.isMuted()); recordMatchEvent(match, 'audio', audio.isMuted() ? 'AUDIO MUTED' : 'STADIUM AUDIO ON', 'home'); }
    if (controls.pauseTap && (match.phase === 'playing' || match.phase === 'paused')) { match.phase = match.phase === 'playing' ? 'paused' : 'playing'; announce(match.phase === 'paused' ? 'Match paused.' : 'Match resumed.'); }

    let trans = false;
    if (match.phase === 'kickoff_menu') {
      trans = handleOverlayClicks(match, controls, rng, audio, scene3d, vfx3d, viewW, viewH, announce, input);
      if (!trans && controls.confirmTap) { handleKickoff(match, audio, announce, input); trans = true; }
    } else if (match.phase === 'fulltime') {
      trans = handleOverlayClicks(match, controls, rng, audio, scene3d, vfx3d, viewW, viewH, announce, input);
      if (!trans && (controls.rematchTap || controls.confirmTap)) { handleRematch(match, rng, audio, announce, input); trans = true; }
    } else if (match.phase === 'paused' && controls.rematchTap) { handleRematch(match, rng, audio, announce, input); trans = true; }

    if (controls.passHeld || controls.shootHeld || controls.throughHeld || controls.crossHeld) audio.unlock();
    if (trans) { acc = 0; lastNow = now; }
    else {
      acc += Math.min((now - lastNow) / 1000, 0.2); lastNow = now;
      while (acc >= MATCH_CLOCK.fixedStep) { stepMatchSimulation(match, controls, MATCH_CLOCK.fixedStep, rng, audio); acc -= MATCH_CLOCK.fixedStep; }
    }
    const sk = `${match.score.home}-${match.score.away}`;
    if (sk !== lastScore) { lastScore = sk; announce(`Goal! ${getClubSpec(match.homeClub).name} ${match.score.home}, ${getClubSpec(match.awayClub).name} ${match.score.away}.`); }

    updateStadiumScene3D(scene3d, match, MATCH_CLOCK.fixedStep);
    syncPlayersAndBall3D(entities3d, match, match.elapsedRealSeconds);
    syncCrowdAndVfx3D(vfx3d, match, match.elapsedRealSeconds);
    scene3d.renderer.render(scene3d.scene, scene3d.camera);
    renderBroadcastHud(hudCtx, match, scene3d, viewW, viewH);
  }
  announce('Solaria Night Cup 3D ready. Click Kick Off Match or press Space to start.');
  requestAnimationFrame(tick);
}

export function handleKickoff(match, audio, announce, input = null) {
  audio.unlock(); clearHeldActions(input);
  const empty = () => ({ possessionTicks: 1, shots: 0, shotsOnTarget: 0, passesAttempted: 0, passesCompleted: 0, pressRecoveries: 0, tacklesWon: 0 });
  match.phase = 'playing'; match.clockMinutes = 0; match.half = 1; match.score = { home: 0, away: 0 }; match.goalEvents = [];
  match.stats = { home: empty(), away: empty() }; placeKickoffPositions(match, 'home'); audio.playRefereeWhistle('kickoff');
  const h = getClubSpec(match.homeClub).name; const a = getClubSpec(match.awayClub).name;
  recordMatchEvent(match, 'kickoff', `KICKOFF · ${h} vs ${a}`, 'home'); announce(`Kickoff! ${h} versus ${a}.`);
}

export function handleRematch(match, rng, audio, announce, input = null) {
  clearHeldActions(input);
  Object.assign(match, createMatchState(rng, { startInMenu: false, homeClub: match.homeClub, awayClub: match.awayClub, stadiumTheme: match.stadiumTheme, homeFormation: match.homeFormation, awayFormation: match.awayFormation, homeTactic: match.homeTactic, awayTactic: match.awayTactic }));
  audio.unlock(); audio.playRefereeWhistle('kickoff');
  recordMatchEvent(match, 'kickoff', 'REMATCH KICKOFF · ESTADIO SOLARIA', 'home'); announce('Rematch started. Score 0 to 0.');
}

function configureCanvases(hudCanvas, hudCtx, scene3d) {
  const dpr = Math.min(2, window.devicePixelRatio || 1); const pw = Math.round(VIEWPORT.width * dpr); const ph = Math.round(VIEWPORT.height * dpr);
  if (hudCanvas.width !== pw || hudCanvas.height !== ph) { hudCanvas.width = pw; hudCanvas.height = ph; scene3d.renderer.setPixelRatio(dpr); scene3d.renderer.setSize(VIEWPORT.width, VIEWPORT.height, false); }
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { viewW: VIEWPORT.width, viewH: VIEWPORT.height };
}

function handleOverlayClicks(match, controls, rng, audio, scene3d, vfx3d, viewW, viewH, announce, input) {
  if (!controls.uiClick || !match.uiHitboxes?.length) return false;
  const cx = controls.uiClick.normX * viewW; const cy = controls.uiClick.normY * viewH;
  for (const b of match.uiHitboxes) {
    if (cx < b.x || cx > b.x + b.w || cy < b.y || cy > b.y + b.h) continue;
    audio.unlock();
    if (b.id === 'kickoff') { handleKickoff(match, audio, announce, input); return true; }
    if (b.id === 'rematch') { handleRematch(match, rng, audio, announce, input); return true; }
    if (b.id === 'cycle-home-club' || b.id === 'cycle-away-club') {
      const side = b.id === 'cycle-home-club' ? 'homeClub' : 'awayClub'; const other = side === 'homeClub' ? 'awayClub' : 'homeClub';
      let n = (CLUB_ORDER.indexOf(match[side]) + 1) % CLUB_ORDER.length; if (CLUB_ORDER[n] === match[other]) n = (n + 1) % CLUB_ORDER.length;
      match[side] = CLUB_ORDER[n];
      Object.assign(match, createMatchState(rng, { startInMenu: true, homeClub: match.homeClub, awayClub: match.awayClub, stadiumTheme: match.stadiumTheme, homeFormation: match.homeFormation, awayFormation: match.awayFormation }));
      recolorCrowdStands(vfx3d, match); announce(`${side === 'homeClub' ? 'Home' : 'Away'} club set to ${getClubSpec(match[side]).name}.`); return false;
    }
    if (b.id === 'toggle-theme') { match.stadiumTheme = match.stadiumTheme === 'twilight' ? 'dusk' : 'twilight'; applyStadiumTheme3D(scene3d, match.stadiumTheme); announce(`Stadium lighting switched to ${match.stadiumTheme}.`); return false; }
    if (b.id === 'cycle-formation') { const k = Object.keys(FORMATIONS); match.homeFormation = k[(k.indexOf(match.homeFormation) + 1) % k.length]; announce(`Formation switched to ${match.homeFormation}.`); return false; }
    if (b.id.startsWith('formation:')) { match.homeFormation = b.id.slice(10); placeKickoffPositions(match, 'home'); announce(`Formation set to ${match.homeFormation}.`); return false; }
  }
  return false;
}

bootstrapSoccerGame();

// Entry point for Solaria Night Cup: canvas DPI lifecycle, fixed-step match loop,
// keyboard/mouse UI dispatch, procedural audio unlock, and accessibility status announcements.
import { FORMATIONS, MATCH_CLOCK, VIEWPORT } from './config.js';
import { createMatchState, placeKickoffPositions, recordMatchEvent, stepMatchSimulation } from './match.js';
import { renderFullTimeOverlay, renderGoalBanner, renderKickoffOverlay, renderPausedOverlay, renderPlayerControlBar, renderScoreboardHud, renderTacticalRadar } from './scoreboard-hud.js';
import { renderStadiumAndPitch } from './stadium-renderer.js';
import { renderPlayersAndBall, renderTacticalPressOverlay } from './entity-renderer.js';
import { createMatchAudio } from './audio.js';
import { clearHeldActions, createMatchInput, readControlsSnapshot } from './input.js';
import { createSeededRng } from './random.js';

export function bootstrapSoccerGame() {
  const canvas = document.getElementById('pitch');
  const statusEl = document.getElementById('match-status');
  if (!canvas) return;
  const params = new URLSearchParams(window.location.search);
  const seedRaw = Number.parseInt(params.get('seed') ?? '', 10);
  const seed = Number.isInteger(seedRaw) ? seedRaw : Math.floor(Math.random() * 4294967296);
  startMatchLoop(canvas, statusEl, seed);
}

export function startMatchLoop(canvas, statusEl, seed) {
  const ctx = canvas.getContext('2d');
  const rng = createSeededRng(seed);
  const audio = createMatchAudio();
  const input = createMatchInput(canvas);
  const match = createMatchState(rng, { startInMenu: true });
  const announce = (msg) => { if (statusEl) statusEl.textContent = msg; };

  let accumulator = 0;
  let lastNow = performance.now();
  let lastScore = '0-0';

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && match.phase === 'playing') { match.phase = 'paused'; announce('Match paused.'); }
  });

  function tick(now) {
    requestAnimationFrame(tick);
    const { viewW, viewH } = configureCanvasScale(canvas, ctx);
    const controls = readControlsSnapshot(input, match, viewW, viewH);

    if (controls.muteTap) {
      audio.setMuted(!audio.isMuted());
      recordMatchEvent(match, 'audio', audio.isMuted() ? 'AUDIO MUTED' : 'STADIUM AUDIO ON', 'home');
    }
    if (controls.pauseTap && (match.phase === 'playing' || match.phase === 'paused')) {
      match.phase = match.phase === 'playing' ? 'paused' : 'playing';
      announce(match.phase === 'paused' ? 'Match paused.' : 'Match resumed.');
    }
    let transitioned = false;
    if (match.phase === 'kickoff_menu') {
      transitioned = handleOverlayClicks(match, controls, rng, audio, viewW, viewH, announce, input);
      if (!transitioned && controls.confirmTap) { handleKickoff(match, audio, announce, input); transitioned = true; }
    } else if (match.phase === 'fulltime') {
      transitioned = handleOverlayClicks(match, controls, rng, audio, viewW, viewH, announce, input);
      if (!transitioned && (controls.rematchTap || controls.confirmTap)) { handleRematch(match, rng, audio, announce, input); transitioned = true; }
    } else if (match.phase === 'paused' && controls.rematchTap) {
      handleRematch(match, rng, audio, announce, input);
      transitioned = true;
    }

    if (controls.passHeld || controls.shootHeld || controls.throughHeld) audio.unlock();
    if (transitioned) {
      accumulator = 0;
      lastNow = now;
    } else {
      accumulator += Math.min((now - lastNow) / 1000, 0.2);
      lastNow = now;
      while (accumulator >= MATCH_CLOCK.fixedStep) {
        stepMatchSimulation(match, controls, MATCH_CLOCK.fixedStep, rng, audio);
        accumulator -= MATCH_CLOCK.fixedStep;
      }
    }

    const scoreKey = `${match.score.home}-${match.score.away}`;
    if (scoreKey !== lastScore) {
      lastScore = scoreKey;
      announce(`Goal! Solaris ${match.score.home}, Borealis ${match.score.away}.`);
    }
    renderMatchFrame(ctx, match, viewW, viewH);
  }

  announce('Solaria Night Cup ready. Click Kick Off Match or press Space to start.');
  requestAnimationFrame(tick);
}

export function handleKickoff(match, audio, announce, input = null) {
  audio.unlock();
  clearHeldActions(input);
  match.phase = 'playing'; match.clockMinutes = 0; match.half = 1;
  match.score = { home: 0, away: 0 }; match.goalEvents = [];
  match.stats = {
    home: { possessionTicks: 1, shots: 0, shotsOnTarget: 0, passesAttempted: 0, passesCompleted: 0, pressRecoveries: 0 },
    away: { possessionTicks: 1, shots: 0, shotsOnTarget: 0, passesAttempted: 0, passesCompleted: 0, pressRecoveries: 0 },
  };
  placeKickoffPositions(match, 'home');
  audio.playRefereeWhistle('kickoff');
  recordMatchEvent(match, 'kickoff', 'KICKOFF · ESTADIO SOLARIA', 'home');
  announce('Kickoff! Solaris FC versus Borealis SC.');
}

export function handleRematch(match, rng, audio, announce, input = null) {
  clearHeldActions(input);
  Object.assign(match, createMatchState(rng, {
    startInMenu: false, homeFormation: match.homeFormation, awayFormation: match.awayFormation,
    homeTactic: match.homeTactic, awayTactic: match.awayTactic,
  }));
  audio.unlock();
  audio.playRefereeWhistle('kickoff');
  recordMatchEvent(match, 'kickoff', 'REMATCH KICKOFF · SOLARIS vs BOREALIS', 'home');
  announce('Rematch started. Score 0 to 0.');
}

// --- Internal canvas & UI button helpers ---
function renderMatchFrame(ctx, match, viewW, viewH) {
  ctx.clearRect(0, 0, viewW, viewH);
  renderStadiumAndPitch(ctx, match, match.camera, viewW, viewH);
  renderTacticalPressOverlay(ctx, match, match.camera, viewW, viewH);
  renderPlayersAndBall(ctx, match, match.camera, viewW, viewH);
  renderScoreboardHud(ctx, match, viewW, viewH);
  renderPlayerControlBar(ctx, match, viewW, viewH);
  renderTacticalRadar(ctx, match, viewW, viewH);
  renderGoalBanner(ctx, match, viewW, viewH);
  renderKickoffOverlay(ctx, match, viewW, viewH);
  renderFullTimeOverlay(ctx, match, viewW, viewH);
  renderPausedOverlay(ctx, match, viewW, viewH);
}

function configureCanvasScale(canvas, ctx) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(VIEWPORT.width * dpr) || canvas.height !== Math.round(VIEWPORT.height * dpr)) {
    canvas.width = Math.round(VIEWPORT.width * dpr);
    canvas.height = Math.round(VIEWPORT.height * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { viewW: VIEWPORT.width, viewH: VIEWPORT.height };
}

function handleOverlayClicks(match, controls, rng, audio, viewW, viewH, announce, input) {
  if (!controls.uiClick || !match.uiHitboxes?.length) return false;
  const cx = controls.uiClick.normX * viewW;
  const cy = controls.uiClick.normY * viewH;
  for (const box of match.uiHitboxes) {
    if (cx < box.x || cx > box.x + box.w || cy < box.y || cy > box.y + box.h) continue;
    audio.unlock();
    if (box.id === 'kickoff') { handleKickoff(match, audio, announce, input); return true; }
    if (box.id === 'rematch') { handleRematch(match, rng, audio, announce, input); return true; }
    if (box.id === 'cycle-formation') {
      const keys = Object.keys(FORMATIONS);
      match.homeFormation = keys[(keys.indexOf(match.homeFormation) + 1) % keys.length];
      announce(`Formation switched to ${match.homeFormation}.`);
      return false;
    }
    if (box.id.startsWith('formation:')) {
      match.homeFormation = box.id.slice('formation:'.length);
      placeKickoffPositions(match, 'home');
      announce(`Formation set to ${match.homeFormation}.`);
      return false;
    }
  }
  return false;
}

bootstrapSoccerGame();

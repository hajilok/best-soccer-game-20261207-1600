// Keyboard + 3D Mouse Raycast player controls with kickoff/rematch transition input-bleed latch.
import { screenPointToPitchWorld } from './stadium-3d.js';

export function createMatchInput(hudCanvas) {
  const keys = new Set(), oneShot = createEmptyOneShot(), pointer = { active: false, normX: 0.62, normY: 0.5, leftDown: false, rightDown: false }, latch = { keys: new Set(), left: false, right: false };
  bindControlListeners(hudCanvas, keys, oneShot, pointer, latch);
  return { keys, oneShot, pointer, latch };
}

export function clearHeldActions(input) {
  if (!input) return;
  const { keys, latch, pointer, oneShot } = input;
  for (const c of ['Space', 'Enter', 'KeyK', 'KeyJ', 'KeyF', 'KeyL', 'KeyE']) if (keys.has(c)) latch.keys.add(c);
  if (pointer.leftDown) latch.left = true; if (pointer.rightDown) latch.right = true;
  Object.assign(oneShot, createEmptyOneShot());
}

export function readControlsSnapshot(input, scene3d) {
  const { keys, oneShot, pointer, latch } = input, act = (c) => keys.has(c) && !latch.keys.has(c), aim = scene3d ? screenPointToPitchWorld(scene3d, pointer.normX, pointer.normY) : { x: 0, y: 0 };
  const snap = {
    moveX: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
    moveY: (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'), passHeld: (pointer.leftDown && !latch.left) || act('KeyJ'),
    throughHeld: act('KeyF') || act('KeyL'), crossHeld: act('KeyE'), shootHeld: (pointer.rightDown && !latch.right) || act('Space') || act('KeyK'),
    secondPress: keys.has('KeyC'), pointerActive: pointer.active, aimX: aim.x, aimY: aim.y, ...oneShot,
  };
  Object.assign(oneShot, createEmptyOneShot()); return snap;
}

function createEmptyOneShot() { return { switchOrRun: false, tackleTap: false, slideTap: false, crossTap: false, toggleOverlay: false, toggleCamera: false, pauseTap: false, muteTap: false, rematchTap: false, confirmTap: false, tacticChoice: null, uiClick: null }; }

function bindControlListeners(cv, keys, os, pt, lt) {
  const pos = (e) => { const r = cv.getBoundingClientRect(); pt.normX = (e.clientX - r.left) / Math.max(1, r.width); pt.normY = (e.clientY - r.top) / Math.max(1, r.height); pt.active = true; };
  window.addEventListener('keydown', (e) => {
    const c = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault();
    if (e.repeat) return; keys.add(c); lt.keys.delete(c);
    const m = { KeyQ: 'switchOrRun', KeyJ: 'tackleTap', KeyF: 'slideTap', KeyL: 'slideTap', KeyE: 'crossTap', KeyT: 'toggleOverlay', Tab: 'toggleOverlay', KeyV: 'toggleCamera', KeyP: 'pauseTap', Escape: 'pauseTap', KeyM: 'muteTap', KeyR: 'rematchTap', Enter: 'confirmTap', Space: 'confirmTap' };
    if (m[c]) os[m[c]] = true;
    else if (c === 'Digit1' || c === 'Digit2' || c === 'Digit3') os.tacticChoice = ['low-block', 'balanced', 'high-press'][+c[5] - 1];
  }, { passive: false });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); lt.keys.delete(e.code); });
  window.addEventListener('blur', () => { keys.clear(); lt.keys.clear(); pt.leftDown = pt.rightDown = lt.left = lt.right = false; });
  cv.addEventListener('pointermove', pos);
  cv.addEventListener('pointerdown', (e) => { pos(e); if (e.button === 0) { lt.left = false; pt.leftDown = true; os.tackleTap = true; os.uiClick = { normX: pt.normX, normY: pt.normY }; } else if (e.button === 2) { lt.right = false; pt.rightDown = true; } });
  window.addEventListener('pointerup', (e) => { if (e.button === 0) pt.leftDown = lt.left = false; if (e.button === 2) pt.rightDown = lt.right = false; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
}

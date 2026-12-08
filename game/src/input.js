// Keyboard + 3D Mouse Raycast input handler with menu transition latch.
import { screenPointToPitchWorld } from './scene-3d.js';

const blankShot = () => ({ switchOrRun: false, tackleTap: false, slideTap: false, crossTap: false, toggleOverlay: false, toggleCamera: false, pauseTap: false, muteTap: false, rematchTap: false, confirmTap: false, tacticChoice: null, uiClick: null });

export function createMatchInput(hudCanvas) {
  const keys = new Set(); const oneShot = blankShot();
  const pointer = { active: false, clientX: 0, clientY: 0, normX: 0.5, normY: 0.5, leftDown: false, rightDown: false };
  const latched = { keys: new Set(), left: false, right: false };
  bindListeners(hudCanvas, keys, oneShot, pointer, latched);
  return { keys, pointer, oneShot, latched };
}

export function clearHeldActions(input) {
  if (!input) return;
  const { keys, pointer, oneShot, latched } = input;
  for (const c of ['Space', 'Enter', 'KeyJ', 'KeyK', 'KeyF', 'KeyL', 'KeyE', 'KeyR']) if (keys.has(c)) latched.keys.add(c);
  if (pointer.leftDown) latched.left = true; if (pointer.rightDown) latched.right = true;
  Object.assign(oneShot, blankShot());
}

export function readControlsSnapshot(input, scene3d) {
  const { keys, pointer, oneShot, latched } = input;
  const moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const moveY = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const ka = (c) => keys.has(c) && !latched.keys.has(c);
  const aim = scene3d ? screenPointToPitchWorld(scene3d, pointer.normX, pointer.normY) : { x: 16, y: 0 };
  const snap = {
    moveX, moveY, sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    passHeld: (pointer.leftDown && !latched.left) || ka('KeyJ'),
    shootHeld: (pointer.rightDown && !latched.right) || ka('Space') || ka('KeyK'),
    throughHeld: ka('KeyF') || ka('KeyL'), crossHeld: ka('KeyE'), secondPress: keys.has('KeyC'),
    pointerActive: pointer.active, aimX: aim.x, aimY: aim.y, ...oneShot,
  };
  Object.assign(oneShot, blankShot()); return snap;
}

function bindListeners(cv, keys, os, pt, lt) {
  const pos = (e) => { const r = cv.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return; pt.clientX = e.clientX - r.left; pt.clientY = e.clientY - r.top; pt.normX = pt.clientX / r.width; pt.normY = pt.clientY / r.height; pt.active = true; };
  window.addEventListener('keydown', (e) => {
    const c = e.code; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(c)) e.preventDefault();
    const fresh = !keys.has(c); keys.add(c); if (!fresh) return; lt.keys.delete(c);
    if (c === 'KeyQ') os.switchOrRun = true; else if (c === 'KeyJ') os.tackleTap = true;
    else if (c === 'KeyF' || c === 'KeyL') os.slideTap = true; else if (c === 'KeyE') os.crossTap = true;
    else if (c === 'KeyT' || c === 'Tab') os.toggleOverlay = true; else if (c === 'KeyV') os.toggleCamera = true;
    else if (c === 'KeyP' || c === 'Escape') os.pauseTap = true; else if (c === 'KeyM') os.muteTap = true;
    else if (c === 'KeyR') os.rematchTap = true; else if (c === 'Enter' || c === 'Space') os.confirmTap = true;
    else if (c === 'Digit1') os.tacticChoice = 'low-block'; else if (c === 'Digit2') os.tacticChoice = 'balanced'; else if (c === 'Digit3') os.tacticChoice = 'high-press';
  }, { passive: false });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); lt.keys.delete(e.code); });
  window.addEventListener('blur', () => { keys.clear(); lt.keys.clear(); pt.leftDown = pt.rightDown = lt.left = lt.right = false; });
  cv.addEventListener('pointermove', pos);
  cv.addEventListener('pointerdown', (e) => { pos(e); if (e.button === 0) { lt.left = false; pt.leftDown = true; os.tackleTap = true; os.uiClick = { normX: pt.normX, normY: pt.normY }; } else if (e.button === 2) { lt.right = false; pt.rightDown = true; } });
  window.addEventListener('pointerup', (e) => { if (e.button === 0) pt.leftDown = lt.left = false; if (e.button === 2) pt.rightDown = lt.right = false; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
}

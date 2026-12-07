// Keyboard + Mouse input handler: WASD/Arrows movement, Shift sprint, LMB/J pass & tackle,
// RMB/Space/K charged rising shot, F through-ball, Q switch/run, C 2nd-man press, 1-3 tactics.
import { screenToWorldGround } from './stadium-renderer.js';

export function createMatchInput(canvas) {
  const keys = new Set();
  const oneShot = {
    switchOrRun: false, tackleTap: false, toggleOverlay: false, toggleCamera: false,
    pauseTap: false, muteTap: false, rematchTap: false, confirmTap: false, tacticChoice: null, uiClick: null,
  };
  const pointer = { active: false, clientX: 0, clientY: 0, normX: 0.5, normY: 0.5, leftDown: false, rightDown: false };
  const latched = { keys: new Set(), left: false, right: false };
  bindPointerAndKeyboard(canvas, keys, oneShot, pointer, latched);
  return { keys, pointer, oneShot, latched };
}

export function clearHeldActions(input) {
  if (!input) return;
  const { keys, pointer, oneShot, latched } = input;
  for (const code of ['Space', 'Enter', 'KeyJ', 'KeyK', 'KeyF', 'KeyL', 'KeyR']) {
    if (keys.has(code)) latched.keys.add(code);
  }
  if (pointer.leftDown) latched.left = true;
  if (pointer.rightDown) latched.right = true;
  Object.assign(oneShot, {
    switchOrRun: false, tackleTap: false, toggleOverlay: false, toggleCamera: false,
    pauseTap: false, muteTap: false, rematchTap: false, confirmTap: false, tacticChoice: null, uiClick: null,
  });
}

export function readControlsSnapshot(input, match, viewW, viewH) {
  const { keys, pointer, oneShot, latched } = input;
  let moveX = 0; let moveY = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;

  const keyActive = (code) => keys.has(code) && !latched.keys.has(code);
  const leftActive = pointer.leftDown && !latched.left;
  const rightActive = pointer.rightDown && !latched.right;

  const worldAim = screenToWorldGround(pointer.normX * viewW, pointer.normY * viewH, match.camera, viewW, viewH);
  const snap = {
    moveX, moveY,
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    passHeld: leftActive || keyActive('KeyJ'),
    shootHeld: rightActive || keyActive('Space') || keyActive('KeyK'),
    throughHeld: keyActive('KeyF') || keyActive('KeyL'),
    secondPress: keys.has('KeyC'),
    pointerActive: pointer.active, aimX: worldAim.x, aimY: worldAim.y,
    ...oneShot,
  };
  Object.assign(oneShot, {
    switchOrRun: false, tackleTap: false, toggleOverlay: false, toggleCamera: false,
    pauseTap: false, muteTap: false, rematchTap: false, confirmTap: false, tacticChoice: null, uiClick: null,
  });
  return snap;
}

function bindPointerAndKeyboard(canvas, keys, oneShot, pointer, latched) {
  const setPos = (ev) => {
    const r = canvas.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    pointer.clientX = ev.clientX - r.left; pointer.clientY = ev.clientY - r.top;
    pointer.normX = pointer.clientX / r.width; pointer.normY = pointer.clientY / r.height;
    pointer.active = true;
  };
  window.addEventListener('keydown', (ev) => {
    const c = ev.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(c)) ev.preventDefault();
    const fresh = !keys.has(c); keys.add(c);
    if (!fresh) return;
    latched.keys.delete(c);
    if (c === 'KeyQ') oneShot.switchOrRun = true;
    else if (c === 'KeyJ') oneShot.tackleTap = true;
    else if (c === 'KeyT' || c === 'Tab') oneShot.toggleOverlay = true;
    else if (c === 'KeyV') oneShot.toggleCamera = true;
    else if (c === 'KeyP' || c === 'Escape') oneShot.pauseTap = true;
    else if (c === 'KeyM') oneShot.muteTap = true;
    else if (c === 'KeyR') oneShot.rematchTap = true;
    else if (c === 'Enter' || c === 'Space') oneShot.confirmTap = true;
    else if (c === 'Digit1') oneShot.tacticChoice = 'low-block';
    else if (c === 'Digit2') oneShot.tacticChoice = 'balanced';
    else if (c === 'Digit3') oneShot.tacticChoice = 'high-press';
  }, { passive: false });
  window.addEventListener('keyup', (ev) => { keys.delete(ev.code); latched.keys.delete(ev.code); });
  window.addEventListener('blur', () => {
    keys.clear(); latched.keys.clear();
    pointer.leftDown = false; pointer.rightDown = false;
    latched.left = false; latched.right = false;
  });
  canvas.addEventListener('pointermove', setPos);
  canvas.addEventListener('pointerdown', (ev) => {
    setPos(ev);
    if (ev.button === 0) {
      latched.left = false; pointer.leftDown = true; oneShot.tackleTap = true;
      oneShot.uiClick = { normX: pointer.normX, normY: pointer.normY };
    } else if (ev.button === 2) { latched.right = false; pointer.rightDown = true; }
  });
  window.addEventListener('pointerup', (ev) => {
    if (ev.button === 0) { pointer.leftDown = false; latched.left = false; }
    if (ev.button === 2) { pointer.rightDown = false; latched.right = false; }
  });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
}

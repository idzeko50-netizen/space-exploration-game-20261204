// Keyboard + mouse, in one place. Keys are held state; scan/dock are edge
// flags the main loop consumes once per frame. A mouse click plants a nav
// beacon in world coordinates — the ship steers itself there (see ship.js).
import { KEYS } from './config.js';

export function createInput() {
  return {
    thrust: false,
    brake: false,
    left: false,
    right: false,
    scanPressed: false,
    dockPressed: false,
    startPressed: false,
    restartPressed: false,
    mutePressed: false,
    titlePressed: false,
    click: null, // {x, y} in canvas pixels, consumed by main.js
    keysDown: new Set(),
  };
}

function matches(code, list) {
  return list.includes(code);
}

export function attachInput(input, canvas, onFirstGesture) {
  let gestured = false;
  const gesture = () => {
    if (!gestured) {
      gestured = true;
      onFirstGesture();
    }
  };
  window.addEventListener('keydown', (event) => {
    gesture();
    if (event.repeat) return;
    input.keysDown.add(event.code);
    if (matches(event.code, KEYS.thrust)) input.thrust = true;
    if (matches(event.code, KEYS.brake)) input.brake = true;
    if (matches(event.code, KEYS.left)) input.left = true;
    if (matches(event.code, KEYS.right)) input.right = true;
    if (matches(event.code, KEYS.scan)) input.scanPressed = true;
    if (matches(event.code, KEYS.dock)) input.dockPressed = true;
    if (matches(event.code, KEYS.start)) input.startPressed = true;
    if (matches(event.code, KEYS.restart)) input.restartPressed = true;
    if (matches(event.code, KEYS.mute)) input.mutePressed = true;
    if (matches(event.code, KEYS.title)) input.titlePressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    input.keysDown.delete(event.code);
    if (matches(event.code, KEYS.thrust)) input.thrust = false;
    if (matches(event.code, KEYS.brake)) input.brake = false;
    if (matches(event.code, KEYS.left)) input.left = false;
    if (matches(event.code, KEYS.right)) input.right = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    gesture();
    const rect = canvas.getBoundingClientRect();
    input.click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });
  window.addEventListener('blur', () => {
    input.thrust = false;
    input.brake = false;
    input.left = false;
    input.right = false;
  });
}

/** Clear the one-frame edge flags after the main loop has read them. */
export function clearEdgeFlags(input) {
  input.scanPressed = false;
  input.dockPressed = false;
  input.startPressed = false;
  input.restartPressed = false;
  input.mutePressed = false;
  input.titlePressed = false;
  input.click = null;
}

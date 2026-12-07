// Keyboard + mouse input. One job: read the devices, expose intent.
// Keys: WASD/arrows move, Shift sprint, X pass, C hold-to-shoot, V tackle,
// P pause, Enter/click confirm. Mouse: click a teammate to pass to them,
// click anywhere else to aim a pass toward that point.
export const ACTION_PASS = 'pass';
export const ACTION_SHOOT = 'shoot';
export const ACTION_TACKLE = 'tackle';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered, consumed once per frame
  let mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
  let shootHeld = false;
  let shootHeldTime = 0;

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
    if (e.code === 'KeyC') shootHeld = true;
  }
  function onKeyUp(e) {
    keys.delete(e.code);
    if (e.code === 'KeyC') shootHeld = false;
  }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
    pressed.add('MouseClick');
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    // Normalized move vector for this frame (0,0 when idle).
    moveVector() {
      let x = 0; let y = 0;
      for (const code of keys) {
        const d = MOVE_KEYS[code];
        if (d) { x += d[0]; y += d[1]; }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    sprinting() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
    shootCharging() { return shootHeld; },
    // Seconds the shoot key has been held (for the charge meter).
    shootCharge(dt) {
      shootHeldTime = shootHeld ? shootHeldTime + dt : 0;
      return shootHeldTime;
    },
    // Edge-triggered actions, consumed once per call.
    takeAction(action) {
      const code = action === ACTION_PASS ? 'KeyX'
        : action === ACTION_TACKLE ? 'KeyV'
        : action === ACTION_CONFIRM ? 'Enter'
        : action === ACTION_PAUSE ? 'KeyP' : null;
      if (code && pressed.has(code)) { pressed.delete(code); return true; }
      if (action === ACTION_SHOOT && pressed.has('KeyC')) { pressed.delete('KeyC'); return true; }
      return false;
    },
    // A fresh mouse click this frame (consumed once).
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      pressed.delete('MouseClick');
      return { x: mouse.clickX, y: mouse.clickY };
    },
    confirmClicked() {
      if (pressed.has('MouseClick')) { pressed.delete('MouseClick'); mouse.clicked = false; return true; }
      return this.takeAction(ACTION_CONFIRM);
    },
    mouse() { return { x: mouse.x, y: mouse.y }; },
    endFrame() { pressed.clear(); shootHeldTime = shootHeld ? shootHeldTime : 0; },
  };
}

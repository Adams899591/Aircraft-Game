// Keyboard, mouse look and the hooks the on-screen touch controls write into.
// The game polls `held(code)` for continuous input and `pressed(code)` for one-shot actions.

export function createInput(canvas) {
  const keys = new Set();
  const virtual = new Set();
  const taps = new Set();
  const edge = new Set();
  const state = { stickX: 0, stickY: 0, look: { x: 0, y: 0 }, throttleSlider: null, locked: false, lastTouch: 0, touchUsed: false };
  let dragId = null;
  let lx = 0;
  let ly = 0;

  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');
  const kd = (e) => {
    if (typing(e)) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) edge.add(e.code);
    keys.add(e.code);
  };
  const ku = (e) => keys.delete(e.code);
  const blur = () => keys.clear();
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('blur', blur);

  const onDown = (e) => {
    if (e.pointerType === 'mouse') {
      if (e.button === 0 && canvas.requestPointerLock && !state.locked) {
        try {
          const p = canvas.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch (err) {
          /* pointer lock is optional */
        }
      }
    } else {
      state.touchUsed = true;
      state.lastTouch = performance.now();
    }
    if (dragId === null) {
      dragId = e.pointerId;
      lx = e.clientX;
      ly = e.clientY;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
    }
  };
  const onMove = (e) => {
    if (state.locked) {
      state.look.x += e.movementX || 0;
      state.look.y += e.movementY || 0;
      return;
    }
    if (e.pointerId === dragId && (e.pointerType !== 'mouse' || e.buttons)) {
      state.look.x += e.clientX - lx;
      state.look.y += e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
    }
  };
  const onUp = (e) => {
    if (e.pointerId === dragId) dragId = null;
  };
  const onLock = () => {
    state.locked = document.pointerLockElement === canvas;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerlockchange', onLock);

  return {
    state,
    held: (code) => keys.has(code) || virtual.has(code),
    pressed: (code) => edge.has(code) || taps.has(code),
    // touch controls
    setVirtual(code, on) {
      if (on) virtual.add(code);
      else virtual.delete(code);
    },
    tap(code) {
      taps.add(code);
    },
    setStick(x, y) {
      state.stickX = x;
      state.stickY = y;
    },
    setThrottleSlider(v) {
      state.throttleSlider = v;
    },
    consumeLook() {
      const l = { x: state.look.x, y: state.look.y };
      state.look.x = 0;
      state.look.y = 0;
      return l;
    },
    endFrame() {
      edge.clear();
      taps.clear();
    },
    dispose() {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      document.removeEventListener('pointerlockchange', onLock);
      if (document.pointerLockElement === canvas && document.exitPointerLock) document.exitPointerLock();
    },
  };
}

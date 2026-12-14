const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function writeTiltVars(target, { rx, ry, mx, my, active }) {
  target.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
  target.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
  target.style.setProperty('--mx', `${mx.toFixed(1)}%`);
  target.style.setProperty('--my', `${my.toFixed(1)}%`);
  target.style.setProperty('--foil-angle', `${(118 + ry * 2.8 - rx * 1.6).toFixed(1)}deg`);
  target.style.setProperty('--foil-alpha', active ? '1' : '0');
}

export function resetTilt(target) {
  if (!target) return;
  delete target.dataset.tilting;
  writeTiltVars(target, { rx: 0, ry: 0, mx: 50, my: 50, active: false });
}

function canUseTilt() {
  return !matchMedia(REDUCED_MOTION_QUERY).matches && matchMedia(FINE_POINTER_QUERY).matches;
}

export function bindTiltContainer({ root, selector, maxTilt = 11, shouldIgnore = () => false }) {
  let activeTarget = null;
  let rafId = 0;
  let pendingPoint = null;

  function applyFrame() {
    rafId = 0;
    if (!activeTarget || !pendingPoint || shouldIgnore(activeTarget)) return;
    const rect = activeTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = clamp((pendingPoint.x - rect.left) / rect.width, 0, 1);
    const ny = clamp((pendingPoint.y - rect.top) / rect.height, 0, 1);
    activeTarget.dataset.tilting = 'true';
    writeTiltVars(activeTarget, {
      rx: (0.5 - ny) * maxTilt * 2,
      ry: (nx - 0.5) * maxTilt * 2,
      mx: nx * 100,
      my: ny * 100,
      active: true,
    });
  }

  function handlePointerMove(event) {
    if (!canUseTilt()) return;
    const target = event.target.closest(selector);
    if (!target || shouldIgnore(target)) {
      if (activeTarget) { resetTilt(activeTarget); activeTarget = null; }
      return;
    }
    if (activeTarget && activeTarget !== target) resetTilt(activeTarget);
    activeTarget = target;
    pendingPoint = { x: event.clientX, y: event.clientY };
    if (!rafId) rafId = requestAnimationFrame(applyFrame);
  }

  function handlePointerLeave() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    pendingPoint = null;
    if (activeTarget) { resetTilt(activeTarget); activeTarget = null; }
  }

  root.addEventListener('pointermove', handlePointerMove);
  root.addEventListener('pointerleave', handlePointerLeave);
  root.addEventListener('pointerdown', handlePointerLeave);
  return handlePointerLeave;
}

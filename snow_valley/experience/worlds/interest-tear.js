const DRAG_START_PX = 6;
const COMPLETE_RATIO = 0.68;
const RELEASE_RATIO = 0.5;
const FULL_TEAR_WIDTH_RATIO = 0.8;
const SPARK_STEP_RATIO = 0.04;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function applyTearState(pack, { progress, direction = 'ltr', jitter = false }) {
  const p = clamp(progress, 0, 1);
  const isRtl = direction === 'rtl';
  const tearX = isRtl ? 1 - p : p;
  const jx = jitter ? Math.sin(p * 115) * (0.6 + p * 1.4) : 0;
  const jy = jitter ? Math.cos(p * 140) * (0.4 + p * 0.9) : 0;

  pack.style.setProperty('--tear', p.toFixed(3));
  pack.style.setProperty('--tear-x', tearX.toFixed(3));
  pack.style.setProperty('--tear-left-clip', isRtl ? '0' : p.toFixed(3));
  pack.style.setProperty('--tear-right-clip', isRtl ? p.toFixed(3) : '0');
  pack.style.setProperty('--tear-flap-left', isRtl ? (1 - p).toFixed(3) : '0');
  pack.style.setProperty('--tear-flap-right', isRtl ? '0' : (1 - p).toFixed(3));
  pack.style.setProperty('--tear-sign', isRtl ? '-1' : '1');
  pack.style.setProperty('--tear-jx', `${jx.toFixed(2)}px`);
  pack.style.setProperty('--tear-jy', `${jy.toFixed(2)}px`);
}

export function resetTear(pack) {
  delete pack.dataset.tearing;
  delete pack.dataset.torn;
  applyTearState(pack, { progress: 0, direction: 'ltr', jitter: false });
}

export function bindPackTear({ pack, canTear, onRipProgress, onTearComplete, onTapNudge }) {
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let packRect = null;
  let dragging = false;
  let progress = 0;
  let lastSparkProgress = -1;
  let direction = 'ltr';
  let hadRecentDrag = false;

  function emitVertexSparks(p) {
    if (!onRipProgress || !packRect) return;
    const tearX = direction === 'rtl' ? 1 - p : p;
    onRipProgress({
      clientX: packRect.left + packRect.width * tearX,
      clientY: packRect.top,
      direction,
      progress: p,
    });
  }

  function finishDrag(shouldOpen) {
    if (pointerId !== null && pack.hasPointerCapture?.(pointerId)) {
      pack.releasePointerCapture(pointerId);
    }
    pointerId = null;
    const hadDrag = dragging;
    const dir = direction;
    dragging = false;
    progress = 0;
    lastSparkProgress = -1;

    if (hadDrag) {
      hadRecentDrag = true;
      setTimeout(() => { hadRecentDrag = false; }, 160);
    }

    if (shouldOpen) {
      delete pack.dataset.tearing;
      pack.dataset.torn = 'true';
      applyTearState(pack, { progress: 1, direction: dir, jitter: false });
      onTearComplete({ source: 'drag', direction: dir });
    } else {
      resetTear(pack);
    }
  }

  pack.addEventListener('pointerdown', event => {
    if (!canTear() || (event.pointerType === 'mouse' && event.button !== 0)) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    packRect = pack.getBoundingClientRect();
    dragging = false;
    progress = 0;
    lastSparkProgress = -1;
  });

  pack.addEventListener('pointermove', event => {
    if (pointerId !== event.pointerId || !canTear() || !packRect) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!dragging) {
      if (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) < Math.abs(dy) * 0.8) return;
      dragging = true;
      direction = dx < 0 ? 'rtl' : 'ltr';
      pack.dataset.tearing = 'true';
      pack.setPointerCapture?.(pointerId);
    }
    const usableWidth = Math.max(115, packRect.width * FULL_TEAR_WIDTH_RATIO);
    const directionalDx = direction === 'rtl' ? -dx : dx;
    progress = clamp(directionalDx / usableWidth, 0, 1);
    applyTearState(pack, { progress, direction, jitter: true });

    if (progress - lastSparkProgress >= SPARK_STEP_RATIO) {
      lastSparkProgress = progress;
      emitVertexSparks(progress);
    }
    if (progress >= COMPLETE_RATIO) {
      emitVertexSparks(1);
      finishDrag(true);
    }
  });

  pack.addEventListener('pointerup', event => {
    if (pointerId !== event.pointerId) return;
    if (dragging && progress >= RELEASE_RATIO) {
      emitVertexSparks(1);
      finishDrag(true);
    } else {
      finishDrag(false);
    }
  });

  pack.addEventListener('pointercancel', event => {
    if (pointerId !== event.pointerId) return;
    finishDrag(false);
  });

  // Single-trigger rule: simple clicks never bypass tearing; nudge user to swipe the seal.
  // 键盘（Enter / 空格）触发的点击 detail 为 0：没法拖拽，直接打开；鼠标和触屏仍保留划开封口的玩法
  pack.addEventListener('click', event => {
    event.preventDefault();
    if (event.detail === 0 && canTear()) { onTearComplete?.({ source: 'keyboard', direction: 'ltr' }); return; }
    if (!hadRecentDrag && canTear()) onTapNudge?.();
  });
}

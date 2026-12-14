// Coupled GPU-composited two-card filmstrip engine aligned to Cyera's exact
// pull-back -> rigid slide -> centered poise -> fullscreen expand choreography.

export const FORWARD_TIMING = {
  pullMs: 800,
  slideMs: 2200,
  holdMs: 320,
  expandMs: 1160,
};

export const REVERSE_TIMING = {
  pullMs: 520,
  slideMs: 1180,
  holdMs: 140,
  expandMs: 580,
};

const CARD_SCALE = 0.85;
const TRACK_STRIDE_RATIO = 0.99; // 0.99vw stride - 0.85vw card = constant 0.14vw gutter
const CARD_SHIFT_Y_RATIO = 0.014;
const MIN_LIVE_RADIUS = 0.5; // Keeps Viz RRect clip surface alive until final resting frame
const MAX_STEP_MS = 32; // Prevents single OS/GC hitch from teleporting card position
const MAX_WARMUP_FRAMES = 6;

function sampleBezier(a, b, t) {
  return ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
}

function sampleBezierSlope(a, b, t) {
  return (3 * (1 - 3 * b + 3 * a) * t + 2 * (3 * b - 6 * a)) * t + 3 * a;
}

function createCubicBezier(x1, y1, x2, y2) {
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleBezier(x1, x2, t) - x;
      const slope = sampleBezierSlope(x1, x2, t);
      if (Math.abs(err) < 1e-5 || Math.abs(slope) < 1e-6) break;
      t = Math.max(0, Math.min(1, t - err / slope));
    }
    return sampleBezier(y1, y2, t);
  };
}

const EASE_FRAME = createCubicBezier(0.22, 1, 0.36, 1);
const EASE_SLIDE = createCubicBezier(0.65, 0, 0.35, 1);

function computeTrackMetrics() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    stride: vw * TRACK_STRIDE_RATIO,
    shiftY: vh * CARD_SHIFT_Y_RATIO,
    radius: Math.max(52, Math.min(168, vw * 0.11)),
  };
}

function applyTransform(elements, x, y, scale) {
  const value = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(5)})`;
  for (const el of elements) el.style.transform = value;
}

function applyRadius(elements, radiusPx) {
  const value = `${Math.max(MIN_LIVE_RADIUS, radiusPx).toFixed(1)}px`;
  for (const el of elements) el.style.borderRadius = value;
}

function setVisibility(elements, value) {
  for (const el of elements) el.style.visibility = value;
}

function clearCardStyles(elements) {
  for (const el of elements) {
    el.style.transform = '';
    el.style.borderRadius = '';
    el.style.visibility = '';
  }
}

function enterPhase(state, nextPhase) {
  if (state.phase === nextPhase) return;
  state.phase = nextPhase;
  document.body.dataset.filmstrip = `${state.name}-${nextPhase}`;
}

function notifyOffscreenOnce(state) {
  if (state.offscreenNotified) return;
  state.offscreenNotified = true;
  state.onOutgoingOffscreen?.();
}

function stepFilmstripFrame(state, elapsed) {
  const { pullMs, slideMs, holdMs, expandMs } = state.timing;
  const { stride, shiftY, radius } = state.metrics;
  const slideEnd = pullMs + slideMs;
  const holdEnd = slideEnd + holdMs;
  const totalMs = holdEnd + expandMs;

  if (elapsed < pullMs) {
    const u = EASE_FRAME(elapsed / pullMs);
    applyTransform(state.outgoing, 0, shiftY * u, 1 - (1 - CARD_SCALE) * u);
    applyRadius(state.outgoing, radius * u);
    return false;
  }
  if (elapsed < slideEnd) {
    if (state.phase !== 'slide') {
      enterPhase(state, 'slide');
      applyRadius(state.outgoing, radius);
      state.onSlideStart?.();
    }
    // Pure GPU translation during the entire horizontal glide (zero radius repaint).
    const s = EASE_SLIDE((elapsed - pullMs) / slideMs);
    applyTransform(state.outgoing, -state.direction * s * stride, shiftY, CARD_SCALE);
    applyTransform(state.incoming, state.direction * (1 - s) * stride, shiftY, CARD_SCALE);
    if (s >= 0.96) notifyOffscreenOnce(state);
    return false;
  }
  if (elapsed < holdEnd) {
    if (state.phase !== 'hold') {
      enterPhase(state, 'hold');
      notifyOffscreenOnce(state);
      setVisibility(state.outgoing, 'hidden');
      applyTransform(state.incoming, 0, shiftY, CARD_SCALE);
    }
    return false;
  }
  if (elapsed < totalMs) {
    if (state.phase !== 'expand') {
      enterPhase(state, 'expand');
      notifyOffscreenOnce(state);
      setVisibility(state.outgoing, 'hidden');
    }
    const u = EASE_FRAME((elapsed - holdEnd) / expandMs);
    applyTransform(state.incoming, 0, shiftY * (1 - u), CARD_SCALE + (1 - CARD_SCALE) * u);
    applyRadius(state.incoming, radius * (1 - u));
    return false;
  }
  return true;
}

export function createFilmstripEngine() {
  let active = null;

  function cancel() {
    if (!active) return;
    cancelAnimationFrame(active.rafId);
    clearCardStyles([...active.outgoing, ...active.incoming]);
    document.body.removeAttribute('data-filmstrip');
    active = null;
  }

  function runAfterWarmup(state, onReady) {
    let count = 0;
    let prev = 0;
    const warm = (now) => {
      if (active !== state) return;
      const dt = prev ? now - prev : 999;
      prev = now;
      count++;
      // Wait for GPU surface allocation & image upload to settle (<= 40ms clean frame).
      if (count >= 2 && (dt <= 40 || count >= MAX_WARMUP_FRAMES)) {
        onReady(now);
        return;
      }
      state.rafId = requestAnimationFrame(warm);
    };
    state.rafId = requestAnimationFrame(warm);
  }

  function play({ name, direction, timing, outgoing, incoming, onPrepare, onSlideStart, onOutgoingOffscreen, onComplete }) {
    if (active) return false;
    const metrics = computeTrackMetrics();
    const state = {
      name,
      direction,
      timing,
      metrics,
      outgoing: outgoing.filter(Boolean),
      incoming: incoming.filter(Boolean),
      onSlideStart,
      onOutgoingOffscreen,
      rafId: 0,
      phase: 'warm',
      offscreenNotified: false,
    };
    active = state;

    document.body.dataset.filmstrip = `${name}-pull`;
    onPrepare?.();
    applyTransform(state.outgoing, 0, 0, 1);
    applyRadius(state.outgoing, MIN_LIVE_RADIUS);
    applyTransform(state.incoming, direction * metrics.stride, metrics.shiftY, CARD_SCALE);
    applyRadius(state.incoming, metrics.radius);

    runAfterWarmup(state, (startNow) => {
      let prevNow = startNow;
      let elapsed = 0;
      state.phase = 'pull';

      const tick = (now) => {
        if (active !== state) return;
        elapsed += Math.min(MAX_STEP_MS, Math.max(0, now - prevNow));
        prevNow = now;
        if (!stepFilmstripFrame(state, elapsed)) {
          state.rafId = requestAnimationFrame(tick);
          return;
        }
        notifyOffscreenOnce(state);
        active = null;
        onComplete?.();
        clearCardStyles([...state.outgoing, ...state.incoming]);
        document.body.removeAttribute('data-filmstrip');
      };
      state.rafId = requestAnimationFrame(tick);
    });

    return true;
  }

  return {
    play,
    cancel,
    isBusy: () => active !== null,
  };
}

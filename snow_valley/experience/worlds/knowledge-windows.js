// Cyera 1:1 3D Curved Cockpit Engine: continuous exponential-spring yaw rotation,
// recessed window-box parallax, dynamic glass glare, minimal 3-panel radar console,
// anticipatory hover peek, and 3-layer independently spring-damped custom cursor.
import { escapeHtml as esc } from './archive-utils.js';

const YAW_DAMP = 3.8;
const PARALLAX_DAMP = 7.5;
const HOVER_PEEK_YAW = 0.062;
const DRAG_TRIGGER_PX = 46;
const WHEEL_COOLDOWN_MS = 380;

const WINDOW_ART = {
  notes: `<svg class="window-constellation" viewBox="0 0 560 360" fill="none" aria-hidden="true">
    <polyline points="118,86 176,158 232,120 304,248 418,124" stroke="rgba(255,255,255,0.46)" stroke-width="1.5" stroke-dasharray="4 7"/>
    <g class="star-twinkle" fill="#fff"><circle cx="118" cy="86" r="5"/><circle cx="176" cy="158" r="4"/><circle cx="232" cy="120" r="4.5"/><circle cx="304" cy="248" r="5.5"/><circle cx="418" cy="124" r="5"/></g>
    <g class="star-halo" fill="rgba(255,255,255,0.34)"><circle cx="118" cy="86" r="15"/><circle cx="304" cy="248" r="17"/><circle cx="418" cy="124" r="15"/></g>
  </svg>`,
  reading: `<svg class="window-constellation" viewBox="0 0 560 360" fill="none" aria-hidden="true">
    <circle class="sun-halo" cx="430" cy="82" r="28" fill="rgba(255,244,218,0.2)"/>
    <circle cx="430" cy="82" r="10" fill="rgba(255,250,235,0.78)"/>
  </svg>`,
  thinking: `<svg class="window-constellation" viewBox="0 0 560 360" fill="none" aria-hidden="true">
    <g class="orb-drift" fill="#E58BFF" opacity="0.72">
      <ellipse cx="206" cy="176" rx="9" ry="13" transform="rotate(-24 206 176)"/>
      <ellipse cx="386" cy="234" rx="7" ry="10" transform="rotate(18 386 234)"/>
      <circle cx="152" cy="122" r="4"/><circle cx="426" cy="112" r="4.5"/>
    </g>
  </svg>`,
};

function wrapSigned(value, period) {
  let v = ((value % period) + period) % period;
  if (v > period * 0.5) v -= period;
  return v;
}

function expLerp(current, target, rate, dt) {
  return current + (target - current) * (1 - Math.exp(-dt * rate));
}

function renderWindows(root, groups) {
  root.querySelector('.mission-windows').innerHTML = groups.map((group) => `
    <article class="mission-window" data-world="${group.id}">
      <div class="mission-window-copy">
        <div class="window-vista" aria-hidden="true"></div>
        <div class="window-glare" aria-hidden="true"></div>
        ${WINDOW_ART[group.id] || ''}
        <div class="window-ui">
          <h2>${esc(group.title)}</h2>
          <p>${esc(group.subtitle)}</p>
          <button class="mission-open" type="button" data-section="${group.id}">探索 <span aria-hidden="true">→</span></button>
        </div>
      </div>
    </article>`).join('');
  root.querySelector('.mission-dots').innerHTML = groups.map((group) => `
    <button type="button" data-world-dot="${group.id}" aria-label="${esc(group.title)}"></button>`).join('');
}

function createCursorController(cursorEl) {
  if (!cursorEl) return { setHover() {}, setPressed() {}, pulse() {}, step: () => false };
  const ringWrap = cursorEl.querySelector('.cursor-ring-wrap');
  const coreWrap = cursorEl.querySelector('.cursor-core-wrap');
  const arrowWrap = cursorEl.querySelector('.cursor-arrow-wrap');
  const state = {
    active: false, dir: 1, pressed: false,
    tx: 0, ty: 0, rx: 0, ry: 0, cx: 0, cy: 0, ax: 0, ay: 0,
    scale: 0, pulseBoost: 0,
  };

  function setHover(active, dir, x, y) {
    if (active && !state.active) {
      state.rx = state.cx = state.ax = x;
      state.ry = state.cy = state.ay = y;
    }
    state.active = active;
    if (active) {
      state.dir = dir;
      state.tx = x;
      state.ty = y;
      cursorEl.dataset.dir = dir < 0 ? 'left' : 'right';
    }
  }

  function step(dt) {
    const targetScale = state.active ? (state.pressed ? 0.84 : 1) + state.pulseBoost : 0;
    state.pulseBoost = expLerp(state.pulseBoost, 0, 14, dt);
    state.scale = expLerp(state.scale, targetScale, state.active ? 16 : 20, dt);
    // Ring lags softly behind core & arrow for Cyera's elastic magnetic trailing feel.
    state.rx = expLerp(state.rx, state.tx, 9.5, dt);
    state.ry = expLerp(state.ry, state.ty, 9.5, dt);
    state.cx = expLerp(state.cx, state.tx, 22, dt);
    state.cy = expLerp(state.cy, state.ty, 22, dt);
    state.ax = expLerp(state.ax, state.tx + state.dir * state.pulseBoost * 24, 28, dt);
    state.ay = expLerp(state.ay, state.ty, 28, dt);

    const visible = state.scale > 0.015;
    cursorEl.style.visibility = visible ? 'visible' : 'hidden';
    cursorEl.style.opacity = visible ? Math.min(1, state.scale * 1.15).toFixed(3) : '0';
    if (visible) {
      const s = state.scale.toFixed(4);
      const rs = (0.72 + state.scale * 0.28).toFixed(4);
      ringWrap.style.transform = `translate3d(${state.rx.toFixed(1)}px, ${state.ry.toFixed(1)}px, 0) scale(${rs})`;
      coreWrap.style.transform = `translate3d(${state.cx.toFixed(1)}px, ${state.cy.toFixed(1)}px, 0) scale(${s})`;
      arrowWrap.style.transform = `translate3d(${state.ax.toFixed(1)}px, ${state.ay.toFixed(1)}px, 0) scale(${s})`;
    }
    return visible && (
      Math.abs(targetScale - state.scale) > 0.002 ||
      Math.hypot(state.tx - state.rx, state.ty - state.ry) > 0.4 ||
      state.pulseBoost > 0.005
    );
  }

  return {
    setHover,
    setPressed(v) { state.pressed = v; },
    pulse() { state.pulseBoost = 0.16; },
    step,
  };
}

export function createMissionWindows(root, groups) {
  renderWindows(root, groups);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = groups.length;
  const windows = [...root.querySelectorAll('.mission-window')].map((el) => ({
    el,
    vista: el.querySelector('.window-vista'),
    glare: el.querySelector('.window-glare'),
    art: el.querySelector('.window-constellation'),
    ui: el.querySelector('.window-ui'),
    openBtn: el.querySelector('.mission-open'),
  }));
  const dots = [...root.querySelectorAll('.mission-dots button')];
  const consoleEl = root.querySelector('.mission-console');
  const radarBlip = root.querySelector('.console-radar-blip');
  const cursor = createCursorController(document.querySelector('.cyera-cursor'));

  const state = {
    targetYaw: 0,
    yaw: 0,
    vel: 0,
    hoverDir: 0,
    dragYaw: 0,
    dragging: false,
    targetPX: 0,
    targetPY: 0,
    px: 0,
    py: 0,
    selected: 0,
    rafId: 0,
    lastTime: 0,
  };

  function syncSemanticSelection(index) {
    state.selected = ((index % count) + count) % count;
    windows.forEach((win, i) => {
      const pos = wrapSigned(i - state.selected, count);
      const active = i === state.selected;
      win.el.dataset.position = String(Math.round(pos));
      win.openBtn.tabIndex = active ? 0 : -1;
      win.openBtn.setAttribute('aria-hidden', String(!active));
      dots[i].setAttribute('aria-current', String(active));
    });
  }

  function renderCockpit() {
    const vw = window.innerWidth;
    const compact = vw <= 650;
    const stepPx = vw * (compact ? 0.84 : 0.62);
    const filmstrip = document.body.hasAttribute('data-filmstrip');
    const px = filmstrip ? 0 : state.px;
    const py = filmstrip ? 0 : state.py;
    const vel = filmstrip ? 0 : state.vel;

    for (let i = 0; i < count; i++) {
      const win = windows[i];
      const offset = wrapSigned(i - state.yaw, count);
      const absOff = Math.abs(offset);
      const clampedOff = Math.max(-1.05, Math.min(1.05, offset));
      const x = offset * stepPx - px * 28;
      const y = Math.min(1, absOff) * 12 - py * 12;
      const z = -Math.min(1, absOff) * 22;
      const rotY = clampedOff * -19.5 + px * 2.8 - vel * 2.2;
      const scaleY = 1 + Math.min(1, absOff) * 0.05;

      win.el.style.transform = `translate3d(calc(-50% + ${x.toFixed(2)}px), ${y.toFixed(2)}px, ${z.toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) scaleY(${scaleY.toFixed(4)})`;
      win.el.style.setProperty('--jamb-x', `${(clampedOff * -11).toFixed(1)}px`);

      // Recessed window-box depth parallax & diagonal cabin glass reflection sweep
      const vistaX = offset * -46 + px * -24 + vel * 14;
      const vistaY = py * -10;
      win.vista.style.transform = `translate3d(${vistaX.toFixed(1)}px, ${vistaY.toFixed(1)}px, 0)`;
      win.glare.style.transform = `translate3d(${(offset * -130 + px * -42 + vel * 20).toFixed(1)}px, 0, 0)`;
      if (win.art) {
        win.art.style.transform = `translate3d(${(offset * -28 + px * 18).toFixed(1)}px, ${(py * 10).toFixed(1)}px, 0)`;
      }
      // Keep titles & buttons visibly rotating in 3D inside side windows like Cyera
      const uiAlpha = Math.max(0.32, 1 - Math.max(0, absOff - 0.52) * 1.15);
      win.ui.style.setProperty('--ui-alpha', uiAlpha.toFixed(3));
    }

    if (consoleEl) {
      const cx = -px * 20 - vel * 16;
      const cy = -py * 8;
      const tilt = -vel * 0.6;
      consoleEl.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
    }
    if (radarBlip) {
      const angle = -Math.PI * 0.5 + Math.sin(state.yaw * ((Math.PI * 2) / count) - 0.45) * 0.46 + px * 0.14;
      const bx = 210 + Math.cos(angle) * 84;
      const by = 178 + Math.sin(angle) * 84;
      radarBlip.setAttribute('transform', `translate(${bx.toFixed(1)} ${by.toFixed(1)})`);
    }
  }

  function tick(now) {
    const dt = state.lastTime ? Math.min(0.05, (now - state.lastTime) * 0.001) : 0.016;
    state.lastTime = now;
    const goalYaw = state.targetYaw + (state.dragging ? state.dragYaw : state.hoverDir * HOVER_PEEK_YAW);
    const prevYaw = state.yaw;

    if (reduced()) {
      state.yaw = state.targetYaw;
      state.vel = 0;
      state.px = 0;
      state.py = 0;
    } else {
      state.yaw = state.dragging ? goalYaw : expLerp(state.yaw, goalYaw, YAW_DAMP, dt);
      const rawVel = Math.max(-3.0, Math.min(3.0, (state.yaw - prevYaw) / Math.max(0.008, dt)));
      state.vel = expLerp(state.vel, rawVel, 9.5, dt);
      state.px = expLerp(state.px, state.targetPX, PARALLAX_DAMP, dt);
      state.py = expLerp(state.py, state.targetPY, PARALLAX_DAMP, dt);
    }

    renderCockpit();
    const cursorBusy = cursor.step(dt);
    const motionBusy = !reduced() && (
      state.dragging ||
      Math.abs(goalYaw - state.yaw) > 0.0006 ||
      Math.abs(state.vel) > 0.006 ||
      Math.abs(state.targetPX - state.px) > 0.001 ||
      Math.abs(state.targetPY - state.py) > 0.001
    );

    if (motionBusy || cursorBusy) {
      state.rafId = requestAnimationFrame(tick);
    } else {
      state.rafId = 0;
      state.lastTime = 0;
    }
  }

  function wake() {
    if (reduced()) {
      state.yaw = state.targetYaw;
      state.vel = 0;
      renderCockpit();
      return;
    }
    if (!state.rafId) {
      state.lastTime = performance.now();
      state.rafId = requestAnimationFrame(tick);
    }
  }

  function step(direction) {
    state.targetYaw += direction;
    syncSemanticSelection(state.targetYaw);
    cursor.pulse();
    wake();
  }

  function select(index, snap = false) {
    const delta = Math.round(wrapSigned(index - state.selected, count));
    state.targetYaw += delta;
    if (snap || reduced()) {
      state.yaw = state.targetYaw;
      state.vel = 0;
    }
    syncSemanticSelection(state.targetYaw);
    wake();
  }

  function focus() { dots[state.selected].focus({ preventScroll: true }); }

  function bindInteractions() {
    let dragOrigin = null;
    let wheelLock = 0;

    root.querySelectorAll('.cockpit-pane').forEach((pane) => {
      const dir = Number(pane.dataset.paneDir);
      pane.addEventListener('pointerenter', (e) => {
        if (reduced() || window.innerWidth <= 900 || document.body.hasAttribute('data-filmstrip')) return;
        state.hoverDir = dir;
        cursor.setHover(true, dir, e.clientX, e.clientY);
        wake();
      });
      pane.addEventListener('pointermove', (e) => {
        if (reduced() || window.innerWidth <= 900 || document.body.hasAttribute('data-filmstrip')) return;
        state.hoverDir = dir;
        cursor.setHover(true, dir, e.clientX, e.clientY);
        wake();
      });
      pane.addEventListener('pointerleave', () => {
        if (state.hoverDir === dir) state.hoverDir = 0;
        cursor.setHover(false, dir, 0, 0);
        wake();
      });
      pane.addEventListener('pointerdown', () => { cursor.setPressed(true); wake(); });
      pane.addEventListener('click', () => step(dir));
    });

    dots.forEach((button, i) => button.addEventListener('click', () => select(i)));

    root.addEventListener('pointermove', (e) => {
      if (reduced() || window.innerWidth <= 900 || document.body.hasAttribute('data-filmstrip')) return;
      state.targetPX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      state.targetPY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      wake();
    }, { passive: true });

    root.addEventListener('pointerleave', () => {
      state.hoverDir = 0;
      state.targetPX = 0;
      state.targetPY = 0;
      cursor.setHover(false, 1, 0, 0);
      wake();
    });

    // Touch / pointer live 3D drag scrub
    root.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || e.target.closest('.mission-console, .mission-open, .cockpit-pane')) return;
      dragOrigin = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragOrigin || !e.isPrimary) return;
      const dx = e.clientX - dragOrigin.x;
      const dy = e.clientY - dragOrigin.y;
      if (!state.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) state.dragging = true;
      if (state.dragging) {
        state.dragYaw = -dx / Math.max(320, window.innerWidth * 0.58);
        wake();
      }
    }, { passive: true });
    window.addEventListener('pointerup', (e) => {
      cursor.setPressed(false);
      if (!dragOrigin || !e.isPrimary) return;
      const dx = e.clientX - dragOrigin.x;
      dragOrigin = null;
      state.dragging = false;
      state.dragYaw = 0;
      if (Math.abs(dx) >= DRAG_TRIGGER_PX) step(dx < 0 ? 1 : -1);
      else wake();
    });
    window.addEventListener('pointercancel', () => {
      cursor.setPressed(false);
      dragOrigin = null;
      state.dragging = false;
      state.dragYaw = 0;
      wake();
    });

    root.addEventListener('wheel', (e) => {
      if (document.body.hasAttribute('data-filmstrip')) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 18) return;
      e.preventDefault();
      const now = performance.now();
      if (now - wheelLock < WHEEL_COOLDOWN_MS) return;
      wheelLock = now;
      step(delta > 0 ? 1 : -1);
    }, { passive: false });

    root.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? -1 : 1);
      focus();
    });

    window.addEventListener('resize', () => renderCockpit());
  }

  bindInteractions();
  syncSemanticSelection(0);
  renderCockpit();

  return {
    focus,
    restore(id) {
      const i = groups.findIndex((group) => group.id === id);
      if (i >= 0) select(i, true);
    },
  };
}

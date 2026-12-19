/* ============================================================
   KopiSpace Ambient Particles — 金色微尘 · 暖光余烬 · 鼠标光晕
   独立负责背景画布；开关状态只读 <html> 上的 data-motion-* 属性
   （由 ambient-and-ui.js 维护），两模块之间不直接互相调用。
   ============================================================ */

(function initAmbientParticles() {
  const canvas = document.getElementById('goldDustCanvas');
  if (!(canvas instanceof HTMLCanvasElement)) { return; }
  const ctx = canvas.getContext('2d');
  if (!ctx) { return; }

  const AREA_PER_DUST = 21000;
  const AREA_PER_EMBER = 150000;
  const MAX_DUST = 90;
  const MAX_EMBER = 12;
  const MAX_PIXEL_RATIO = 2;
  const SPRITE_SIZE = 64;
  const POINTER_EASE = 0.08;
  const REPEL_RADIUS = 130;
  const REPEL_FORCE = 0.9;
  const PARALLAX_PX = 18;
  const CURSOR_GLOW_RADIUS = 280;
  const BOKEH_DEPTH = 0.9;
  const THEME_STYLE = Object.freeze({
    dark: { rgb: '216, 174, 96', ember: '242, 196, 120', alpha: 1, glow: 0.11 },
    light: { rgb: '156, 109, 30', ember: '196, 132, 40', alpha: 0.7, glow: 0.08 }
  });

  const rootEl = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');
  const pointer = { x: -9999, y: -9999, sx: -9999, sy: -9999, active: false };
  const field = { width: 0, height: 0, dust: [], embers: [], sprites: null, style: THEME_STYLE.dark };

  function buildGlowSprite(rgb) {
    const sprite = document.createElement('canvas');
    sprite.width = SPRITE_SIZE;
    sprite.height = SPRITE_SIZE;
    const sctx = sprite.getContext('2d');
    const half = SPRITE_SIZE / 2;
    const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(' + rgb + ', 1)');
    grad.addColorStop(0.18, 'rgba(' + rgb + ', 0.75)');
    grad.addColorStop(0.45, 'rgba(' + rgb + ', 0.16)');
    grad.addColorStop(1, 'rgba(' + rgb + ', 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    return sprite;
  }

  function refreshThemeStyle() {
    const theme = rootEl.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    field.style = THEME_STYLE[theme];
    field.sprites = { dust: buildGlowSprite(field.style.rgb), ember: buildGlowSprite(field.style.ember) };
  }

  function spawnDust(randomY) {
    const depth = Math.random();
    const isBokeh = depth > BOKEH_DEPTH;
    return {
      x: Math.random() * field.width,
      y: randomY ? Math.random() * field.height : -12,
      depth: depth,
      size: isBokeh ? 18 + Math.random() * 16 : 3 + depth * 8,
      vy: 0.12 + depth * 0.42,
      sway: 0.25 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      twinkle: 0.6 + Math.random() * 1.6,
      alpha: isBokeh ? 0.16 + Math.random() * 0.12 : 0.3 + depth * 0.55,
      ox: 0,
      oy: 0
    };
  }

  function spawnEmber(randomY) {
    return {
      x: Math.random() * field.width,
      y: randomY ? Math.random() * field.height : field.height + 20,
      size: 10 + Math.random() * 14,
      vy: -(0.18 + Math.random() * 0.32),
      sway: 0.4 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2,
      life: Math.random(),
      alpha: 0.35 + Math.random() * 0.35
    };
  }

  function resizeField() {
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    field.width = window.innerWidth;
    field.height = window.innerHeight;
    canvas.width = Math.round(field.width * ratio);
    canvas.height = Math.round(field.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const area = field.width * field.height;
    const dustCount = Math.min(MAX_DUST, Math.round(area / AREA_PER_DUST));
    const emberCount = Math.min(MAX_EMBER, Math.max(3, Math.round(area / AREA_PER_EMBER)));
    field.dust = Array.from({ length: dustCount }, function makeDust() { return spawnDust(true); });
    field.embers = Array.from({ length: emberCount }, function makeEmber() { return spawnEmber(true); });
  }

  function applyPointerRepel(pt) {
    if (!pointer.active) { pt.ox *= 0.94; pt.oy *= 0.94; return; }
    const dx = pt.x + pt.ox - pointer.sx;
    const dy = pt.y + pt.oy - pointer.sy;
    const dist = Math.hypot(dx, dy);
    if (dist < REPEL_RADIUS && dist > 0.1) {
      const push = (1 - dist / REPEL_RADIUS) * REPEL_FORCE * (0.4 + pt.depth);
      pt.ox += (dx / dist) * push;
      pt.oy += (dy / dist) * push;
    }
    pt.ox *= 0.94;
    pt.oy *= 0.94;
  }

  function drawDust(pt, time, parallax) {
    pt.y += pt.vy;
    pt.x += Math.sin(time * 0.0006 * pt.sway + pt.phase) * 0.18;
    if (pt.y > field.height + 12) { Object.assign(pt, spawnDust(false)); }
    if (pt.x < -12) { pt.x = field.width + 12; }
    if (pt.x > field.width + 12) { pt.x = -12; }
    applyPointerRepel(pt);
    const flicker = 0.55 + 0.45 * Math.sin(time * 0.0012 * pt.twinkle + pt.phase);
    ctx.globalAlpha = pt.alpha * flicker * field.style.alpha;
    const px = pt.x + pt.ox + parallax.x * pt.depth;
    const py = pt.y + pt.oy + parallax.y * pt.depth;
    ctx.drawImage(field.sprites.dust, px - pt.size / 2, py - pt.size / 2, pt.size, pt.size);
  }

  function drawEmber(pt, time) {
    pt.y += pt.vy;
    pt.x += Math.sin(time * 0.0005 * pt.sway + pt.phase) * 0.35;
    pt.life += 0.0016;
    if (pt.y < -30 || pt.life > 1) { Object.assign(pt, spawnEmber(false), { life: 0 }); }
    const fade = Math.sin(Math.min(1, pt.life) * Math.PI);
    ctx.globalAlpha = pt.alpha * fade * field.style.alpha;
    ctx.drawImage(field.sprites.ember, pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }

  function drawCursorGlow() {
    if (!pointer.active) { return; }
    const grad = ctx.createRadialGradient(pointer.sx, pointer.sy, 0, pointer.sx, pointer.sy, CURSOR_GLOW_RADIUS);
    grad.addColorStop(0, 'rgba(' + field.style.rgb + ', ' + field.style.glow + ')');
    grad.addColorStop(1, 'rgba(' + field.style.rgb + ', 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.fillRect(pointer.sx - CURSOR_GLOW_RADIUS, pointer.sy - CURSOR_GLOW_RADIUS, CURSOR_GLOW_RADIUS * 2, CURSOR_GLOW_RADIUS * 2);
  }

  function isMotionEnabled() {
    return rootEl.getAttribute('data-motion-particles') !== 'off' &&
      rootEl.getAttribute('data-motion-all') !== 'off' &&
      !reducedMotion.matches;
  }

  function paintFrame(time) {
    pointer.sx += (pointer.x - pointer.sx) * POINTER_EASE;
    pointer.sy += (pointer.y - pointer.sy) * POINTER_EASE;
    const parallax = pointer.active
      ? { x: (pointer.sx / field.width - 0.5) * -PARALLAX_PX, y: (pointer.sy / field.height - 0.5) * -PARALLAX_PX }
      : { x: 0, y: 0 };
    ctx.clearRect(0, 0, field.width, field.height);
    drawCursorGlow();
    field.embers.forEach(function eachEmber(pt) { drawEmber(pt, time); });
    field.dust.forEach(function eachDust(pt) { drawDust(pt, time, parallax); });
    ctx.globalAlpha = 1;
  }

  function loopFrame(time) {
    if (isMotionEnabled()) { paintFrame(time); }
    window.requestAnimationFrame(loopFrame);
  }

  function trackPointer(event) {
    if (!finePointer.matches) { return; }
    if (!pointer.active) { pointer.sx = event.clientX; pointer.sy = event.clientY; }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
  }

  refreshThemeStyle();
  resizeField();
  paintFrame(0);
  window.addEventListener('resize', resizeField);
  window.addEventListener('pointermove', trackPointer, { passive: true });
  document.addEventListener('pointerleave', function releasePointer() { pointer.active = false; });
  new MutationObserver(refreshThemeStyle).observe(rootEl, { attributes: true, attributeFilter: ['data-theme'] });
  window.requestAnimationFrame(loopFrame);
})();

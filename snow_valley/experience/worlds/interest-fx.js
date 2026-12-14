import { createCosmicReveal, createGoldenReveal, stepAndDrawReveal } from './interest-reveal-fx.js';

const RAINBOW_BANDS = [
  { color: '#ff4f78', glow: 'rgba(255, 79, 120, 0.26)' },
  { color: '#ff9640', glow: 'rgba(255, 150, 64, 0.26)' },
  { color: '#ffe166', glow: 'rgba(255, 225, 102, 0.26)' },
  { color: '#45f0c2', glow: 'rgba(69, 240, 194, 0.26)' },
  { color: '#49d2ff', glow: 'rgba(73, 210, 255, 0.26)' },
  { color: '#7898ff', glow: 'rgba(120, 152, 255, 0.26)' },
  { color: '#c87cff', glow: 'rgba(200, 124, 255, 0.26)' },
];

const CONFETTI_COLORS = [
  '#ff5e82', '#ffa24c', '#ffe474', '#52f2c8', '#52d4ff',
  '#84a6ff', '#d08aff', '#ffffff', '#f8d284',
];

function resizeCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(window.innerWidth * dpr));
  const h = Math.max(1, Math.round(window.innerHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { dpr, width: window.innerWidth, height: window.innerHeight };
}

function drawStar(ctx, size) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? size : size * 0.3;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

export function createTearFx(canvas) {
  const ctx = canvas.getContext('2d');
  const particles = [];
  const canopies = [];
  const rings = [];
  const reveals = [];
  let rafId = 0;
  let lastTime = 0;

  function ensureLoop() {
    if (rafId || !ctx) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function emitRipSparks({ clientX, clientY, direction = 'ltr', progress = 0.5 }) {
    if (!ctx) return;
    const sign = direction === 'rtl' ? -1 : 1;
    const count = 6 + Math.round(progress * 7);
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.6;
      const speed = 90 + Math.random() * 240 + progress * 120;
      const angle = -Math.PI * 0.52 + sign * 0.38 + spread;
      particles.push({
        kind: i % 3 === 0 ? 'star' : 'spark',
        x: clientX + (Math.random() - 0.5) * 12,
        y: clientY + (Math.random() - 0.5) * 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        gravity: 340,
        drag: 0.96,
        flutter: 0,
        size: 3 + Math.random() * 4.2,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        flip: Math.random() * Math.PI * 2,
        vflip: 7 + Math.random() * 9,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        life: 0,
        maxLife: 0.38 + Math.random() * 0.36,
      });
    }
    ensureLoop();
  }

  function spawnConfettiBurst(originX, originY, width, height) {
    const scaleX = Math.max(0.9, width / 1200);
    const scaleY = Math.max(0.85, height / 860);
    const total = 220;

    for (let i = 0; i < total; i++) {
      const mod = i % 10;
      const kind = mod === 0 || mod === 5 ? 'star' : mod === 9 ? 'streamer' : 'confetti';
      const norm = i / (total - 1);
      // Wide full-2/3 canopy distribution: some shoot far left/right across all 5 cards, some arch high & rain down
      const isWideOuter = i % 2 === 0;
      const angle = isWideOuter
        ? -Math.PI * 1.04 + norm * Math.PI * 1.08 + (Math.random() - 0.5) * 0.24
        : -Math.PI * 0.92 + norm * Math.PI * 0.84 + (Math.random() - 0.5) * 0.26;
      const speed = isWideOuter
        ? (540 + Math.random() * 980) * scaleX
        : (280 + Math.random() * 620) * scaleX;
      // Seed across a generous horizontal spread along the emerging wings so 2/3 of viewport fills immediately
      const wingSeed = isWideOuter ? (norm - 0.5) * width * 0.48 : (Math.random() - 0.5) * width * 0.16;
      const ySeed = isWideOuter ? -Math.abs(norm - 0.5) * height * 0.26 + (Math.random() - 0.5) * 70 : (Math.random() - 0.5) * 34;

      particles.push({
        kind,
        x: originX + wingSeed,
        y: originY + ySeed,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.85 - (60 + Math.random() * 140) * scaleY,
        gravity: kind === 'star' ? 145 : kind === 'streamer' ? 210 : 285,
        drag: isWideOuter ? 0.942 : 0.958,
        flutter: (Math.random() - 0.5) * 68,
        size: kind === 'star'
          ? 5.5 + Math.random() * 8
          : kind === 'streamer'
            ? 15 + Math.random() * 16
            : 8 + Math.random() * 10,
        aspect: 0.42 + Math.random() * 0.48,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        flip: Math.random() * Math.PI * 2,
        vflip: 6 + Math.random() * 11,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 0,
        maxLife: 1.35 + Math.random() * 1.25,
      });
    }
  }

  function triggerTearBurst({ originClientX, originClientY, direction = 'ltr' }) {
    if (!ctx) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const primarySign = direction === 'rtl' ? 1 : -1;

    canopies.push({
      x: originClientX,
      y: originClientY,
      primarySign,
      life: 0,
      maxLife: 1.32,
    });

    rings.push({
      x: originClientX,
      y: originClientY,
      life: 0,
      maxLife: 0.65,
      maxRadius: Math.max(width, height) * 0.62,
    });

    spawnConfettiBurst(originClientX, originClientY, width, height);
    ensureLoop();
  }

  function triggerCosmicReveal({ originClientX, originClientY }) {
    if (!ctx) return;
    reveals.push(createCosmicReveal({
      originX: originClientX,
      originY: originClientY,
      width: window.innerWidth,
      height: window.innerHeight,
    }));
    ensureLoop();
  }

  function triggerGoldenReveal({ originClientX, originClientY }) {
    if (!ctx) return;
    reveals.push(createGoldenReveal({
      originX: originClientX,
      originY: originClientY,
      width: window.innerWidth,
      height: window.innerHeight,
    }));
    ensureLoop();
  }

  function sampleWingSpine({ x, y, sign, reachX, reachY, archLift, t, p }) {
    const px = x + sign * reachX * Math.pow(t, 0.88);
    const wave = Math.sin(t * 6.4 - p * 8.0) * (12 + t * 38);
    const arch = Math.sin(t * Math.PI) * archLift;
    const py = y - reachY * Math.pow(t, 0.66) - arch + wave;
    return { px, py };
  }

  // Draws a tapered silk rainbow canopy spanning ~70%+ width x 60%+ height with zero blunt round caps
  function drawSilkWing({ canopy, sign, reachX, reachY, archLift, alphaScale, height, p, grow, fade }) {
    if (grow <= 0.02) return;
    const steps = 26;
    const numBands = RAINBOW_BANDS.length;
    const maxTotalHalf = Math.min(height * 0.25, 225);
    const pts = [];

    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const t = u * grow;
      const curr = sampleWingSpine({ x: canopy.x, y: canopy.y, sign, reachX, reachY, archLift, t, p });
      const next = sampleWingSpine({ x: canopy.x, y: canopy.y, sign, reachX, reachY, archLift, t: t + 0.015, p });
      const dx = next.px - curr.px;
      const dy = next.py - curr.py;
      const len = Math.hypot(dx, dy) || 1;
      // Normal pointing roughly downward/outward perpendicular to spine
      let nx = -dy / len;
      let ny = dx / len;
      if (ny < 0) { nx = -nx; ny = -ny; }
      // Taper cleanly from narrow pinch at origin (0.06) to wide dramatic canopy across screen
      const envelope = 0.06 + Math.pow(t, 0.72) * 1.15;
      pts.push({ px: curr.px, py: curr.py, nx, ny, half: maxTotalHalf * envelope });
    }

    // Soft additive under-glow spanning the whole silk wing
    ctx.globalCompositeOperation = 'lighter';
    for (let b = 0; b < numBands; b++) {
      const f0 = (b / numBands) * 2 - 1 - 0.12;
      const f1 = ((b + 1) / numBands) * 2 - 1 + 0.12;
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const pt = pts[s];
        const vx = pt.px + pt.nx * pt.half * f0;
        const vy = pt.py + pt.ny * pt.half * f0;
        if (s === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      for (let s = steps; s >= 0; s--) {
        const pt = pts[s];
        ctx.lineTo(pt.px + pt.nx * pt.half * f1, pt.py + pt.ny * pt.half * f1);
      }
      ctx.closePath();
      ctx.fillStyle = RAINBOW_BANDS[b].glow;
      ctx.globalAlpha = fade * 0.42 * alphaScale;
      ctx.fill();
    }

    // Crisp separated 7-band rainbow silk polygons
    ctx.globalCompositeOperation = 'source-over';
    for (let b = 0; b < numBands; b++) {
      const f0 = (b / numBands) * 2 - 1;
      const f1 = ((b + 1) / numBands) * 2 - 1;
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const pt = pts[s];
        const vx = pt.px + pt.nx * pt.half * f0;
        const vy = pt.py + pt.ny * pt.half * f0;
        if (s === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      for (let s = steps; s >= 0; s--) {
        const pt = pts[s];
        ctx.lineTo(pt.px + pt.nx * pt.half * f1, pt.py + pt.ny * pt.half * f1);
      }
      ctx.closePath();
      ctx.fillStyle = RAINBOW_BANDS[b].color;
      ctx.globalAlpha = fade * 0.8 * alphaScale;
      ctx.fill();
    }
  }

  function drawCanopy(canopy, width, height) {
    const p = canopy.life / canopy.maxLife;
    const grow = Math.min(1, p / 0.24);
    const fade = p < 0.46 ? 1 : Math.max(0, 1 - (p - 0.46) / 0.54);

    ctx.save();

    // Expansive room-filling prismatic light bloom covering 2/3+ of viewport
    const washAlpha = Math.max(0, 1 - p / 0.54);
    if (washAlpha > 0) {
      ctx.globalCompositeOperation = 'lighter';
      const washR = Math.max(width, height) * (0.46 + grow * 0.36);
      const grad = ctx.createRadialGradient(canopy.x, canopy.y, 10, canopy.x, canopy.y, washR);
      grad.addColorStop(0, `rgba(255, 252, 232, ${washAlpha * 0.52})`);
      grad.addColorStop(0.26, `rgba(110, 242, 230, ${washAlpha * 0.3})`);
      grad.addColorStop(0.56, `rgba(184, 132, 255, ${washAlpha * 0.18})`);
      grad.addColorStop(0.84, `rgba(255, 160, 110, ${washAlpha * 0.09})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(canopy.x, canopy.y, washR, 0, Math.PI * 2);
      ctx.fill();
    }

    drawSilkWing({
      canopy,
      sign: canopy.primarySign,
      reachX: width * 0.66,
      reachY: height * 0.36,
      archLift: height * 0.16,
      alphaScale: 1,
      height,
      p,
      grow,
      fade,
    });
    drawSilkWing({
      canopy,
      sign: -canopy.primarySign,
      reachX: width * 0.62,
      reachY: height * 0.33,
      archLift: height * 0.14,
      alphaScale: 0.9,
      height,
      p,
      grow: Math.min(1, Math.max(0, (p - 0.025) / 0.25)),
      fade,
    });

    ctx.restore();
  }

  function drawRing(ring) {
    const p = ring.life / ring.maxLife;
    const ease = 1 - Math.pow(1 - p, 3);
    const radius = 38 + ring.maxRadius * ease;
    const alpha = Math.max(0, 1 - p);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 224, 152, ${alpha * 0.14})`;
    ctx.lineWidth = 14 * alpha + 2;
    ctx.stroke();

    ctx.strokeStyle = `rgba(196, 248, 244, ${alpha * 0.32})`;
    ctx.lineWidth = 2.2 * alpha + 0.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawParticle(pt) {
    const p = pt.life / pt.maxLife;
    const alpha = p < 0.08 ? p / 0.08 : Math.max(0, 1 - (p - 0.08) / 0.92);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.fillStyle = pt.color;

    if (pt.kind === 'star') {
      const sz = pt.size * (0.72 + Math.sin(pt.flip) * 0.28);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.36;
      drawStar(ctx, sz * 1.75);
      ctx.globalAlpha = alpha;
      drawStar(ctx, sz);
    } else if (pt.kind === 'spark') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.36;
      ctx.fillRect(-pt.size * 1.4, -pt.size * 0.65, pt.size * 2.8, pt.size * 1.3);
      ctx.globalAlpha = alpha;
      ctx.fillRect(-pt.size * 0.9, -pt.size * 0.32, pt.size * 1.8, pt.size * 0.64);
    } else if (pt.kind === 'streamer') {
      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const half = pt.size * 0.5;
      const bend = Math.sin(pt.flip) * 6.5;
      ctx.moveTo(-half, 0);
      ctx.quadraticCurveTo(0, bend, half, 0);
      ctx.stroke();
    } else {
      ctx.globalAlpha = alpha * 0.96;
      const scaleY = Math.max(0.22, Math.abs(Math.cos(pt.flip)));
      ctx.scale(1, scaleY);
      ctx.fillRect(-pt.size * 0.5, -pt.size * pt.aspect * 0.5, pt.size, pt.size * pt.aspect);
    }
    ctx.restore();
  }

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const { dpr, width, height } = resizeCanvas(canvas);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (let i = canopies.length - 1; i >= 0; i--) {
      canopies[i].life += dt;
      if (canopies[i].life >= canopies[i].maxLife) canopies.splice(i, 1);
      else drawCanopy(canopies[i], width, height);
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].life += dt;
      if (rings[i].life >= rings[i].maxLife) rings.splice(i, 1);
      else drawRing(rings[i]);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) { particles.splice(i, 1); continue; }
      const decay = Math.pow(pt.drag, dt * 60);
      pt.vx *= decay;
      pt.vy = pt.vy * decay + pt.gravity * dt;
      pt.x += (pt.vx + Math.sin(pt.flip) * pt.flutter) * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      pt.flip += pt.vflip * dt;
      drawParticle(pt);
    }

    for (let i = reveals.length - 1; i >= 0; i--) {
      if (!stepAndDrawReveal(ctx, reveals[i], dt, width, height)) reveals.splice(i, 1);
    }

    if (particles.length || canopies.length || rings.length || reveals.length) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
    }
  }

  function clear() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    particles.length = 0;
    canopies.length = 0;
    rings.length = 0;
    reveals.length = 0;
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  return { emitRipSparks, triggerTearBurst, triggerCosmicReveal, triggerGoldenReveal, clear };
}

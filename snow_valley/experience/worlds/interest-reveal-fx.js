// Dedicated Canvas 2D reveal VFX renderers for Legendary Cosmic Tree (gravitational
// starry devour -> supernova aurora burst) and Rare Golden Tree (full-page golden
// god-rays, radiant page wash, and tumbling gold-leaf particles).

const COSMIC_COLORS = ['#ffffff', '#82f8ee', '#66c4ff', '#a894ff', '#e492ff', '#ffe6a8'];
const GOLDEN_COLORS = ['#fff9dc', '#ffe38a', '#ffc84a', '#f2a830', '#ffd872', '#ffffff'];

let seedCounter = 0x51a7c3d1;
function createRng() {
  let s = ((Math.floor(performance.now() * 1000) ^ (seedCounter += 0x9e3779b9)) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawStarPolygon(ctx, radius, points = 4) {
  ctx.beginPath();
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.26;
    const a = (i * Math.PI) / points;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function buildCosmicSuckStreams(count, maxR, rand) {
  return Array.from({ length: count }, (_, i) => ({
    angle: rand() * Math.PI * 2,
    startR: maxR * (0.2 + Math.pow(rand(), 0.72) * 0.98),
    spin: 1.8 + rand() * 3.1,
    delay: rand() * 0.28,
    width: 0.9 + rand() * 2.5,
    tail: 0.08 + rand() * 0.18,
    color: COSMIC_COLORS[i % COSMIC_COLORS.length],
  }));
}

function buildSkyStars(count, width, height, rand) {
  return Array.from({ length: count }, (_, i) => ({
    x: rand() * width,
    y: rand() * height,
    size: 1.1 + Math.pow(rand(), 2.2) * 4.4,
    phase: rand() * Math.PI * 2,
    speed: 4 + rand() * 7,
    cross: i % 5 === 0,
    color: COSMIC_COLORS[i % COSMIC_COLORS.length],
  }));
}

function buildCosmicBurstParticles(count, originX, originY, scale, rand) {
  return Array.from({ length: count }, (_, i) => {
    const mod = i % 10;
    const kind = mod < 3 ? 'comet' : mod < 7 ? 'star' : mod < 9 ? 'spark' : 'bokeh';
    const angle = rand() * Math.PI * 2;
    const spreadPow = Math.pow(rand(), 0.65);
    const speed = kind === 'comet'
      ? (420 + spreadPow * 1240) * scale
      : kind === 'bokeh'
        ? (70 + spreadPow * 460) * scale
        : (140 + spreadPow * 880) * scale;
    return {
      kind,
      x: originX + (rand() - 0.5) * 44,
      y: originY + (rand() - 0.5) * 56,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      drag: kind === 'comet' ? 0.946 : kind === 'bokeh' ? 0.968 : 0.955,
      swirl: (i % 2 === 0 ? 1 : -1) * (0.35 + rand() * 1.1),
      size: kind === 'bokeh'
        ? 12 + rand() * 24
        : kind === 'star'
          ? 2.8 + Math.pow(rand(), 1.3) * 8.5
          : 1.8 + rand() * 4.2,
      rot: rand() * Math.PI * 2,
      vrot: (rand() - 0.5) * 6.5,
      twinkle: rand() * Math.PI * 2,
      color: COSMIC_COLORS[Math.floor(rand() * COSMIC_COLORS.length)],
      life: 0,
      maxLife: kind === 'comet' ? 0.65 + rand() * 0.55 : 1.1 + rand() * 1.35,
    };
  });
}

export function createCosmicReveal({ originX, originY, width, height }) {
  const rand = createRng();
  const maxR = Math.hypot(Math.max(originX, width - originX), Math.max(originY, height - originY));
  const scale = Math.max(0.88, Math.min(1.28, width / 1280));
  return {
    kind: 'cosmic',
    x: originX,
    y: originY,
    maxR,
    life: 0,
    devourEnd: 0.44,
    maxLife: 2.85,
    burstSpawned: false,
    rand,
    streams: buildCosmicSuckStreams(146, maxR, rand),
    skyStars: buildSkyStars(115, width, height, rand),
    particles: [],
    scale,
  };
}

function drawSkyStarfield(ctx, fx, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const st of fx.skyStars) {
    const twinkle = 0.38 + 0.62 * Math.sin(fx.life * st.speed + st.phase);
    ctx.fillStyle = st.color;
    ctx.globalAlpha = alpha * twinkle * 0.85;
    if (st.cross) {
      ctx.save();
      ctx.translate(st.x, st.y);
      drawStarPolygon(ctx, st.size * 1.25, 4);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.size * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCosmicDevour(ctx, fx, width, height) {
  const p = Math.min(1, fx.life / fx.devourEnd);
  const ease = p * p * (3 - 2 * p);

  ctx.save();
  // Deep cosmic engulfing void expanding to swallow the cabin
  const veilAlpha = Math.min(0.84, p * 1.15);
  const voidGrad = ctx.createRadialGradient(fx.x, fx.y, 18, fx.x, fx.y, fx.maxR * 1.08);
  voidGrad.addColorStop(0, `rgba(4, 6, 18, ${veilAlpha * 0.62})`);
  voidGrad.addColorStop(0.26, `rgba(12, 10, 42, ${veilAlpha * 0.82})`);
  voidGrad.addColorStop(1, `rgba(2, 3, 12, ${veilAlpha * 0.94})`);
  ctx.fillStyle = voidGrad;
  ctx.fillRect(0, 0, width, height);

  drawSkyStarfield(ctx, fx, ease * 0.72);

  // Swirling galaxy nebula arms pulling inward toward the card
  ctx.globalCompositeOperation = 'lighter';
  for (let arm = 0; arm < 3; arm++) {
    const baseAngle = arm * ((Math.PI * 2) / 3) + ease * 2.2;
    const armR = (280 - ease * 130) * fx.scale;
    const ax = fx.x + Math.cos(baseAngle) * armR * 0.55;
    const ay = fx.y + Math.sin(baseAngle) * armR * 0.42;
    const neb = ctx.createRadialGradient(ax, ay, 8, ax, ay, armR * 1.15);
    const tint = arm === 0 ? '96, 242, 236' : arm === 1 ? '176, 124, 255' : '92, 152, 255';
    neb.addColorStop(0, `rgba(${tint}, ${0.22 * ease})`);
    neb.addColorStop(0.55, `rgba(${tint}, ${0.08 * ease})`);
    neb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = neb;
    ctx.beginPath();
    ctx.arc(ax, ay, armR * 1.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Organic scattered gravitational starlight filaments sucked inward along logarithmic spirals
  for (const s of fx.streams) {
    const sp = Math.max(0, Math.min(1, (p - s.delay) / Math.max(0.15, 1 - s.delay)));
    if (sp <= 0 || sp >= 1) continue;
    const headFrac = Math.pow(1 - sp, 1.9);
    const midFrac = Math.min(1, headFrac + s.tail * 0.48 * (0.4 + sp));
    const tailFrac = Math.min(1, headFrac + s.tail * (0.45 + sp * 0.95));
    const headAngle = s.angle + sp * s.spin;
    const midAngle = s.angle + Math.max(0, sp - 0.08) * s.spin;
    const tailAngle = s.angle + Math.max(0, sp - 0.16) * s.spin;
    const hx = fx.x + Math.cos(headAngle) * s.startR * headFrac;
    const hy = fx.y + Math.sin(headAngle) * s.startR * headFrac;
    const mx = fx.x + Math.cos(midAngle) * s.startR * midFrac;
    const my = fx.y + Math.sin(midAngle) * s.startR * midFrac;
    const tx = fx.x + Math.cos(tailAngle) * s.startR * tailFrac;
    const ty = fx.y + Math.sin(tailAngle) * s.startR * tailFrac;

    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width * (0.5 + sp * 0.8);
    ctx.lineCap = 'round';
    ctx.globalAlpha = Math.sin(sp * Math.PI) * 0.88;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(mx, my, hx, hy);
    ctx.stroke();
  }

  // Event-horizon dark singularity core + blazing cyan-violet accretion rim
  const horizonR = Math.max(22, 138 * (1 - ease * 0.78));
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.72 * ease;
  const hole = ctx.createRadialGradient(fx.x, fx.y, 0, fx.x, fx.y, horizonR);
  hole.addColorStop(0, '#02030a');
  hole.addColorStop(0.74, 'rgba(6, 8, 26, 0.9)');
  hole.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = hole;
  ctx.beginPath();
  ctx.arc(fx.x, fx.y, horizonR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = '#9ef8ff';
  ctx.lineWidth = 2.2 + ease * 4.2;
  ctx.globalAlpha = 0.26 + ease * 0.68;
  ctx.beginPath();
  ctx.arc(fx.x, fx.y, horizonR * 1.06, 0, Math.PI * 2);
  ctx.stroke();

  const coreR = 26 + ease * 104;
  const core = ctx.createRadialGradient(fx.x, fx.y, 0, fx.x, fx.y, coreR);
  core.addColorStop(0, `rgba(255, 255, 255, ${0.18 + ease * 0.76})`);
  core.addColorStop(0.4, `rgba(124, 244, 255, ${0.14 + ease * 0.48})`);
  core.addColorStop(0.75, `rgba(182, 126, 255, ${0.08 + ease * 0.34})`);
  core.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(fx.x, fx.y, coreR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCosmicSupernova(ctx, fx, dt) {
  const bt = fx.life - fx.devourEnd;
  const flash = Math.max(0, 1 - bt / 0.56);
  const waveP = Math.min(1, bt / 0.96);
  const easeWave = 1 - Math.pow(1 - waveP, 3);
  const skyFade = bt < 0.85 ? 1 : Math.max(0, 1 - (bt - 0.85) / 1.35);

  drawSkyStarfield(ctx, fx, skyFade * 0.92);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Supernova aurora bloom + billowing nebula glow
  if (flash > 0) {
    const r = fx.maxR * (0.3 + (1 - flash) * 0.76);
    const bloom = ctx.createRadialGradient(fx.x, fx.y, 12, fx.x, fx.y, r);
    bloom.addColorStop(0, `rgba(255, 255, 255, ${flash * 0.62})`);
    bloom.addColorStop(0.24, `rgba(124, 246, 238, ${flash * 0.46})`);
    bloom.addColorStop(0.54, `rgba(170, 128, 255, ${flash * 0.28})`);
    bloom.addColorStop(0.84, `rgba(82, 124, 255, ${flash * 0.14})`);
    bloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dual expanding shockwaves + tilted 3D planetary orbital ring
  if (waveP < 1) {
    const wa = Math.max(0, 1 - waveP);
    ctx.strokeStyle = `rgba(144, 248, 255, ${wa * 0.62})`;
    ctx.lineWidth = 3.2 * wa + 0.8;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, 38 + fx.maxR * 0.95 * easeWave, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(208, 146, 255, ${wa * 0.34})`;
    ctx.lineWidth = 20 * wa + 2;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, 26 + fx.maxR * 0.7 * easeWave, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(fx.x, fx.y);
    ctx.rotate(-0.34 + waveP * 0.48);
    ctx.scale(1, 0.32);
    ctx.strokeStyle = `rgba(240, 236, 255, ${wa * 0.68})`;
    ctx.lineWidth = 3.5 * wa + 1;
    ctx.beginPath();
    ctx.arc(0, 0, 118 + 290 * easeWave, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Multi-layered organic cosmic burst particles (comets, twinkling stars, sparks, bokeh)
  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const pt = fx.particles[i];
    pt.life += dt;
    if (pt.life >= pt.maxLife) { fx.particles.splice(i, 1); continue; }
    const decay = Math.pow(pt.drag, dt * 60);
    const prevX = pt.x;
    const prevY = pt.y;
    const dx = pt.x - fx.x;
    const dy = pt.y - fx.y;
    const dist = Math.hypot(dx, dy) || 1;
    pt.vx = pt.vx * decay + (-dy / dist) * pt.swirl * 54 * dt;
    pt.vy = pt.vy * decay + (dx / dist) * pt.swirl * 54 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.rot += pt.vrot * dt;
    pt.twinkle += dt * 11;

    const p = pt.life / pt.maxLife;
    const alpha = p < 0.08 ? p / 0.08 : Math.max(0, 1 - (p - 0.08) / 0.92);
    if (pt.kind === 'comet') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = pt.size * (1 - p * 0.45);
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha * 0.92;
      ctx.beginPath();
      ctx.moveTo(prevX - pt.vx * 0.036, prevY - pt.vy * 0.036);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    } else if (pt.kind === 'bokeh') {
      const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, pt.size);
      grad.addColorStop(0, pt.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = alpha * 0.28;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const glint = 0.6 + 0.4 * Math.sin(pt.twinkle);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = alpha * glint;
      drawStarPolygon(ctx, pt.size * (0.8 + glint * 0.28), pt.kind === 'star' ? 4 : 6);
      ctx.restore();
    }
  }
  ctx.restore();
}

export function createGoldenReveal({ originX, originY, width, height }) {
  const rand = createRng();
  const maxR = Math.hypot(Math.max(originX, width - originX), Math.max(originY, height - originY));
  const scale = Math.max(0.88, Math.min(1.26, width / 1280));
  const rays = Array.from({ length: 14 }, (_, i) => ({
    angle: (i / 14) * Math.PI * 2 + (rand() - 0.5) * 0.14,
    spread: 0.052 + (i % 3) * 0.026,
    reach: maxR * (0.85 + (i % 4) * 0.12),
    spin: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 3) * 0.05),
    phase: i * 0.9,
  }));
  const particles = Array.from({ length: 148 }, (_, i) => {
    const mod = i % 9;
    const kind = mod < 5 ? 'leaf' : mod < 8 ? 'star' : 'ember';
    const angle = rand() * Math.PI * 2;
    const speed = kind === 'ember'
      ? (110 + rand() * 290) * scale
      : (190 + Math.pow(rand(), 0.72) * 820) * scale;
    const wideSeed = i % 3 === 0 ? (rand() - 0.5) * width * 0.44 : (rand() - 0.5) * 68;
    return {
      kind,
      x: originX + wideSeed,
      y: originY + (rand() - 0.5) * 94,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.85 - (kind === 'ember' ? 145 : 75) * scale,
      gravity: kind === 'ember' ? -38 : kind === 'star' ? 90 : 210,
      drag: kind === 'leaf' ? 0.952 : 0.96,
      flutter: (rand() - 0.5) * 60,
      size: kind === 'leaf' ? 6.5 + rand() * 8.5 : kind === 'star' ? 4.5 + rand() * 7.5 : 3 + rand() * 4,
      aspect: 0.45 + rand() * 0.42,
      rot: rand() * Math.PI * 2,
      vrot: (rand() - 0.5) * 9,
      flip: rand() * Math.PI * 2,
      vflip: 7 + rand() * 10,
      color: GOLDEN_COLORS[Math.floor(rand() * GOLDEN_COLORS.length)],
      life: 0,
      maxLife: 1.05 + rand() * 1.1,
    };
  });
  return { kind: 'golden', x: originX, y: originY, maxR, life: 0, maxLife: 2.2, rays, particles };
}

function drawGoldenReveal(ctx, fx, dt, width, height) {
  const p = Math.min(1, fx.life / 1.38);
  const rise = Math.min(1, fx.life / 0.16);
  const fade = p < 0.28 ? 1 : Math.max(0, 1 - (p - 0.28) / 0.72);
  const glow = rise * fade;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Rich full-page warm golden wash (luminous page aura while keeping the golden tree art crisp)
  if (glow > 0) {
    const wash = ctx.createRadialGradient(fx.x, fx.y, 18, fx.x, fx.y, fx.maxR * 1.14);
    wash.addColorStop(0, `rgba(255, 248, 212, ${glow * 0.44})`);
    wash.addColorStop(0.24, `rgba(255, 214, 102, ${glow * 0.36})`);
    wash.addColorStop(0.58, `rgba(244, 174, 52, ${glow * 0.22})`);
    wash.addColorStop(1, `rgba(236, 162, 46, ${glow * 0.14})`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);

    // 14 rotating volumetric golden god-rays spanning the full page
    for (const ray of fx.rays) {
      const a = ray.angle + fx.life * ray.spin;
      const pulse = 0.72 + 0.28 * Math.sin(fx.life * 6 + ray.phase);
      const gx = fx.x + Math.cos(a) * ray.reach;
      const gy = fx.y + Math.sin(a) * ray.reach;
      const beam = ctx.createLinearGradient(fx.x, fx.y, gx, gy);
      beam.addColorStop(0, `rgba(255, 248, 206, ${glow * 0.26 * pulse})`);
      beam.addColorStop(0.45, `rgba(255, 208, 92, ${glow * 0.14 * pulse})`);
      beam.addColorStop(1, 'rgba(255, 190, 68, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(fx.x + Math.cos(a - ray.spread) * ray.reach, fx.y + Math.sin(a - ray.spread) * ray.reach);
      ctx.lineTo(fx.x + Math.cos(a + ray.spread) * ray.reach, fx.y + Math.sin(a + ray.spread) * ray.reach);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Double expanding warm-gold halo rings
  const ringP = Math.min(1, fx.life / 0.76);
  if (ringP < 1) {
    const ease = 1 - Math.pow(1 - ringP, 3);
    const ra = Math.max(0, 1 - ringP);
    ctx.strokeStyle = `rgba(255, 242, 186, ${ra * 0.56})`;
    ctx.lineWidth = 3.2 * ra + 0.8;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, 40 + fx.maxR * 0.76 * ease, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 196, 74, ${ra * 0.26})`;
    ctx.lineWidth = 18 * ra + 2;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, 26 + fx.maxR * 0.54 * ease, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shimmering tumbling gold-leaf flakes, golden stars, and rising gilded embers
  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const pt = fx.particles[i];
    pt.life += dt;
    if (pt.life >= pt.maxLife) { fx.particles.splice(i, 1); continue; }
    const decay = Math.pow(pt.drag, dt * 60);
    pt.vx *= decay;
    pt.vy = pt.vy * decay + pt.gravity * dt;
    pt.x += (pt.vx + Math.sin(pt.flip) * pt.flutter) * dt;
    pt.y += pt.vy * dt;
    pt.rot += pt.vrot * dt;
    pt.flip += pt.vflip * dt;

    const lp = pt.life / pt.maxLife;
    const alpha = lp < 0.08 ? lp / 0.08 : Math.max(0, 1 - (lp - 0.08) / 0.92);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    if (pt.kind === 'leaf') {
      const shimmer = Math.abs(Math.cos(pt.flip));
      ctx.globalCompositeOperation = shimmer > 0.78 ? 'lighter' : 'source-over';
      ctx.fillStyle = shimmer > 0.82 ? '#fff8d6' : pt.color;
      ctx.globalAlpha = alpha * 0.95;
      ctx.scale(1, Math.max(0.2, shimmer));
      ctx.fillRect(-pt.size * 0.5, -pt.size * pt.aspect * 0.5, pt.size, pt.size * pt.aspect);
    } else if (pt.kind === 'star') {
      const sz = pt.size * (0.72 + Math.sin(pt.flip) * 0.28);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = alpha;
      drawStarPolygon(ctx, sz, 4);
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = alpha * 0.82;
      ctx.beginPath();
      ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function stepAndDrawReveal(ctx, fx, dt, width, height) {
  fx.life += dt;
  if (fx.kind === 'cosmic') {
    if (fx.life < fx.devourEnd) {
      drawCosmicDevour(ctx, fx, width, height);
    } else {
      if (!fx.burstSpawned) {
        fx.burstSpawned = true;
        fx.particles = buildCosmicBurstParticles(240, fx.x, fx.y, fx.scale, fx.rand);
      }
      drawCosmicSupernova(ctx, fx, dt);
    }
    return fx.life < fx.maxLife || fx.particles.length > 0;
  }
  drawGoldenReveal(ctx, fx, dt, width, height);
  return fx.life < fx.maxLife || fx.particles.length > 0;
}

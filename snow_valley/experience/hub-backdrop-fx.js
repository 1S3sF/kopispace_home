// 全景中枢高性能双画布氛围与前景特效引擎：
// 1. bgCanvas：将深空、极光带、星空与 3D 透视三维雪格预烘焙至离屏缓存，常态仅以 ~20fps 叠绘轻飘雪尘，节省 90% CPU/GPU。
// 2. fxCanvas（顶层无裁切）：100% 按需运行——无红杉散叶与跨屏流星时自动停止 rAF 循环（0 后台消耗）。

// 跨屏流星的三条航迹（主流星 + 两颗伴星）：delay 晚出发的秒数，dur 飞行秒数，fromX 起点占画面宽度的比例。
// 音效（hub-sfx.js）也读这份数据，掠过声与炸开的时间点始终跟画面一致。
export const CROSS_METEOR_FLIGHTS = [
 { delay: 0, dur: 1.05, fromX: -0.03, hero: true },
 { delay: 0.09, dur: 0.92, fromX: 0.04 },
 { delay: 0.18, dur: 0.78, fromX: 0.94 }
];

function drawFernFrond(ctx, size, rust) {
 const stem = rust ? '#8f3a24' : '#4f6e44';
 const leaf = rust ? '#c95c38' : '#749c64';
 ctx.strokeStyle = stem;
 ctx.lineWidth = Math.max(1, size * 0.08);
 ctx.lineCap = 'round';
 ctx.beginPath();
 ctx.moveTo(-size, 0);
 ctx.quadraticCurveTo(0, -size * 0.14, size, 0);
 ctx.stroke();
 ctx.fillStyle = leaf;
 for (let i = -3; i <= 3; i++) {
  const x = i * size * 0.26;
  const len = size * (0.36 - Math.abs(i) * 0.055);
  const w = Math.max(1.2, size * 0.085);
  ctx.save();
  ctx.translate(x, -size * 0.18);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, len, w, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(x, size * 0.18);
  ctx.rotate(0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, len, w, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
 }
}

export function createBackdropFx({ bgCanvas, fxCanvas, reduced }) {
 const bg = bgCanvas.getContext('2d');
 const fx = fxCanvas.getContext('2d');
 const cacheCanvas = document.createElement('canvas');
 const cache = cacheCanvas.getContext('2d');
 // GPU 进程重置会清空硬件加速的 2D 画布，浏览器恢复后发 contextrestored：此时重新烘焙底图
 cacheCanvas.addEventListener('contextrestored', () => bakeStaticBackdrop());
 let w = innerWidth, h = innerHeight;
 let bgFrameId = 0, fxFrameId = 0, paused = false, bgLast = 0, bgDrawLast = 0, fxLast = 0;

 const stars = Array.from({ length: 175 }, (_, i) => ({
  x: Math.abs(Math.sin(i * 127.1 + 1.3) * 43758.5453) % 1,
  y: Math.abs(Math.sin(i * 311.7 + 4.7) * 43758.5453) % 0.72,
  r: 0.55 + (i % 5) * 0.34,
  a: 0.28 + (i % 6) * 0.12,
  cross: i % 17 === 0
 }));

 const snowMotes = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 0.193) % 1,
  y: (i * 0.371) % 1,
  r: 0.9 + (i % 3) * 0.55,
  vy: 0.015 + (i % 4) * 0.006,
  vx: 0.004 + (i % 3) * 0.003,
  p: i * 1.1
 }));

 const burstLeaves = [];
 const meteors = [];
 const impacts = [];

 // 离屏预烘焙静态底图：深空渐变 + 平滑极光带 + 璀璨星空 + 3D 透视三维雪格（仅 resize 时重绘一次）
 function bakeStaticBackdrop() {
  cacheCanvas.width = w;
  cacheCanvas.height = h;
  const sky = cache.createRadialGradient(w * 0.5, h * 0.34, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  sky.addColorStop(0, '#0c2038');
  sky.addColorStop(0.42, '#081427');
  sky.addColorStop(1, '#040915');
  cache.fillStyle = sky;
  cache.fillRect(0, 0, w, h);

  // 平滑无竖纹的多层青绿 / 翡翠 / 紫罗兰极光幕
  cache.save();
  cache.globalCompositeOperation = 'lighter';
  const blobs = [
   { u: 0.28, y: 0.14, rx: 0.25, ry: 0.22, c1: 'rgba(136,78,248,.22)', c2: 'rgba(42,226,192,.14)' },
   { u: 0.50, y: 0.16, rx: 0.29, ry: 0.28, c1: 'rgba(48,242,206,.28)', c2: 'rgba(92,126,255,.16)' },
   { u: 0.73, y: 0.13, rx: 0.25, ry: 0.22, c1: 'rgba(156,88,252,.22)', c2: 'rgba(46,214,218,.14)' },
   { u: 0.43, y: 0.24, rx: 0.22, ry: 0.20, c1: 'rgba(66,248,218,.22)', c2: 'rgba(62,164,250,.12)' },
   { u: 0.59, y: 0.21, rx: 0.20, ry: 0.22, c1: 'rgba(92,238,220,.20)', c2: 'rgba(146,96,255,.12)' }
  ];
  for (const b of blobs) {
   const cx = b.u * w, cy = b.y * h, rx = b.rx * w, ry = b.ry * h;
   cache.save();
   cache.translate(cx, cy);
   cache.scale(1, ry / Math.max(1, rx));
   const g = cache.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
   g.addColorStop(0, b.c1);
   g.addColorStop(0.48, b.c2);
   g.addColorStop(1, 'rgba(0,0,0,0)');
   cache.fillStyle = g;
   cache.beginPath();
   cache.arc(0, 0, rx, 0, Math.PI * 2);
   cache.fill();
   cache.restore();
  }
  cache.restore();

  // 璀璨星空
  for (const s of stars) {
   const sx = s.x * w, sy = s.y * h;
   cache.fillStyle = `rgba(224,242,255,${s.a.toFixed(3)})`;
   cache.beginPath();
   cache.arc(sx, sy, s.r, 0, Math.PI * 2);
   cache.fill();
   if (s.cross) {
    cache.strokeStyle = 'rgba(220,244,255,.32)';
    cache.lineWidth = 0.7;
    cache.beginPath();
    cache.moveTo(sx - 4.5, sy); cache.lineTo(sx + 4.5, sy);
    cache.moveTo(sx, sy - 4.5); cache.lineTo(sx, sy + 4.5);
    cache.stroke();
   }
  }

  // 三维透视雪格
  const vpX = w * 0.5, vpY = h * 0.44, horizonY = h * 0.50, maxDepth = 16;
  const proj = (gx, gz) => {
   const z = Math.max(0.8, gz);
   const scale = (h * 0.68) / z;
   return [vpX + gx * scale * 0.96, vpY + scale * 0.62];
  };
  for (let gx = -12; gx <= 12; gx++) {
   const pFar = proj(gx * 1.35, maxDepth), pNear = proj(gx * 1.35, 1.05);
   const edgeFade = Math.max(0.06, 1 - Math.abs(gx) / 13);
   const g = cache.createLinearGradient(pFar[0], pFar[1], pNear[0], pNear[1]);
   g.addColorStop(0, 'rgba(72,196,255,0)');
   g.addColorStop(0.28, `rgba(76,204,255,${(0.20 * edgeFade).toFixed(3)})`);
   g.addColorStop(1, `rgba(98,224,255,${(0.32 * edgeFade).toFixed(3)})`);
   cache.strokeStyle = g;
   cache.lineWidth = 1;
   cache.beginPath();
   cache.moveTo(pFar[0], pFar[1]);
   cache.lineTo(pNear[0], pNear[1]);
   cache.stroke();
  }
  for (let i = 1; i <= maxDepth; i++) {
   const left = proj(-12 * 1.35, i), right = proj(12 * 1.35, i);
   if (left[1] < horizonY - 12 || left[1] > h + 24) continue;
   const depthFade = Math.min(1, (left[1] - (horizonY - 12)) / (h * 0.32));
   const g = cache.createLinearGradient(0, left[1], w, left[1]);
   g.addColorStop(0, 'rgba(72,198,255,0.02)');
   g.addColorStop(0.25, `rgba(82,212,255,${(0.26 * depthFade).toFixed(3)})`);
   g.addColorStop(0.5, `rgba(116,238,255,${(0.34 * depthFade).toFixed(3)})`);
   g.addColorStop(0.75, `rgba(82,212,255,${(0.26 * depthFade).toFixed(3)})`);
   g.addColorStop(1, 'rgba(72,198,255,0.02)');
   cache.strokeStyle = g;
   cache.lineWidth = 1;
   cache.beginPath();
   cache.moveTo(Math.max(0, left[0]), left[1]);
   cache.lineTo(Math.min(w, right[0]), right[1]);
   cache.stroke();
   if (i <= 10) {
    for (let gx = -9; gx <= 9; gx += 2) {
     const pt = proj(gx * 1.35, i);
     if (pt[0] < 0 || pt[0] > w || pt[1] > h) continue;
     cache.fillStyle = `rgba(168,242,255,${(0.42 * depthFade).toFixed(3)})`;
     cache.beginPath();
     cache.arc(pt[0], pt[1], 1.45, 0, Math.PI * 2);
     cache.fill();
    }
   }
  }
 }

 function resize() {
  w = innerWidth; h = innerHeight;
  bgCanvas.width = w; bgCanvas.height = h;
  const fxDpr = Math.min(1.25, devicePixelRatio || 1);
  fxCanvas.width = Math.round(w * fxDpr);
  fxCanvas.height = Math.round(h * fxDpr);
  fx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
  bakeStaticBackdrop();
  drawBackdropOnce(performance.now() / 1000, 0);
 }

 function drawBackdropOnce(t, dt) {
  // 先清屏：缓存图一旦被 GPU 重置清空，不清屏会让飘雪一帧帧堆成白色拖尾
  bg.clearRect(0, 0, w, h);
  bg.drawImage(cacheCanvas, 0, 0);
  bg.fillStyle = 'rgba(214,238,255,.38)';
  for (const m of snowMotes) {
   if (!reduced?.matches) {
    m.y = (m.y + m.vy * dt) % 1;
    m.x = (m.x + m.vx * dt + 1) % 1;
   }
   const x = m.x * w + Math.sin(t * 0.9 + m.p) * 10;
   bg.beginPath();
   bg.arc(x, m.y * h, m.r, 0, Math.PI * 2);
   bg.fill();
  }
 }

 function tickBg(now) {
  bgFrameId = 0;
  if (paused || document.hidden || reduced?.matches) return;
  if (now - bgDrawLast >= 50) { // ~20fps 轻雪叠绘，极低 CPU 消耗
   const dt = Math.min(0.08, (now - (bgLast || now)) / 1000);
   bgLast = now; bgDrawLast = now;
   drawBackdropOnce(now / 1000, dt);
  }
  bgFrameId = requestAnimationFrame(tickBg);
 }

 // 前景特效：按需启停（仅在有红杉散叶或跨屏流星时运行，空闲时 0 消耗）
 function hasActiveFx() {
  return burstLeaves.length > 0 || meteors.length > 0 || impacts.length > 0;
 }

 function drawForegroundFx(dt) {
  fx.clearRect(0, 0, w, h);

  for (let i = burstLeaves.length - 1; i >= 0; i--) {
   const p = burstLeaves[i];
   p.age += dt;
   if (p.age >= p.life) { burstLeaves.splice(i, 1); continue; }
   p.vx *= Math.exp(-1.55 * dt);
   p.vy = p.vy * Math.exp(-1.35 * dt) + 28 * dt;
   p.x += (p.vx + Math.sin(p.age * 4.5 + p.phase) * 22) * dt;
   p.y += p.vy * dt;
   p.rot += p.vrot * dt;
   const prog = p.age / p.life;
   const alpha = Math.min(1, prog * 8) * (1 - Math.pow(prog, 2.2));
   fx.save();
   fx.globalAlpha = Math.max(0, alpha);
   fx.translate(p.x, p.y);
   fx.rotate(p.rot);
   if (p.kind === 'frond') drawFernFrond(fx, p.size, p.rust);
   else {
    fx.fillStyle = p.rust ? '#d2623a' : '#79a468';
    fx.beginPath();
    fx.ellipse(0, 0, p.size, p.size * 0.28, 0, 0, Math.PI * 2);
    fx.fill();
   }
   fx.restore();
  }

  if (meteors.length || impacts.length) {
   fx.save();
   fx.globalCompositeOperation = 'lighter';
   for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    m.age += dt;
    if (m.age < 0) continue;
    const p = m.age / m.dur;
    if (p >= 1) {
     if (m.hero) impacts.push({ x: m.tx, y: m.ty, age: 0, dur: 1.15 });
     meteors.splice(i, 1);
     continue;
    }
    const ease = 1 - Math.pow(1 - p, 2.1);
    const hx = m.sx + (m.tx - m.sx) * ease;
    const hy = m.sy + (m.ty - m.sy) * ease;
    const tailFrac = Math.max(0, ease - m.tailLen);
    const tx = m.sx + (m.tx - m.sx) * tailFrac;
    const ty = m.sy + (m.ty - m.sy) * tailFrac;
    const fade = Math.min(1, p * 6) * (p > 0.85 ? (1 - p) / 0.15 : 1);

    const outerG = fx.createLinearGradient(hx, hy, tx, ty);
    outerG.addColorStop(0, `rgba(255,244,198,${(0.78 * fade).toFixed(3)})`);
    outerG.addColorStop(0.28, `rgba(255,186,92,${(0.42 * fade).toFixed(3)})`);
    outerG.addColorStop(1, 'rgba(255,160,72,0)');
    fx.strokeStyle = outerG;
    fx.lineWidth = m.hero ? 11 : 4.5;
    fx.lineCap = 'round';
    fx.beginPath(); fx.moveTo(hx, hy); fx.lineTo(tx, ty); fx.stroke();

    const coreG = fx.createLinearGradient(hx, hy, tx, ty);
    coreG.addColorStop(0, `rgba(255,254,244,${(0.98 * fade).toFixed(3)})`);
    coreG.addColorStop(0.22, `rgba(255,222,144,${(0.75 * fade).toFixed(3)})`);
    coreG.addColorStop(1, 'rgba(255,190,96,0)');
    fx.strokeStyle = coreG;
    fx.lineWidth = m.hero ? 3.2 : 1.5;
    fx.beginPath(); fx.moveTo(hx, hy); fx.lineTo(tx, ty); fx.stroke();

    const headR = m.hero ? 24 : 9;
    const glow = fx.createRadialGradient(hx, hy, 0, hx, hy, headR);
    glow.addColorStop(0, `rgba(255,255,245,${(0.98 * fade).toFixed(3)})`);
    glow.addColorStop(0.32, `rgba(255,212,120,${(0.55 * fade).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(255,180,82,0)');
    fx.fillStyle = glow;
    fx.beginPath(); fx.arc(hx, hy, headR, 0, Math.PI * 2); fx.fill();

    if (m.hero) {
     for (let s = 0; s < 12; s++) {
      const u = (s / 12) * 0.85;
      const sx = hx + (tx - hx) * u + Math.sin(m.age * 24 + s * 3.7) * 9 * u;
      const sy = hy + (ty - hy) * u + Math.cos(m.age * 19 + s * 2.9) * 9 * u;
      fx.fillStyle = `rgba(255,232,168,${((1 - u) * 0.72 * fade).toFixed(3)})`;
      fx.beginPath(); fx.arc(sx, sy, 1.3 + (s % 3) * 0.45, 0, Math.PI * 2); fx.fill();
     }
    }
   }

   for (let i = impacts.length - 1; i >= 0; i--) {
    const imp = impacts[i];
    imp.age += dt;
    const p = imp.age / imp.dur;
    if (p >= 1) { impacts.splice(i, 1); continue; }
    const alpha = Math.sin(Math.min(1, p * 3.2) * Math.PI * 0.5) * (1 - p);
    const r = 34 + p * 96;
    const g = fx.createRadialGradient(imp.x, imp.y, 0, imp.x, imp.y, r);
    g.addColorStop(0, `rgba(255,248,214,${(alpha * 0.92).toFixed(3)})`);
    g.addColorStop(0.35, `rgba(255,198,96,${(alpha * 0.48).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,172,72,0)');
    fx.fillStyle = g;
    fx.beginPath(); fx.arc(imp.x, imp.y, r, 0, Math.PI * 2); fx.fill();
    fx.fillStyle = `rgba(255,214,126,${(alpha * 0.36).toFixed(3)})`;
    fx.beginPath(); fx.ellipse(imp.x, imp.y + 38, 46 + p * 54, 10 + p * 6, 0, 0, Math.PI * 2); fx.fill();
   }
   fx.restore();
  }
 }

 function tickFx(now) {
  fxFrameId = 0;
  if (paused || document.hidden || reduced?.matches) return;
  const dt = Math.min(0.05, (now - (fxLast || now)) / 1000);
  fxLast = now;
  drawForegroundFx(dt);
  if (hasActiveFx()) fxFrameId = requestAnimationFrame(tickFx);
  else fxLast = 0;
 }

 function wakeFx() {
  if (!fxFrameId && !paused && !document.hidden && !reduced?.matches && hasActiveFx()) {
   fxLast = 0;
   fxFrameId = requestAnimationFrame(tickFx);
  }
 }

 function startBg() {
  if (paused || bgFrameId || reduced?.matches) return;
  bgLast = 0; bgDrawLast = 0;
  bgFrameId = requestAnimationFrame(tickBg);
 }

 function spawnRedwoodBurst(ox, oy) {
  if (reduced?.matches) return;
  for (let i = 0; i < 34; i++) {
   const angle = (i / 34) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
   const speed = 75 + Math.random() * 195;
   const isFrond = i % 3 === 0;
   burstLeaves.push({
    x: ox + (Math.random() - 0.5) * 90, y: oy + (Math.random() - 0.5) * 60,
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 38,
    rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 3.8,
    size: isFrond ? 13 + Math.random() * 11 : 5 + Math.random() * 6,
    rust: i % 5 === 0 || i % 7 === 0, kind: isFrond ? 'frond' : 'needle',
    age: 0, life: 1.9 + Math.random() * 1.4, phase: Math.random() * 6.28
   });
  }
  wakeFx();
 }

 function spawnCrossScreenMeteor(targetRect) {
  if (reduced?.matches) return;
  const tx = targetRect ? targetRect.x + targetRect.w * (0.44 + Math.random() * 0.16) : w * 0.79;
  const ty = targetRect ? targetRect.y + targetRect.h * (0.50 + Math.random() * 0.12) : h * 0.79;
  const [hero, left, right] = CROSS_METEOR_FLIGHTS;
  meteors.push({ sx: w * hero.fromX, sy: h * (0.01 + Math.random() * 0.04), tx, ty, age: -hero.delay, dur: hero.dur, tailLen: 0.44, hero: true });
  meteors.push({ sx: w * left.fromX, sy: -h * 0.02, tx: tx + 78, ty: ty - 46, age: -left.delay, dur: left.dur, tailLen: 0.30, hero: false });
  meteors.push({ sx: w * right.fromX, sy: h * 0.44, tx: tx - 20, ty: ty + 18, age: -right.delay, dur: right.dur, tailLen: 0.34, hero: false });
  wakeFx();
 }

 resize();
 startBg();

 return {
  resize,
  spawnRedwoodBurst,
  spawnCrossScreenMeteor,
  setPaused(next) {
   paused = Boolean(next);
   if (paused) {
    cancelAnimationFrame(bgFrameId); bgFrameId = 0;
    cancelAnimationFrame(fxFrameId); fxFrameId = 0;
   } else {
    startBg();
    wakeFx();
   }
  },
  dispose() {
   cancelAnimationFrame(bgFrameId);
   cancelAnimationFrame(fxFrameId);
  }
 };
}

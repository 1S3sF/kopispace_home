// 全景中枢（03 幕）主控模块：由 home.js 在滚动进入中枢时按需懒加载，
// 统筹 360° 环视 3D 雪谷沙盒、5 个 #M01 三层纵深 3D 透视座舱视窗、可拖拽太空舱定向光圈光束、
// 点击红杉散落、左下框内开包、跨屏大流星与小→大子页转场。
import { computeSandboxHubLayout } from './hub-sandbox-layout.js';
import { createSandboxScene } from './hub-sandbox-scene.js';
import { createBackdropFx } from './hub-backdrop-fx.js';
import { createRedwoodHero } from './worlds/roots-redwood-hero.js';
import { createWorldState, CONTROLS, WORLD_METRICS } from './worlds/finale-state.js';
import { createSky } from './worlds/finale-sky.js';
import { createStage } from './worlds/finale-stage.js';
import { createMeteors } from './worlds/finale-meteors.js';
import { createWeather } from './worlds/finale-weather.js';
import { createEggs } from './worlds/finale-eggs.js';
import { createHubSfx } from './hub-sfx.js';
import { getTourFrame, updatePalette, ACT_NAMES } from './worlds/finale-director.js';
import { bindMusicPlayer } from './hub-music-player.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SLOT_KEYS = ['stars', 'roots', 'interests', 'home', 'finale'];
const CRYSTAL_TINTS = ['#f098ff', '#a8f288', '#7cf8cb'];
const SNOW_LABELS = { light: '轻雪', heavy: '暴雪', none: '晴雪' };
// 慢设备自动降级：落位后等 1 秒画面稳定，再测 2 秒帧率，低于 40fps 开启沙盒省电模式
const QUALITY_WARMUP_MS = 1000;
const QUALITY_PROBE_MS = 2000;
const LOW_FPS_THRESHOLD = 40;
// WebGL 丢失后最多等这么久，浏览器还没恢复就换静态画面（正常的短暂丢失通常 1 秒内就恢复）
const WEBGL_RESTORE_TIMEOUT_MS = 4000;
const CARD_POOL = [
 { key: 'withered', name: '枯枝', stars: '★☆☆☆☆', rank: 1, weight: 22 },
 { key: 'sapling', name: '嫩芽', stars: '★★☆☆☆', rank: 2, weight: 26 },
 { key: 'redwood', name: '红杉', stars: '★★★☆☆', rank: 3, weight: 24 },
 { key: 'golden', name: '黄金树', stars: '★★★★☆', rank: 4, weight: 17 },
 { key: 'cosmic', name: '星空树', stars: '★★★★★', rank: 5, weight: 11 }
];
const FINALE_CLOUD_KEYS = CONTROLS.map(c => c.key);
const FINALE_STYLE_KEYS = ['depth', 'dawn', 'aurora', 'cosmos', 'meteors'];
const FINALE_WEATHER_KEYS = ['leaves', 'snow', 'rain'];
const FINALE_BACKDROP_KEYS = ['mist', 'peak', 'reflection', 'parallax'];
const FINALE_LOOP_SEC = 36;

function pickWeightedCard() {
 let r = Math.random() * CARD_POOL.reduce((s, c) => s + c.weight, 0);
 for (const item of CARD_POOL) {
  if ((r -= item.weight) <= 0) return item;
 }
 return CARD_POOL[0];
}

function svgNode(tag, attrs = {}) {
 const el = document.createElementNS(SVG_NS, tag);
 for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
 return el;
}

function drawTetherCurve(p1, p2, bend = -42) {
 const mx = (p1[0] + p2[0]) * 0.5;
 const my = (p1[1] + p2[1]) * 0.5 + bend;
 return `M ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
}

// 点击视窗标题胶囊（或底栏 ↗）时的「小→大」光幕放大进入子页动效
function bindExpandNavigation(root, reduced, onLaunch) {
 root.addEventListener('click', e => {
  const link = e.target.closest('a.hub-card-tag, a.hub-open-link');
  if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = link.getAttribute('href');
  if (!href) return;
  history.replaceState(null, '', '#scene=hub');
  if (reduced.matches) return;
  e.preventDefault();
  onLaunch();
  const host = link.closest('.hub-slot, .hub-sandbox-wrap') || link;
  const rect = host.getBoundingClientRect();
  const veil = document.createElement('div');
  veil.className = 'hub-expand-veil';
  Object.assign(veil.style, {
   left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, opacity: '0.88'
  });
  document.body.append(veil);
  requestAnimationFrame(() => {
   Object.assign(veil.style, { left: '0px', top: '0px', width: '100vw', height: '100svh', borderRadius: '0px', opacity: '1' });
  });
  setTimeout(() => { location.href = href; }, 370);
 });
}

export function mountHomeHub({ root, assets = '', onExpandHome }) {
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 const hubSfx = createHubSfx();
 const resizers = [];
 let layout = null;
 let paused = false;
 // 落位过程中沙盒尚未露出时由 home.js 暂扣，省下整块 3D 渲染
 let sandboxHeld = false;
 let activeFocus = null;
 let ambientMeteorTimer = 0;
 let hasPlayedIntroMeteor = false;

 // 1. 极光带 + 星空 + 三维雪格 + 前景红杉散落 / 跨屏大流星
 const fx = createBackdropFx({
  bgCanvas: root.querySelector('#hub-bg-canvas'),
  fxCanvas: root.querySelector('#hub-fx-canvas'),
  reduced
 });
 resizers.push(() => fx.resize());

 // 2. 5 条独立 3D 地标坐标连线（右上连右侧山顶，右下连右侧雪地，互不重叠）
 const tethersGroup = root.querySelector('#hub-tethers');
 const tetherSpecs = [
  { id: 'stars', fromKey: 'stars', warm: false, bend: -40 },
  { id: 'roots', fromKey: 'roots', warm: true, bend: -20 },
  { id: 'interests', fromKey: 'profile', warm: true, bend: 30 },
  { id: 'home', fromKey: 'home', warm: true, bend: -42 },
  { id: 'finale', fromKey: 'finale', warm: true, bend: 32 }
 ];
 const tetherEls = tetherSpecs.map(spec => {
  const path = svgNode('path', { class: spec.warm ? 'hub-tether is-warm' : 'hub-tether', 'data-tether': spec.id });
  const ring = svgNode('circle', { class: 'hub-beacon-ring', r: 6.5 });
  const dotA = svgNode('circle', { class: 'hub-beacon-dot', r: 3 });
  const dotB = svgNode('circle', { class: 'hub-beacon-dot', r: 2.8 });
  tethersGroup.append(path, ring, dotA, dotB);
  return { ...spec, path, ring, dotA, dotB };
 });

 function updateTethers(anchors) {
  if (!layout || layout.compact || !anchors) return;
  for (const item of tetherEls) {
   const p1 = anchors[item.fromKey];
   const p2 = layout.slots[item.id]?.anchor;
   if (!p1 || !p2) continue;
   const x1 = Number(p1[0].toFixed(1)), y1 = Number(p1[1].toFixed(1));
   const x2 = Number(p2[0].toFixed(1)), y2 = Number(p2[1].toFixed(1));
   const key = `${x1},${y1},${x2},${y2}`;
   if (item.lastKey === key) continue;
   item.lastKey = key;
   item.path.setAttribute('d', drawTetherCurve([x1, y1], [x2, y2], item.bend));
   item.ring.setAttribute('cx', x1);
   item.ring.setAttribute('cy', y1);
   item.dotA.setAttribute('cx', x1);
   item.dotA.setAttribute('cy', y1);
   item.dotB.setAttribute('cx', x2);
   item.dotB.setAttribute('cy', y2);
  }
 }

 function setFocus(slotId) {
  activeFocus = slotId || null;
  if (activeFocus) root.dataset.focus = activeFocus;
  else delete root.dataset.focus;
  for (const key of SLOT_KEYS) {
   const active = key === activeFocus;
   root.querySelector(`[data-rim="${key}"]`)?.classList.toggle('is-active', active);
   root.querySelector(`[data-rim-glow="${key}"]`)?.classList.toggle('is-active', active);
  }
  for (const item of tetherEls) {
   item.path.classList.toggle('is-active', item.id === activeFocus);
  }
 }

 let webglNoticeShown = false;
 function showWebglFallbackNotice() {
  if (webglNoticeShown) return;
  webglNoticeShown = true;
  const head = root.querySelector('.hub-intro-head');
  if (!head || head.querySelector('.hub-webgl-note')) return;
  const note = document.createElement('p');
  note.className = 'hub-webgl-note';
  note.textContent = '当前浏览器 GPU / WebGL 处于暂停状态（多为旧标签占满或触发保护），请彻底关闭并重启浏览器后再刷新以启用完整 3D';
  head.append(note);
 }

 // GPU 进程崩溃重置后，浏览器可能暂停本页 WebGL，恢复事件迟迟不来，画布就一直是白块。
 // 丢失后等 WEBGL_RESTORE_TIMEOUT_MS 还没恢复，就切到静态画面；之后真恢复了再切回来
 function fallBackUntilRestored(canvas, setFallback) {
  if (!canvas) return;
  let timer = 0;
  canvas.addEventListener('webglcontextlost', () => {
   clearTimeout(timer);
   timer = setTimeout(() => { showWebglFallbackNotice(); setFallback(true); }, WEBGL_RESTORE_TIMEOUT_MS);
  });
  canvas.addEventListener('webglcontextrestored', () => {
   clearTimeout(timer);
   setFallback(false);
   // 全部恢复后撤掉“请重启浏览器”提示
   if (!root.querySelector('.is-fallback')) {
    root.querySelector('.hub-webgl-note')?.remove();
    webglNoticeShown = false;
   }
  });
 }

 // 3. 正中三维世界沙盒（容错隔离：即使浏览器 GPU 上下文受限也能保留优雅静态兜底与完整 5 板块排版）
 let sandbox = {
  resize() {},
  projectAnchors: () => null,
  toggleStyle: () => 'snow',
  toggleSun: () => 'night',
  cycleSnow: () => 'light',
  setPaused() {},
  setLowPower() {},
  dispose() {}
 };
 const sandboxStageEl = root.querySelector('#hub-sandbox-stage');
 function setSandboxFallback(on) {
  sandboxStageEl.classList.toggle('is-fallback', on);
  sandboxStageEl.style.backgroundImage = on
   ? `radial-gradient(ellipse 68% 62% at 50% 56%, rgba(8,18,36,.08), rgba(5,11,24,.88) 76%), url("${assets}home-valley.webp")`
   : '';
 }
 try {
  sandbox = createSandboxScene(sandboxStageEl, {
   reduced,
   onLandmarkHover(landmark) {
    const map = { stars: 'stars', roots: 'roots', profile: 'interests', home: 'home', finale: 'finale' };
    setFocus(landmark ? map[landmark] : null);
   },
   onLandmarkClick(landmark) {
    const map = { stars: 'stars', roots: 'roots', profile: 'interests', home: 'home', finale: 'finale' };
    const slotId = map[landmark];
    if (slotId) setFocus(slotId);
   },
   onFrame: updateTethers
  });
 } catch (err) {
  console.warn('3D 雪谷沙盒 WebGL 初始化降级', err);
  showWebglFallbackNotice();
  setSandboxFallback(true);
 }
 fallBackUntilRestored(sandboxStageEl.querySelector('canvas'), setSandboxFallback);
 sandboxStageEl.querySelector('canvas')?.addEventListener('pointerdown', e => { if (e.button === 0) hubSfx.sandbox(); });
 resizers.push(() => sandbox.resize());

 // 底栏旁的小播放器：中枢里替代右侧竖向音乐胶囊，和全站音乐共用同一个播放器与开关状态
 const musicPlayer = bindMusicPlayer(root.querySelector('.hub-music-player'));

 const styleBtn = root.querySelector('[data-sandbox-style]');
 styleBtn?.addEventListener('click', () => {
  const mode = sandbox.toggleStyle();
  styleBtn.setAttribute('aria-pressed', String(mode === 'violet'));
  hubSfx.style(mode === 'violet');
 });
 const sunBtn = root.querySelector('[data-sandbox-sun]');
 sunBtn?.addEventListener('click', () => {
  const mode = sandbox.toggleSun();
  sunBtn.setAttribute('aria-pressed', String(mode === 'sunrise'));
  hubSfx.sun(mode === 'sunrise');
 });
 const snowBtn = root.querySelector('[data-sandbox-snow]');
 const snowLabel = snowBtn?.querySelector('[data-snow-label]');
 snowBtn?.addEventListener('click', () => {
  const mode = sandbox.cycleSnow();
  hubSfx.snow(mode);
  snowBtn.dataset.snowMode = mode;
  if (snowLabel) snowLabel.textContent = SNOW_LABELS[mode] || '轻雪';
 });

 // 4. [左上] 星空树：破框可拖拽紫色太空舱 + 下方指向选定水晶方向的发光光圈光束 + 3 颗跨幅水晶
 const starsSlot = root.querySelector('[data-slot="stars"]');
 const starsSlides = [...starsSlot.querySelectorAll('.hub-stars-slide')];
 const crystalBtns = [...starsSlot.querySelectorAll('[data-crystal-btn]')];
 const starsPod = root.querySelector('#hub-stars-pod');
 const starsLink = starsSlot.querySelector('a.hub-card-tag');
 const podBeamGroup = root.querySelector('#hub-pod-beam');
 const podCone = root.querySelector('#hub-pod-cone');
 const podRings = [
  root.querySelector('#hub-pod-ring-1'),
  root.querySelector('#hub-pod-ring-2'),
  root.querySelector('#hub-pod-ring-3')
 ];
 const podTargetRing = root.querySelector('#hub-pod-target-ring');
 const starSections = ['notes', 'reading', 'thinking'];
 let starIndex = 0, starTimer = 0, podBeamTrackId = 0;
 let customPodPos = null; // 拖拽至任意位置（含画面右侧）时保留实时坐标，双击或点击水晶可重新巡航

 function updatePodBeam() {
  if (!podBeamGroup || !starsPod || !layout || layout.compact) return;
  const podRect = starsPod.getBoundingClientRect();
  const targetBtn = crystalBtns[starIndex];
  const targetRect = targetBtn?.getBoundingClientRect();
  const slotRect = starsSlot.getBoundingClientRect();
  if (!podRect.width || !targetRect?.width) return;

  const ox = podRect.left + podRect.width * 0.5;
  const oy = podRect.top + podRect.height * 0.86;
  const tx = targetRect.left + targetRect.width * 0.5;
  const ty = targetRect.top + targetRect.height * 0.52;
  const dx = tx - ox, dy = ty - oy;
  const dist = Math.hypot(dx, dy) || 1;

  // 仅当太空舱位于星空窗上方自然照射范围内时才显示下方光圈光束；拖到画面其他区域后自然隐去，避免生硬拉扯
  const inBeamZone = !customPodPos || (
   ox >= slotRect.left - 24 && ox <= slotRect.right + 24 &&
   oy <= ty - 14 && dist <= 260
  );
  podBeamGroup.classList.toggle('is-active', inBeamZone);
  if (!inBeamZone) return;

  const ux = dx / dist, uy = dy / dist;
  const px = -uy, py = ux; // 垂直于光束方向的切线向量
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const tint = CRYSTAL_TINTS[starIndex] || '#9ef6ff';

  // 从太空舱底端张开指向选定水晶的体积光锥
  const baseHalf = 9, tipHalf = Math.min(30, Math.max(18, dist * 0.12));
  const pA = [ox + px * baseHalf, oy + py * baseHalf];
  const pB = [ox - px * baseHalf, oy - py * baseHalf];
  const pC = [tx - px * tipHalf, ty - py * tipHalf];
  const pD = [tx + px * tipHalf, ty + py * tipHalf];
  podCone?.setAttribute(
   'points',
   `${pA[0].toFixed(1)},${pA[1].toFixed(1)} ${pB[0].toFixed(1)},${pB[1].toFixed(1)} ${pC[0].toFixed(1)},${pC[1].toFixed(1)} ${pD[0].toFixed(1)},${pD[1].toFixed(1)}`
  );

  // 3 层沿选定水晶方向逐级扩散的发光光圈
  const stops = [
   { t: 0.14, rx: 12, ry: 4.2 },
   { t: 0.36, rx: 18, ry: 6.2 },
   { t: 0.62, rx: 24, ry: 8.2 }
  ];
  stops.forEach((s, i) => {
   const el = podRings[i];
   if (!el) return;
   const cx = ox + dx * s.t;
   const cy = oy + dy * s.t;
   el.setAttribute('cx', cx.toFixed(1));
   el.setAttribute('cy', cy.toFixed(1));
   el.setAttribute('rx', s.rx);
   el.setAttribute('ry', s.ry);
   el.setAttribute('stroke', tint);
   el.setAttribute('transform', `rotate(${(angleDeg + 90).toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})`);
  });

  if (podTargetRing) {
   podTargetRing.setAttribute('cx', tx.toFixed(1));
   podTargetRing.setAttribute('cy', ty.toFixed(1));
   podTargetRing.setAttribute('stroke', tint);
  }
 }

 function trackPodBeamFor(ms = 580) {
  cancelAnimationFrame(podBeamTrackId);
  const endAt = performance.now() + ms;
  function step(now) {
   podBeamTrackId = 0;
   updatePodBeam();
   if (now < endAt && !paused) podBeamTrackId = requestAnimationFrame(step);
  }
  podBeamTrackId = requestAnimationFrame(step);
 }

 function syncPodPosition() {
  if (!layout || layout.compact || !starsPod) return;
  const pos = customPodPos || layout.podStations[starIndex] || layout.podPos;
  starsPod.style.setProperty('--pod-x', `${Math.round(pos[0])}px`);
  starsPod.style.setProperty('--pod-y', `${Math.round(pos[1])}px`);
  trackPodBeamFor(560);
 }

 function setStarWorld(next, { resetFlight = false } = {}) {
  starIndex = (next + starsSlides.length) % starsSlides.length;
  if (resetFlight) customPodPos = null;
  starsSlides.forEach((el, i) => el.classList.toggle('is-active', i === starIndex));
  crystalBtns.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === starIndex)));
  if (starsLink) starsLink.href = `${assets}worlds/stars.html#section=${starSections[starIndex]}`;
  syncPodPosition();
 }

 crystalBtns.forEach(btn => btn.addEventListener('click', () => {
  setStarWorld(Number(btn.dataset.crystalBtn), { resetFlight: true });
  hubSfx.crystal(starIndex);
  restartStarAuto();
 }));

 // 支持点击切换水晶 + 自由拖拽飞行到画面右侧或任意位置（光圈光束实时跟踪指向选定水晶）
 let podPointerDown = false, podMoved = false, podStartX = 0, podStartY = 0;
 starsPod?.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  podPointerDown = true;
  podMoved = false;
  podStartX = e.clientX;
  podStartY = e.clientY;
  starsPod.setPointerCapture(e.pointerId);
 });
 starsPod?.addEventListener('pointermove', e => {
  if (!podPointerDown) return;
  if (!podMoved && Math.hypot(e.clientX - podStartX, e.clientY - podStartY) > 5) {
   podMoved = true;
   starsPod.classList.add('is-dragging');
   hubSfx.podLift();
  }
  if (!podMoved) return;
  const nx = Math.max(34, Math.min(innerWidth - 34, e.clientX));
  const ny = Math.max(34, Math.min(innerHeight - 34, e.clientY));
  customPodPos = [nx, ny];
  starsPod.style.setProperty('--pod-x', `${Math.round(nx)}px`);
  starsPod.style.setProperty('--pod-y', `${Math.round(ny)}px`);
  updatePodBeam();
 });
 const finishPodPointer = () => {
  if (!podPointerDown) return;
  podPointerDown = false;
  starsPod.classList.remove('is-dragging');
  if (!podMoved) {
   starsPod.classList.remove('is-pulse');
   void starsPod.offsetWidth;
   starsPod.classList.add('is-pulse');
   setStarWorld(starIndex + 1, { resetFlight: true });
   hubSfx.podPulse(starIndex);
   restartStarAuto();
  } else {
   updatePodBeam();
   hubSfx.podSettle();
  }
 };
 starsPod?.addEventListener('pointerup', finishPodPointer);
 starsPod?.addEventListener('pointercancel', finishPodPointer);
 starsPod?.addEventListener('dblclick', () => {
  customPodPos = null;
  syncPodPosition();
 });
 starsSlot.addEventListener('pointerenter', () => trackPodBeamFor(460));
 starsSlot.addEventListener('pointerleave', () => trackPodBeamFor(460));

 function restartStarAuto() {
  clearInterval(starTimer);
  if (reduced.matches) return;
  starTimer = setInterval(() => {
   if (!paused && !document.hidden && !starsSlot.matches(':hover') && !customPodPos) {
    setStarWorld(starIndex + 1);
   }
  }, 6200);
 }
 restartStarAuto();

 // 5. [左中] 切角八边形红杉根系：常态轻微呼吸漂浮（~18fps 低耗），悬停或点击散叶瞬时满帧 60fps
 const rootsSlot = root.querySelector('[data-slot="roots"]');
 const rootsCanvas = rootsSlot.querySelector('.hub-roots-canvas');
 const rootsLeafCanvas = rootsSlot.querySelector('.hub-roots-leaves');
 let redwoodApi = null, rootsHovered = false;
 createRedwoodHero({ canvas: rootsCanvas, reduced, idleSleep: true, ambientIntervalMs: 55 })
  .then(api => {
   redwoodApi = api;
   api.camera.fov = 40;
   api.resize();
   api.setPaused(paused);
   if (rootsHovered && !paused) api.setActive(true);
  })
  .catch(err => console.warn('红杉 3D 初始化降级', err));
 fallBackUntilRestored(rootsCanvas, on => rootsCanvas.classList.toggle('is-fallback', on));
 resizers.push(() => redwoodApi?.resize?.());

 rootsSlot.addEventListener('pointerenter', () => {
  rootsHovered = true;
  if (!paused) {
   redwoodApi?.setActive(true);
   if (!lFrame && !reduced.matches) lFrame = requestAnimationFrame(drawInLeaves);
  }
 });
 rootsSlot.addEventListener('pointerleave', () => {
  rootsHovered = false;
  redwoodApi?.pulse(1600);
 });

 // 点击红杉画面：唤醒 3D 根结径向弹散 + 顶层画布爆散 34 片红杉羽叶飞出八边形边框
 rootsSlot.addEventListener('click', e => {
  if (e.target.closest('a,button')) return;
  fx.spawnRedwoodBurst(e.clientX, e.clientY);
  hubSfx.leaves();
  redwoodApi?.pulse(2800);
  if (redwoodApi?.bodies) {
   for (const b of redwoodApi.bodies) {
    const dirX = b.mesh.position.x || (Math.random() - 0.5);
    const dirY = b.mesh.position.y || (Math.random() - 0.5);
    const len = Math.hypot(dirX, dirY) || 1;
    b.velocity.x += (dirX / len) * (10 + Math.random() * 8);
    b.velocity.y += (dirY / len) * (10 + Math.random() * 8);
    b.spin.x += (Math.random() - 0.5) * 4;
    b.spin.y += (Math.random() - 0.5) * 4;
   }
  }
 });

 // 窗内轻柔飘叶画布（常态低频飘落 6 片细叶营造微动感，悬停时全速 10 片顺滑飘逸）
 const leafCtx = rootsLeafCanvas.getContext('2d');
 const inLeaves = Array.from({ length: 10 }, (_, i) => ({
  x: Math.random(), y: Math.random(), s: 7.5 + (i % 4) * 2.8,
  vx: 0.008 + Math.random() * 0.011, vy: 0.016 + Math.random() * 0.016,
  a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.55, rust: i % 3 === 0
 }));
 let lw = 280, lh = 180, lLast = 0, lDraw = 0, lFrame = 0;
 function resizeLeaves() {
  lw = Math.max(1, rootsLeafCanvas.clientWidth || layout?.slots.roots.box.w || 280);
  lh = Math.max(1, rootsLeafCanvas.clientHeight || layout?.slots.roots.box.h || 180);
  const dpr = Math.min(1.25, devicePixelRatio || 1);
  rootsLeafCanvas.width = Math.round(lw * dpr);
  rootsLeafCanvas.height = Math.round(lh * dpr);
  leafCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
 }
 resizers.push(resizeLeaves);
 function drawInLeaves(now) {
  lFrame = 0;
  if (paused || document.hidden || reduced.matches) return;
  const interval = rootsHovered ? 16 : 55;
  if (now - lDraw >= interval) {
   const dt = Math.min(0.06, Math.max(0.01, (now - (lLast || now)) / 1000));
   lLast = now; lDraw = now;
   leafCtx.clearRect(0, 0, lw, lh);
   const activeCount = rootsHovered ? inLeaves.length : 6;
   for (let i = 0; i < activeCount; i++) {
    const lf = inLeaves[i];
    lf.x = (lf.x + lf.vx * dt + 1) % 1;
    lf.y = (lf.y + lf.vy * dt) % 1;
    lf.a += lf.va * dt;
    leafCtx.save();
    leafCtx.translate(lf.x * lw, lf.y * lh);
    leafCtx.rotate(lf.a);
    leafCtx.fillStyle = lf.rust ? 'rgba(176,70,38,.58)' : 'rgba(72,108,58,.56)';
    leafCtx.beginPath();
    leafCtx.ellipse(0, 0, lf.s, lf.s * 0.25, 0, 0, Math.PI * 2);
    leafCtx.fill();
    leafCtx.restore();
   }
  }
  lFrame = requestAnimationFrame(drawInLeaves);
 }

 // 6. [左下] 爱好卡包：真实横向撕开封口 / 点击拆包 → 金光火花 → 3 张双面树卡逐张 3D 翻转揭示稀有度
 const interestsSlot = root.querySelector('[data-slot="interests"]');
 const packStage = interestsSlot.querySelector('.hub-pack-stage');
 const packBody = packStage.querySelector('.hub-pack-body');
 const packSparks = packStage.querySelector('.hub-pack-sparks');
 const packCardEls = [...packStage.querySelectorAll('.hub-pack-card')];
 const packResult = interestsSlot.querySelector('[data-pack-result]');
 let packPhase = 'sealed', packTimers = [], tearPointerId = null, tearStartX = 0, tearMoved = false;
 let currentDraw = [];

 function clearPackTimers() {
  for (const id of packTimers) clearTimeout(id);
  packTimers = [];
 }

 function spawnPackSparks(count = 14, cosmic = false) {
  if (!packSparks || reduced.matches) return;
  for (let i = 0; i < count; i++) {
   const dot = document.createElement('span');
   dot.className = 'hub-spark';
   const ang = -Math.PI * (0.12 + Math.random() * 0.76);
   const dist = 24 + Math.random() * 64;
   dot.style.setProperty('--sx', `${(Math.cos(ang) * dist).toFixed(1)}px`);
   dot.style.setProperty('--sy', `${(Math.sin(ang) * dist).toFixed(1)}px`);
   if (cosmic && i % 2 === 0) dot.style.background = i % 4 === 0 ? '#9cf4ff' : '#d89eff';
   packSparks.append(dot);
   setTimeout(() => dot.remove(), 650);
  }
 }

 function revealCardAt(idx) {
  const el = packCardEls[idx];
  if (!el || el.classList.contains('is-flipped')) return;
  el.classList.add('is-flipped');
  const card = currentDraw[idx];
  if (card) hubSfx.cardReveal(card.rank);
  if (card && card.rank >= 4) spawnPackSparks(card.rank === 5 ? 16 : 9, card.rank === 5);
  if (packCardEls.every(c => c.classList.contains('is-flipped')) && packResult) {
   const best = [...currentDraw].sort((a, b) => b.rank - a.rank)[0];
   const prefix = best.rank === 5 ? '✦ 传说 ' : best.rank === 4 ? '★ 稀有 ' : '';
   packResult.textContent = `${prefix}${best.name} ${best.stars} · 点按再抽`;
   packResult.classList.add('is-visible');
  }
 }

 function executePackOpen() {
  clearPackTimers();
  currentDraw = [pickWeightedCard(), pickWeightedCard(), pickWeightedCard()];
  const best = [...currentDraw].sort((a, b) => b.rank - a.rank)[0];
  packStage.dataset.best = best.key;
  hubSfx.packOpen(best.rank);
  packCardEls.forEach((el, i) => {
   const card = currentDraw[i];
   el.classList.remove('is-flipped');
   el.dataset.rarity = card.key;
   const img = el.querySelector('.hub-card-front img');
   const stars = el.querySelector('.hub-card-stars');
   if (img) img.src = `${assets}worlds/tree_cards/${card.key}.webp`;
   if (stars) stars.textContent = card.stars;
  });
  packPhase = 'open';
  packStage.dataset.phase = 'open';
  packStage.style.setProperty('--tear', '1');
  packResult?.classList.remove('is-visible');
  spawnPackSparks(best.rank === 5 ? 20 : 14, best.rank === 5);

  if (reduced.matches) {
   packCardEls.forEach((_, i) => revealCardAt(i));
   return;
  }
  // 依次 3D 翻开 3 张卡（也可提前手动点牌翻开），营造真实逐张揭晓的抽卡仪式感
  packCardEls.forEach((_, i) => {
   packTimers.push(setTimeout(() => revealCardAt(i), 360 + i * 280));
  });
 }

 function ripAndOpenPack() {
  if (packPhase === 'tearing') return;
  if (packPhase === 'open') {
   // 若仍有未翻开的卡，先一键翻完；已全翻则封入新包并开启下一抽
   const unflipped = packCardEls.some(c => !c.classList.contains('is-flipped'));
   if (unflipped) {
    clearPackTimers();
    packCardEls.forEach((_, i) => revealCardAt(i));
    return;
   }
   clearPackTimers();
   packPhase = 'sealed';
   packStage.dataset.phase = 'sealed';
   packStage.style.setProperty('--tear', '0');
   packResult?.classList.remove('is-visible');
   packCardEls.forEach(c => c.classList.remove('is-flipped'));
   packTimers.push(setTimeout(() => ripAndOpenPack(), 280));
   return;
  }
  packPhase = 'tearing';
  packStage.dataset.phase = 'tearing';
  packStage.style.setProperty('--tear', '0.58');
  hubSfx.packTear();
  spawnPackSparks(8, false);
  packTimers.push(setTimeout(() => executePackOpen(), reduced.matches ? 0 : 210));
 }

 packCardEls.forEach((el, i) => {
  el.addEventListener('click', e => {
   if (packPhase !== 'open') return;
   if (!el.classList.contains('is-flipped')) {
    e.stopPropagation();
    revealCardAt(i);
   }
  });
 });

 packStage.addEventListener('pointerdown', e => {
  if (packPhase !== 'sealed' || (e.pointerType === 'mouse' && e.button !== 0)) return;
  tearPointerId = e.pointerId;
  tearStartX = e.clientX;
  tearMoved = false;
  packStage.setPointerCapture?.(e.pointerId);
 });
 packStage.addEventListener('pointermove', e => {
  if (tearPointerId === e.pointerId && packPhase !== 'open') {
   const dx = Math.abs(e.clientX - tearStartX);
   if (dx > 10) {
    if (!tearMoved) hubSfx.packTear();
    tearMoved = true;
    packPhase = 'tearing';
    packStage.dataset.phase = 'tearing';
    const progress = Math.min(1, dx / 76);
    packStage.style.setProperty('--tear', progress.toFixed(2));
    if (progress >= 0.62) {
     tearPointerId = null;
     executePackOpen();
    }
    return;
   }
  }
  if (reduced.matches) return;
  const r = packStage.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width - 0.5;
  const ny = (e.clientY - r.top) / r.height - 0.5;
  packBody.style.setProperty('--ry', `${(nx * 24).toFixed(1)}deg`);
  packBody.style.setProperty('--rx', `${(-ny * 18).toFixed(1)}deg`);
  packBody.style.setProperty('--mx', `${((nx + 0.5) * 100).toFixed(0)}%`);
  packBody.style.setProperty('--my', `${((ny + 0.5) * 100).toFixed(0)}%`);
 });
 const endTearPointer = e => {
  if (tearPointerId !== e.pointerId) return;
  tearPointerId = null;
  if (tearMoved && packPhase === 'tearing') {
   packPhase = 'sealed';
   packStage.dataset.phase = 'sealed';
   packStage.style.setProperty('--tear', '0');
  }
 };
 packStage.addEventListener('pointerup', endTearPointer);
 packStage.addEventListener('pointercancel', endTearPointer);
 packStage.addEventListener('pointerleave', () => {
  packBody.style.setProperty('--ry', '0deg');
  packBody.style.setProperty('--rx', '0deg');
 });
 interestsSlot.addEventListener('click', e => {
  if (e.target.closest('a,button')) return;
  if (tearMoved) { tearMoved = false; return; }
  ripAndOpenPack();
 });
 packStage.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ripAndOpenPack(); }
 });

 // 7. [右上] 落位首页三层 3D 外框与放大回全屏按钮（已按要求移除右下双圆点切换条）
 const homeBack = root.querySelector('#hub-home-back');
 const homeCtrl = root.querySelector('#hub-home-controls');
 const homeExpandBtn = root.querySelector('[data-hub-home-expand]');
 homeExpandBtn?.addEventListener('click', () => { hubSfx.enter(); onExpandHome?.(); });
 homeExpandBtn?.addEventListener('pointerenter', e => {
  if (e.pointerType === 'mouse') hubSfx.focus('home');
  root.classList.add('is-home-hovered');
  document.documentElement.dataset.hubHomeHover = '1';
  setFocus('home');
 });
 homeExpandBtn?.addEventListener('pointerleave', () => {
  root.classList.remove('is-home-hovered');
  delete document.documentElement.dataset.hubHomeHover;
  if (activeFocus === 'home') setFocus(null);
 });

 // 8. [右下] 航程未尽：完整复用终章 5 幕自动循环巡礼（黑夜雨夜 → 星空流星 → 破晓云开 → 极光雪夜 → 紫绘终幕与 4 大彩蛋）
 const finaleSlot = root.querySelector('[data-slot="finale"]');
 const skyCanvas = finaleSlot.querySelector('.hub-finale-sky');
 const stageCanvas = finaleSlot.querySelector('.hub-finale-stage');
 const finaleActEl = finaleSlot.querySelector('[data-finale-act]');
 let sky = null, stage = null, meteors = null, weather = null, eggs = null;
 let finaleHovered = false, finaleFrame = 0, fLast = 0, fDraw = 0, tourElapsed = 5.2, lastActName = '';
 const finaleState = createWorldState();
 finaleState.director.mode = 'auto';
 finaleState.motion.shipX = WORLD_METRICS.shipX;
 const fPayload = { width: 400, height: 300, time: 0, travel: 0, delta: 0 };

 try {
  sky = createSky(skyCanvas);
 } catch (err) {
  console.warn('航程 WebGL2 云海降级为 2D 巡礼画布', err);
  showWebglFallbackNotice();
  finaleSlot.querySelector('.hub-finale-tile')?.classList.add('is-fallback');
 }
 try {
  stage = createStage(stageCanvas);
  meteors = createMeteors(finaleState);
  weather = createWeather(finaleState);
  eggs = createEggs(finaleState, null, null, null, { interactive: false });
 } catch (err) {
  console.warn('航程 2D 舞台初始化降级', err);
 }

 function stepFinaleTour(dt) {
  tourElapsed = (tourElapsed + dt) % FINALE_LOOP_SEC;
  // 34s~36s 平滑过渡回黑夜雨夜（0s），保证无限循环零跳变
  const rawTour = tourElapsed >= 34 ? getTourFrame(0) : getTourFrame(tourElapsed);
  const blend = dt === 0 ? 1 : 1 - Math.exp(-dt * (tourElapsed >= 34 ? 2.4 : 4.2));
  finaleState.director.elapsed = tourElapsed;
  finaleState.director.act = rawTour.act;
  for (const k of FINALE_STYLE_KEYS) finaleState.style[k] += (rawTour[k] - finaleState.style[k]) * blend;
  for (const k of FINALE_WEATHER_KEYS) finaleState.weather[k] += (rawTour[k] - finaleState.weather[k]) * blend;
  for (const k of FINALE_CLOUD_KEYS) finaleState.clouds[k] += (rawTour.scenery[k] - finaleState.clouds[k]) * blend;
  for (const k of FINALE_BACKDROP_KEYS) finaleState.backdrop[k] += (rawTour.scenery[k] - finaleState.backdrop[k]) * blend;
  finaleState.style.violet += ((rawTour.violetMix ?? rawTour.violet) - finaleState.style.violet) * blend;
  finaleState.style.wave = tourElapsed >= 34 ? 0 : (rawTour.wave || 0);
  finaleState.style.waveX = rawTour.waveX || 0;
  for (const [k, on] of Object.entries(rawTour.eggs)) finaleState.easterEggs[k] = Boolean(on);
  finaleState.motion.shipX = WORLD_METRICS.shipX;
  updatePalette(finaleState);
  const actLabel = ACT_NAMES[rawTour.act] || '';
  if (finaleActEl && actLabel && actLabel !== lastActName) {
   lastActName = actLabel;
   finaleActEl.textContent = actLabel;
  }
 }

 function renderFinaleOnce(dt, tourDt = dt) {
  if (!stage) return;
  fPayload.delta = dt;
  fPayload.time += dt;
  stepFinaleTour(tourDt);
  fPayload.travel += dt * finaleState.clouds.speed;
  const ctxObj = { state: finaleState, frame: fPayload, context: stage.context };
  weather?.update?.(ctxObj);
  eggs?.update?.(ctxObj);
  meteors?.update?.(ctxObj);
  if (sky && !finaleLost) sky.render(ctxObj);
  stage.clear(fPayload);
  weather?.render?.(ctxObj, 'backdrop');
  eggs?.render?.(ctxObj, 'backdrop');
  stage.renderObjects(ctxObj);
  weather?.render?.(ctxObj, 'atmosphere');
  meteors?.render?.(ctxObj, 'atmosphere');
  eggs?.render?.(ctxObj, 'atmosphere');
  stage.renderForeground(ctxObj);
  weather?.render?.(ctxObj, 'overlay');
  meteors?.render?.(ctxObj, 'overlay');
  fPayload.delta = 0;
 }
 function resizeFinale() {
  if (!stage) return;
  // 读取未透视缩窄的 CSS 布局像素，保证 3D rotateY 倾斜下云海/雪山/湖面仍全分辨率高清渲染
  const w = (skyCanvas.clientWidth || stageCanvas.clientWidth || layout?.slots.finale.box.w || 0);
  const h = (skyCanvas.clientHeight || stageCanvas.clientHeight || layout?.slots.finale.box.h || 0);
  if (w < 2 || h < 2) return;
  fPayload.width = w; fPayload.height = h;
  if (sky && !finaleLost) sky.resize(w, h);
  stage.resize(w, h);
  renderFinaleOnce(0, 0);
 }
 resizers.push(resizeFinale);
 function tickFinale(now) {
  finaleFrame = 0;
  if (paused || document.hidden || reduced.matches || !stage) return;
  const interval = finaleHovered ? 16 : 33;
  if (now - fDraw >= interval) {
   const rawSec = (now - (fLast || now)) / 1000;
   const dt = Math.min(0.06, Math.max(0.008, rawSec));
   const tourDt = Math.min(0.45, Math.max(0.008, rawSec));
   fLast = now; fDraw = now;
   renderFinaleOnce(dt, tourDt);
  }
  finaleFrame = requestAnimationFrame(tickFinale);
 }

 const canvasObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
  for (const entry of entries) {
   if (entry.target === skyCanvas) resizeFinale();
   else if (entry.target === rootsCanvas) { resizeLeaves(); redwoodApi?.resize?.(); }
  }
 }) : null;
 canvasObserver?.observe(skyCanvas);
 canvasObserver?.observe(rootsCanvas);

 finaleSlot.addEventListener('pointerenter', () => { finaleHovered = true; meteors?.spawnMeteor?.(); });
 finaleSlot.addEventListener('pointerleave', () => { finaleHovered = false; });
 finaleSlot.addEventListener('click', e => {
  if (e.target.closest('a,button')) return;
  const finaleBox = layout?.slots.finale.box;
  fx.spawnCrossScreenMeteor(finaleBox);
  hubSfx.meteor(finaleBox ? (finaleBox.x + finaleBox.w / 2) / innerWidth : undefined);
  meteors?.spawnMeteor?.();
 });

 for (const key of ['stars', 'roots', 'interests', 'finale']) {
  const el = root.querySelector(`[data-slot="${key}"]`);
  el?.addEventListener('pointerenter', e => { setFocus(key); if (e.pointerType === 'mouse') hubSfx.focus(key); });
  el?.addEventListener('pointerleave', () => { if (activeFocus === key) setFocus(null); });
 }

 function applyPoseVars(el, pose) {
  if (!el || !pose) return;
  el.style.setProperty('--ry', `${pose.ry}deg`);
  el.style.setProperty('--rx', `${pose.rx}deg`);
  el.style.setProperty('--tz', `${pose.tz}px`);
  el.style.setProperty('--bx', `${pose.backX}px`);
  el.style.setProperty('--by', `${pose.backY}px`);
  el.style.setProperty('--ux', `${pose.uiX}px`);
  el.style.setProperty('--uy', `${pose.uiY}px`);
 }

 // 布局计算与 5 张 #M01 三层 3D 卡片局部 SVG / objectBoundingBox 裁切同步
 function applyLayout() {
  layout = computeSandboxHubLayout(innerWidth, innerHeight);
  const vb = `0 0 ${layout.width} ${layout.height}`;
  root.querySelector('#hub-overlay-svg')?.setAttribute('viewBox', vb);

  const sBox = layout.sandbox.box;
  const sWrap = root.querySelector('.hub-sandbox-wrap');
  if (sWrap && !layout.compact) {
   sWrap.style.setProperty('--sx', `${sBox.x}px`);
   sWrap.style.setProperty('--sy', `${sBox.y}px`);
   sWrap.style.setProperty('--sw', `${sBox.w}px`);
   sWrap.style.setProperty('--sh', `${sBox.h}px`);
  }

  for (const key of SLOT_KEYS) {
   const spec = layout.slots[key];
   const localVb = `0 0 ${spec.box.w} ${spec.box.h}`;
   root.querySelector(`#hub-path-${key}`)?.setAttribute('d', spec.normPath);
   root.querySelector(`[data-card-back="${key}"]`)?.setAttribute('viewBox', localVb);
   root.querySelector(`[data-card-rim="${key}"]`)?.setAttribute('viewBox', localVb);
   root.querySelector(`[data-card-wire="${key}"]`)?.setAttribute('viewBox', localVb);
   root.querySelector(`[data-back-path="${key}"]`)?.setAttribute('d', spec.localPath);
   root.querySelector(`[data-back-rim="${key}"]`)?.setAttribute('d', spec.localPath);
   root.querySelector(`[data-rim="${key}"]`)?.setAttribute('d', spec.localPath);
   root.querySelector(`[data-rim-glow="${key}"]`)?.setAttribute('d', spec.localPath);
   root.querySelector(`[data-wire-path="${key}"]`)?.setAttribute('d', spec.localPath);

   const slotEl = root.querySelector(`.hub-slot[data-slot="${key}"]`);
   if (slotEl && !layout.compact) {
    slotEl.style.setProperty('--x', `${spec.box.x}px`);
    slotEl.style.setProperty('--y', `${spec.box.y}px`);
    slotEl.style.setProperty('--w', `${spec.box.w}px`);
    slotEl.style.setProperty('--h', `${spec.box.h}px`);
    applyPoseVars(slotEl, spec.pose);
   }
  }

  const hSpec = layout.slots.home;
  for (const el of [homeBack, homeCtrl]) {
   if (el && !layout.compact) {
    el.style.setProperty('--hx', `${hSpec.box.x}px`);
    el.style.setProperty('--hy', `${hSpec.box.y}px`);
    el.style.setProperty('--hw', `${hSpec.box.w}px`);
    el.style.setProperty('--hh', `${hSpec.box.h}px`);
    applyPoseVars(el, hSpec.pose);
   }
  }

  syncPodPosition();
  for (const fn of resizers) fn(layout);
  updateTethers(sandbox.projectAnchors());
  requestAnimationFrame(updatePodBeam);
  return layout;
 }

 let finaleLost = false;
 const onSkyCtxLost = e => {
  e.preventDefault();
  finaleLost = true;
  cancelAnimationFrame(finaleFrame);
  finaleFrame = 0;
 };
 const onSkyCtxRestored = () => {
  finaleLost = false;
  try {
   sky = createSky(skyCanvas);
   resizeFinale();
   if (!paused && !finaleFrame && !reduced.matches) finaleFrame = requestAnimationFrame(tickFinale);
  } catch (err) {
   console.warn('航程 WebGL2 上下文恢复失败', err);
  }
 };
 skyCanvas.addEventListener('webglcontextlost', onSkyCtxLost);
 skyCanvas.addEventListener('webglcontextrestored', onSkyCtxRestored);
 fallBackUntilRestored(skyCanvas, on => {
  finaleSlot.querySelector('.hub-finale-tile')?.classList.toggle('is-fallback', on);
  skyCanvas.classList.toggle('is-fallback', on);
 });

 function setPaused(next) {
  paused = Boolean(next);
  sandbox.setPaused(paused || sandboxHeld);
  fx.setPaused(paused);
  redwoodApi?.setPaused?.(paused);
  musicPlayer.setPaused(paused);
  if (paused) {
   redwoodApi?.setActive(false);
   cancelAnimationFrame(lFrame); lFrame = 0;
   cancelAnimationFrame(finaleFrame); finaleFrame = 0;
   cancelAnimationFrame(podBeamTrackId); podBeamTrackId = 0;
   clearInterval(ambientMeteorTimer); ambientMeteorTimer = 0;
  } else {
   if (rootsHovered) redwoodApi?.setActive(true);
   if (!lFrame && !reduced.matches) {
    lLast = 0; lDraw = 0;
    lFrame = requestAnimationFrame(drawInLeaves);
   }
   if (!finaleFrame && !reduced.matches && stage) {
    resizeFinale();
    fLast = 0; fDraw = 0;
    finaleFrame = requestAnimationFrame(tickFinale);
   }
   requestAnimationFrame(updatePodBeam);
   if (!reduced.matches && !ambientMeteorTimer) {
    ambientMeteorTimer = setInterval(() => {
     if (!paused && !document.hidden) fx.spawnCrossScreenMeteor(layout?.slots.finale.box);
    }, 14500);
   }
  }
 }

 // 慢设备自动降级：中枢第一次落位后先等画面稳定，再测一段帧率，低于阈值才让沙盒进入省电模式；
 // 测量期间若被暂停（滚回山谷），下次落位重测
 let qualityProbe = 'idle';
 function measureFrameRate(durationMs) {
  return new Promise(resolve => {
   let frames = 0, start = 0;
   const step = now => {
    if (!start) start = now; else frames++;
    if (now - start < durationMs) requestAnimationFrame(step);
    else resolve(frames * 1000 / (now - start));
   };
   requestAnimationFrame(step);
  });
 }
 function probeQuality() {
  if (qualityProbe !== 'idle' || reduced.matches) return;
  qualityProbe = 'running';
  setTimeout(async () => {
   if (paused) { qualityProbe = 'idle'; return; }
   const fps = await measureFrameRate(QUALITY_PROBE_MS);
   if (paused) { qualityProbe = 'idle'; return; }
   qualityProbe = 'done';
   if (fps < LOW_FPS_THRESHOLD) {
    sandbox.setLowPower(true);
    root.dataset.quality = 'low';
   }
  }, QUALITY_WARMUP_MS);
 }

 function setSandboxHeld(next) {
  if (sandboxHeld === Boolean(next)) return;
  sandboxHeld = Boolean(next);
  sandbox.setPaused(paused || sandboxHeld);
 }

 function triggerShowcaseMeteor() {
  if (!hasPlayedIntroMeteor && !reduced.matches) {
   hasPlayedIntroMeteor = true;
   setTimeout(() => {
    if (!paused) fx.spawnCrossScreenMeteor(layout?.slots.finale.box);
   }, 950);
  }
 }

 const onPageHide = e => { if (e.persisted) setPaused(true); else dispose(); };
 const onPageShow = e => { if (e.persisted) { applyLayout(); setPaused(false); } };

 function dispose() {
  setPaused(true);
  clearPackTimers();
  canvasObserver?.disconnect();
  clearInterval(starTimer);
  removeEventListener('resize', applyLayout);
  removeEventListener('pagehide', onPageHide);
  removeEventListener('pageshow', onPageShow);
  skyCanvas.removeEventListener('webglcontextlost', onSkyCtxLost);
  skyCanvas.removeEventListener('webglcontextrestored', onSkyCtxRestored);
  redwoodApi?.dispose?.();
  sky?.dispose?.();
  stage?.dispose?.();
  eggs?.dispose?.();
  sandbox.dispose();
  fx.dispose();
 }

 bindExpandNavigation(root, reduced, () => hubSfx.enter());
 applyLayout();
 setPaused(false);
 addEventListener('resize', applyLayout);
 // 刷新或关闭标签页时主动释放全部 WebGL 上下文，同时兼容 bfcache 浏览器前进/后退
 addEventListener('pagehide', onPageHide);
 addEventListener('pageshow', onPageShow);

 return {
  getLayout: () => layout || applyLayout(),
  applyLayout,
  setPaused,
  setSandboxHeld,
  probeQuality,
  syncHomeScene() {},
  triggerShowcaseMeteor,
  dispose
 };
}

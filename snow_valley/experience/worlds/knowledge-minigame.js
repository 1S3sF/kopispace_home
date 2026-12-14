// Cyera-authentic interactive world mini-games (Shield Defend, Constellation Draw, Compass Stop)
// plus staggered 3-card Recap overlay. Pure Canvas 2D + DOM, zero external deps.
import { WORLD_THEMES } from './knowledge-world-builders.js';
import { escapeHtml as esc } from './archive-utils.js';

const STORAGE_KEY = 'star-tree-completed-worlds-v1';

export function getCompletedWorlds() {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function markWorldCompleted(worldId) {
  const set = getCompletedWorlds();
  set.add(worldId);
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...set])); } catch { /* ignore */ }
  return set;
}

export function createCyeraMinigame({ onWorldComplete, onExploreOtherWorlds, onOpenDirectory }) {
  const overlay = document.querySelector('.cyera-game-overlay');
  if (!overlay) return { open() {}, close() {} };

  const introBox = overlay.querySelector('.cyera-game-intro');
  const stageBox = overlay.querySelector('.cyera-game-stage');
  const recapBox = overlay.querySelector('.cyera-recap');
  const canvas = overlay.querySelector('.cyera-game-canvas');
  const ctx = canvas.getContext('2d');
  const statusEl = overlay.querySelector('.cyera-game-prompt');
  const progressDotsEl = overlay.querySelector('.cyera-game-dots');

  let activeWorld = null;
  let activeGroup = null;
  let rafId = 0;
  let running = false;
  let pointer = { x: 0, y: 0, angle: -Math.PI / 2 };
  let gameState = null;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function stopLoop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  function close() {
    stopLoop();
    overlay.hidden = true;
    overlay.classList.remove('is-open');
    introBox.hidden = true;
    stageBox.hidden = true;
    recapBox.hidden = true;
    document.body.classList.remove('game-open');
  }

  function showRecap() {
    stopLoop();
    introBox.hidden = true;
    stageBox.hidden = true;
    const completed = markWorldCompleted(activeWorld);
    onWorldComplete?.(activeWorld, completed);
    const theme = WORLD_THEMES[activeWorld] || WORLD_THEMES.notes;
    const listHtml = (activeGroup?.entries || [])
      .map((entry) => `<li><strong>${esc(entry.shortTitle || entry.title)}</strong><span>${esc(entry.status)}</span></li>`)
      .join('');
    recapBox.querySelector('.recap-grid').innerHTML = `
      <article class="recap-card">
        <div class="recap-visual" style="background:${theme.welcomeGrad}">
          <span class="recap-badge-box" aria-hidden="true">✦</span>
        </div>
        <h3>${esc(theme.title)} · 探索完成</h3>
        <p>${esc(theme.welcomeDesc)}</p>
      </article>
      <article class="recap-card">
        <div class="recap-kicker">本星域已收录主题</div>
        <ul class="recap-list">${listHtml}</ul>
      </article>
      <article class="recap-card recap-card-center">
        <h3>继续深入阅读</h3>
        <p>所有主题都可以在全部主题目录中直接打开阅读。</p>
        <button type="button" class="cyera-btn-dark recap-open-dir">打开全部目录</button>
      </article>
    `;
    recapBox.querySelector('.recap-open-dir')?.addEventListener('click', () => {
      close();
      onOpenDirectory?.();
    });
    recapBox.hidden = false;
    requestAnimationFrame(() => recapBox.classList.add('is-shown'));
  }

  function drawDots(done, total) {
    progressDotsEl.innerHTML = Array.from({ length: total }, (_, i) =>
      `<i class="${i < done ? 'is-done' : ''}"></i>`
    ).join('');
  }

  function initShieldGame() {
    const total = 5;
    gameState = {
      kind: 'shield',
      blocked: 0,
      total,
      spawnTimer: 0.4,
      rocks: [],
      sparks: [],
      pulse: 0,
    };
    statusEl.textContent = '移动光标旋转绿色护盾，挡下飞来的碎岩';
    drawDots(0, total);
  }

  function initConstellationGame() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * 0.5;
    const cy = h * 0.46;
    const stars = [
      { x: cx - 190, y: cy - 75 },
      { x: cx - 55, y: cy + 55 },
      { x: cx + 75, y: cy - 95 },
      { x: cx + 205, y: cy + 30 },
    ];
    gameState = { kind: 'constellation', stars, lit: 1, total: stars.length, sparks: [] };
    statusEl.textContent = '顺次点击发光星点，连结完整星图';
    drawDots(1, stars.length);
  }

  function initCompassGame() {
    gameState = {
      kind: 'compass',
      angle: 0,
      speed: 2.35,
      targetAngle: -Math.PI * 0.35,
      zoneHalf: 0.34,
      hits: 0,
      total: 3,
      flash: 0,
    };
    statusEl.textContent = '指针掠过绿色区域时，点击画面或按空格锁定';
    drawDots(0, 3);
  }

  function stepShield(dt, w, h) {
    const cx = w * 0.5;
    const cy = h * 0.48;
    const orbitR = Math.min(w, h) * 0.2;
    const shieldSpan = 0.72;
    pointer.angle = Math.atan2(pointer.y - cy, pointer.x - cx);

    gameState.spawnTimer -= dt;
    if (gameState.spawnTimer <= 0 && gameState.rocks.length < 3) {
      const a = Math.random() * Math.PI * 2;
      const dist = Math.max(w, h) * 0.46;
      gameState.rocks.push({
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a) * dist,
        angle: a,
        speed: 190 + gameState.blocked * 24,
        rot: Math.random() * 6,
        size: 16 + Math.random() * 8,
      });
      gameState.spawnTimer = 1.05;
    }

    // Draw dashed orbit ring
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.arc(cx, cy, orbitR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Draw cel-shaded pink crystal obelisk at center (1:1 Cyera step_101)
    ctx.save();
    ctx.translate(cx, cy);
    const scale = 1 + gameState.pulse * 0.08;
    ctx.scale(scale, scale);
    ctx.fillStyle = '#f9c2fc';
    ctx.strokeStyle = '#160923';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -88);
    ctx.lineTo(30, -56);
    ctx.lineTo(34, 82);
    ctx.lineTo(-34, 82);
    ctx.lineTo(-30, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Right faceted highlight
    ctx.fillStyle = '#e787f8';
    ctx.beginPath();
    ctx.moveTo(0, -88);
    ctx.lineTo(30, -56);
    ctx.lineTo(34, 82);
    ctx.lineTo(6, 82);
    ctx.lineTo(10, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Neon lime shield arc
    ctx.save();
    ctx.strokeStyle = '#7bf583';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#7bf583';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, orbitR, pointer.angle - shieldSpan, pointer.angle + shieldSpan);
    ctx.stroke();
    ctx.restore();

    // Update rocks
    for (let i = gameState.rocks.length - 1; i >= 0; i--) {
      const r = gameState.rocks[i];
      const dx = cx - r.x;
      const dy = cy - r.y;
      const dist = Math.hypot(dx, dy);
      r.x += (dx / dist) * r.speed * dt;
      r.y += (dy / dist) * r.speed * dt;
      r.rot += dt * 2.2;

      if (dist <= orbitR + 12 && dist >= orbitR - 22) {
        const rockAngle = Math.atan2(r.y - cy, r.x - cx);
        let diff = Math.atan2(Math.sin(rockAngle - pointer.angle), Math.cos(rockAngle - pointer.angle));
        if (Math.abs(diff) <= shieldSpan + 0.18) {
          gameState.blocked += 1;
          gameState.pulse = 1;
          drawDots(gameState.blocked, gameState.total);
          statusEl.textContent = gameState.blocked >= gameState.total ? '护盾稳定！晶柱已守护' : `继续守护 · ${gameState.blocked} / ${gameState.total}`;
          for (let s = 0; s < 10; s++) {
            const sa = rockAngle + (Math.random() - 0.5) * 1.4;
            gameState.sparks.push({ x: r.x, y: r.y, vx: Math.cos(sa) * 160, vy: Math.sin(sa) * 160, life: 0.45 });
          }
          gameState.rocks.splice(i, 1);
          if (gameState.blocked >= gameState.total) {
            setTimeout(showRecap, 420);
          }
          continue;
        }
      }
      if (dist < 38) {
        gameState.rocks.splice(i, 1);
        continue;
      }

      // Draw cel-shaded obsidian asteroid
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.fillStyle = '#361759';
      ctx.strokeStyle = '#160923';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let v = 0; v < 7; v++) {
        const va = (v / 7) * Math.PI * 2;
        const vr = r.size * (v % 2 ? 0.78 : 1.06);
        if (v === 0) ctx.moveTo(Math.cos(va) * vr, Math.sin(va) * vr);
        else ctx.lineTo(Math.cos(va) * vr, Math.sin(va) * vr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    gameState.pulse = Math.max(0, gameState.pulse - dt * 3);
    for (let i = gameState.sparks.length - 1; i >= 0; i--) {
      const sp = gameState.sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) { gameState.sparks.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(123,245,131,${sp.life * 2})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function stepConstellation(dt) {
    const { stars, lit } = gameState;
    // Draw connected glowing lines
    ctx.save();
    ctx.strokeStyle = '#7bf583';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    for (let i = 0; i < lit; i++) {
      if (i === 0) ctx.moveTo(stars[i].x, stars[i].y);
      else ctx.lineTo(stars[i].x, stars[i].y);
    }
    ctx.stroke();
    ctx.restore();

    // Pointer guide line to next star
    if (lit < stars.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(stars[lit - 1].x, stars[lit - 1].y);
      ctx.lineTo(pointer.x, pointer.y);
      ctx.stroke();
      ctx.restore();
    }

    stars.forEach((s, i) => {
      const isLit = i < lit;
      const isNext = i === lit;
      ctx.save();
      if (isNext) {
        ctx.strokeStyle = '#7bf583';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 26 + Math.sin(performance.now() * 0.006) * 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = isLit ? '#7bf583' : '#fbfbfb';
      ctx.strokeStyle = '#160923';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, isLit ? 12 : 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  function stepCompass(dt, w, h) {
    const cx = w * 0.5;
    const cy = h * 0.48;
    const r = Math.min(w, h) * 0.19;
    gameState.angle = (gameState.angle + gameState.speed * dt) % (Math.PI * 2);
    gameState.flash = Math.max(0, gameState.flash - dt * 3);

    // Outer dashed ring
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Target green arc
    ctx.save();
    ctx.strokeStyle = '#7bf583';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, gameState.targetAngle - gameState.zoneHalf, gameState.targetAngle + gameState.zoneHalf);
    ctx.stroke();
    ctx.restore();

    // Sweeping compass needle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(gameState.angle);
    ctx.fillStyle = '#fbfbfb';
    ctx.strokeStyle = '#160923';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r - 12, 0);
    ctx.lineTo(-22, -10);
    ctx.lineTo(-22, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function handleStageTrigger(clientX, clientY) {
    if (!running || !gameState) return;
    if (gameState.kind === 'constellation') {
      const next = gameState.stars[gameState.lit];
      if (next && Math.hypot(clientX - next.x, clientY - next.y) < 58) {
        gameState.lit += 1;
        drawDots(gameState.lit, gameState.total);
        if (gameState.lit >= gameState.total) {
          statusEl.textContent = '星图已连结完成！';
          setTimeout(showRecap, 420);
        }
      }
    } else if (gameState.kind === 'compass') {
      const diff = Math.atan2(Math.sin(gameState.angle - gameState.targetAngle), Math.cos(gameState.angle - gameState.targetAngle));
      if (Math.abs(diff) <= gameState.zoneHalf + 0.14) {
        gameState.hits += 1;
        gameState.flash = 1;
        gameState.targetAngle = (gameState.targetAngle + 1.85) % (Math.PI * 2);
        gameState.speed += 0.35;
        drawDots(gameState.hits, gameState.total);
        statusEl.textContent = gameState.hits >= gameState.total ? '星盘校准完成！' : `校准成功 · ${gameState.hits} / ${gameState.total}`;
        if (gameState.hits >= gameState.total) setTimeout(showRecap, 420);
      } else {
        statusEl.textContent = '稍早或稍晚，等待指针掠过绿色区间再锁定';
      }
    }
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - (loop.last || now)) * 0.001);
    loop.last = now;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    if (gameState?.kind === 'shield') stepShield(dt, w, h);
    else if (gameState?.kind === 'constellation') stepConstellation(dt);
    else if (gameState?.kind === 'compass') stepCompass(dt, w, h);
    rafId = requestAnimationFrame(loop);
  }

  function beginGame() {
    introBox.hidden = true;
    stageBox.hidden = false;
    resizeCanvas();
    const challenge = WORLD_THEMES[activeWorld]?.challenge;
    if (challenge?.kind === 'constellation') initConstellationGame();
    else if (challenge?.kind === 'compass') initCompassGame();
    else initShieldGame();
    running = true;
    loop.last = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function open(worldId, group) {
    activeWorld = worldId;
    activeGroup = group;
    const theme = WORLD_THEMES[worldId] || WORLD_THEMES.notes;
    introBox.querySelector('.game-intro-art').style.background = theme.welcomeGrad;
    introBox.querySelector('.game-intro-title').textContent = theme.challenge.title;
    introBox.querySelector('.game-intro-desc').textContent = theme.challenge.desc;
    overlay.hidden = false;
    introBox.hidden = false;
    stageBox.hidden = true;
    recapBox.hidden = true;
    recapBox.classList.remove('is-shown');
    document.body.classList.add('game-open');
    requestAnimationFrame(() => overlay.classList.add('is-open'));
  }

  overlay.querySelector('.game-begin-btn')?.addEventListener('click', beginGame);
  overlay.querySelector('.game-skip-intro')?.addEventListener('click', showRecap);
  overlay.querySelector('.game-skip-btn')?.addEventListener('click', showRecap);
  overlay.querySelector('.recap-explore-other')?.addEventListener('click', () => {
    close();
    onExploreOtherWorlds?.();
  });
  overlay.querySelector('.game-close-btn')?.addEventListener('click', close);

  canvas.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  });
  canvas.addEventListener('click', (e) => handleStageTrigger(e.clientX, e.clientY));
  window.addEventListener('keydown', (e) => {
    if (overlay.hidden) return;
    if (e.key === 'Escape') { close(); return; }
    if (e.key === ' ' && running && gameState?.kind === 'compass') {
      e.preventDefault();
      handleStageTrigger(window.innerWidth * 0.5, window.innerHeight * 0.5);
    }
  });
  window.addEventListener('resize', () => { if (running) resizeCanvas(); });

  return { open, close };
}

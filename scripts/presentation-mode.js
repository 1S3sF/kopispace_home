/* ============================================================
   KopiSpace Interview Presentation Mode Controller (Plan A)
   Self-contained, zero-dependency storyboard playback for
   2-3 minute screen-share self-introductions with sandbox sync.
   SRP-compliant: every function <= 40 lines, <= 3 params.
   ============================================================ */

(function initPresentationMode() {
  const TICK_INTERVAL_MS = 100;
  const SCROLL_TOP_OFFSET_PX = 96;
  const WHEEL_IGNORE_WINDOW_MS = 950;
  const AUTO_START_DELAY_MS = 600;
  const SECONDS_PER_MINUTE = 60;

  const STORYBOARD_CUES = Object.freeze([
    { id: 'hero', label: '开场身份 · 多模态 AI 训练师', target: '#identity', durationSec: 6, scrollTop: true },
    { id: 'r2v-1', label: 'R2V 构建 · 01 四种数据解耦', target: '#spotlightR2v', click: '[data-r2v-stage="0"]', r2vStageIndex: 0, durationSec: 8 },
    { id: 'r2v-2', label: 'R2V 构建 · 02 VLM 预标精修', target: '#spotlightR2v', click: '[data-r2v-stage="1"]', r2vStageIndex: 1, durationSec: 8 },
    { id: 'r2v-3', label: 'R2V 构建 · 03 质检 43%→89%', target: '#spotlightR2v', click: '[data-r2v-stage="2"]', r2vStageIndex: 2, durationSec: 8 },
    { id: 't2v-1', label: 'T2V 评测 · 01 五维分层基准', target: '#spotlightT2v', click: '[data-t2v-mode="0"]', durationSec: 8 },
    { id: 't2v-2', label: 'T2V 评测 · 02 双盲 GSB 对标', target: '#spotlightT2v', click: '[data-t2v-mode="1"]', durationSec: 7 },
    { id: 'cap-1', label: 'T2V 标注 · 镜头语言与精标', target: '#spotlightCaption', click: '[data-caption-tab="0"]', durationSec: 7 },
    { id: 'tool-1', label: '工具自研 · 01 序衡 EvalStudio', target: '#spotlightTools', click: '[data-workflow-tab="0"]', durationSec: 5 },
    { id: 'tool-2', label: '工具自研 · 03 双盲汇总管线', target: '#spotlightTools', click: '[data-workflow-tab="2"]', durationSec: 5 },
    { id: 'craft', label: '核心优势 · 画面审美与双视角', target: '#focus', durationSec: 5 },
    { id: 'end', label: '收尾 · 欢迎交流与追问', target: '#contact', durationSec: 5 }
  ]);

  const TOTAL_DURATION_SEC = STORYBOARD_CUES.reduce(function sumDur(acc, cue) {
    return acc + cue.durationSec;
  }, 0);

  const presentState = {
    active: false,
    paused: false,
    loopEnabled: true,
    cueIndex: 0,
    cueElapsedMs: 0,
    timerId: null,
    ignoreWheelUntil: 0,
    lastTargetSelector: ''
  };

  function formatClock(totalSeconds) {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const mins = String(Math.floor(safe / SECONDS_PER_MINUTE)).padStart(2, '0');
    const secs = String(safe % SECONDS_PER_MINUTE).padStart(2, '0');
    return mins + ':' + secs;
  }

  function computeTotalElapsedSec() {
    let elapsed = 0;
    for (let i = 0; i < presentState.cueIndex; i += 1) {
      elapsed += STORYBOARD_CUES[i].durationSec;
    }
    return Math.min(TOTAL_DURATION_SEC, elapsed + presentState.cueElapsedMs / 1000);
  }

  function clearFocusHighlight() {
    document.querySelectorAll('.is-presenting-focus').forEach(function drop(el) {
      el.classList.remove('is-presenting-focus');
    });
  }

  function scrollCueIntoView(cue) {
    presentState.ignoreWheelUntil = Date.now() + WHEEL_IGNORE_WINDOW_MS;
    if (cue.scrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const targetEl = document.querySelector(cue.target);
    if (!targetEl) { return; }
    const rectTop = targetEl.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: Math.max(0, rectTop - SCROLL_TOP_OFFSET_PX), behavior: 'smooth' });
  }

  function applyCueFocusAndAction(cue) {
    clearFocusHighlight();
    const targetEl = document.querySelector(cue.target);
    if (targetEl && !cue.scrollTop) {
      targetEl.classList.add('is-presenting-focus');
    }
    if (cue.click) {
      const trigger = document.querySelector(cue.click);
      if (trigger instanceof HTMLElement) { trigger.click(); }
    }
    if (cue.target !== presentState.lastTargetSelector || cue.scrollTop) {
      scrollCueIntoView(cue);
      presentState.lastTargetSelector = cue.target;
    }
  }

  function resolveCueLabel(cue) {
    const config = window.PORTFOLIO_CONFIG;
    if (!config || !Array.isArray(config.R2V_TRACKS)) {
      return cue.label;
    }
    const activeId = document.documentElement.getAttribute('data-active-r2v-track') || 'full';
    const track = config.R2V_TRACKS.find(function match(item) {
      return item.id === activeId;
    }) || config.R2V_TRACKS[0];
    if (cue.id === 'hero' && track.heroCueLabel) {
      return track.heroCueLabel;
    }
    if (typeof cue.r2vStageIndex === 'number' && track.stages[cue.r2vStageIndex]) {
      return track.stages[cue.r2vStageIndex].cueLabel;
    }
    return cue.label;
  }

  function renderDockStatus() {
    const cue = STORYBOARD_CUES[presentState.cueIndex] || STORYBOARD_CUES[0];
    const activeLabel = resolveCueLabel(cue);
    const indexEl = document.getElementById('presentCueIndex');
    const titleEl = document.getElementById('presentCueTitle');
    const clockEl = document.getElementById('presentClock');
    const fillEl = document.getElementById('presentProgressFill');
    const playBtn = document.getElementById('presentPlayPauseBtn');
    const loopBtn = document.getElementById('presentLoopBtn');
    if (indexEl) {
      indexEl.textContent = String(presentState.cueIndex + 1).padStart(2, '0') + '/' + String(STORYBOARD_CUES.length).padStart(2, '0');
    }
    if (titleEl) {
      titleEl.textContent = presentState.paused ? activeLabel + '（已暂停）' : activeLabel;
    }
    if (clockEl) {
      clockEl.textContent = formatClock(computeTotalElapsedSec()) + ' / ' + formatClock(TOTAL_DURATION_SEC);
    }
    if (fillEl) {
      const pct = Math.min(100, (computeTotalElapsedSec() / TOTAL_DURATION_SEC) * 100);
      fillEl.style.width = pct.toFixed(1) + '%';
    }
    if (playBtn) {
      playBtn.textContent = presentState.paused ? '▶' : '⏸';
      playBtn.setAttribute('aria-label', presentState.paused ? '继续演讲播放' : '暂停演讲播放');
    }
    if (loopBtn) {
      loopBtn.classList.toggle('is-active', presentState.loopEnabled);
      loopBtn.setAttribute('aria-pressed', String(presentState.loopEnabled));
    }
  }

  function jumpToCue(nextIndex) {
    const count = STORYBOARD_CUES.length;
    presentState.cueIndex = ((nextIndex % count) + count) % count;
    presentState.cueElapsedMs = 0;
    applyCueFocusAndAction(STORYBOARD_CUES[presentState.cueIndex]);
    renderDockStatus();
  }

  function hasOpenOverlay() {
    const drawer = document.getElementById('caseDrawer');
    const modal = document.getElementById('articleModal');
    return Boolean((drawer && drawer.classList.contains('is-open')) || (modal && modal.classList.contains('is-open')));
  }

  function advanceTimerTick() {
    if (!presentState.active || presentState.paused || document.hidden) { return; }
    if (hasOpenOverlay()) {
      presentState.paused = true;
      renderDockStatus();
      return;
    }
    const cue = STORYBOARD_CUES[presentState.cueIndex];
    presentState.cueElapsedMs += TICK_INTERVAL_MS;
    if (presentState.cueElapsedMs >= cue.durationSec * 1000) {
      if (presentState.cueIndex + 1 < STORYBOARD_CUES.length) {
        jumpToCue(presentState.cueIndex + 1);
      } else if (presentState.loopEnabled) {
        presentState.lastTargetSelector = '';
        jumpToCue(0);
      } else {
        presentState.paused = true;
        presentState.cueElapsedMs = cue.durationSec * 1000;
      }
    }
    renderDockStatus();
  }

  function syncTopTriggerButton() {
    const topBtn = document.getElementById('presentToggleBtn');
    if (topBtn) {
      topBtn.classList.toggle('is-presenting', presentState.active);
      topBtn.setAttribute('aria-pressed', String(presentState.active));
    }
  }

  function startPresentation() {
    const dock = document.getElementById('presentationDock');
    presentState.active = true;
    presentState.paused = false;
    presentState.lastTargetSelector = '';
    document.body.classList.add('is-presenting');
    if (dock) { dock.classList.add('is-open'); dock.setAttribute('aria-hidden', 'false'); }
    syncTopTriggerButton();
    clearInterval(presentState.timerId);
    presentState.timerId = setInterval(advanceTimerTick, TICK_INTERVAL_MS);
    jumpToCue(0);
  }

  function stopPresentation() {
    const dock = document.getElementById('presentationDock');
    presentState.active = false;
    presentState.paused = false;
    presentState.lastTargetSelector = '';
    clearInterval(presentState.timerId);
    presentState.timerId = null;
    clearFocusHighlight();
    document.body.classList.remove('is-presenting');
    if (dock) { dock.classList.remove('is-open'); dock.setAttribute('aria-hidden', 'true'); }
    syncTopTriggerButton();
  }

  function togglePause() {
    if (!presentState.active) { return; }
    presentState.paused = !presentState.paused;
    renderDockStatus();
  }

  function handlePresentationClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) { return; }
    if (target.closest('#presentToggleBtn') || target.closest('[data-start-present]')) {
      if (presentState.active) { stopPresentation(); } else { startPresentation(); }
      return;
    }
    if (!presentState.active) { return; }
    if (target.closest('button[data-r2v-track]')) { setTimeout(renderDockStatus, 0); return; }
    if (target.closest('#presentPlayPauseBtn')) { togglePause(); return; }
    if (target.closest('#presentPrevBtn')) { jumpToCue(presentState.cueIndex - 1); return; }
    if (target.closest('#presentNextBtn')) { jumpToCue(presentState.cueIndex + 1); return; }
    if (target.closest('#presentLoopBtn')) {
      presentState.loopEnabled = !presentState.loopEnabled;
      renderDockStatus();
      return;
    }
    if (target.closest('#presentExitBtn')) { stopPresentation(); }
  }

  function handlePresentationKeydown(event) {
    if (!presentState.active) { return; }
    if (event.key === 'Escape') { stopPresentation(); return; }
    if (event.key === ' ') {
      event.preventDefault();
      togglePause();
      return;
    }
    if (event.key === 'ArrowRight') { event.preventDefault(); jumpToCue(presentState.cueIndex + 1); return; }
    if (event.key === 'ArrowLeft') { event.preventDefault(); jumpToCue(presentState.cueIndex - 1); }
  }

  function pauseOnManualScroll() {
    if (!presentState.active || presentState.paused) { return; }
    if (Date.now() < presentState.ignoreWheelUntil) { return; }
    presentState.paused = true;
    renderDockStatus();
  }

  function checkAutoStartQuery() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('present') === '1') {
        setTimeout(startPresentation, AUTO_START_DELAY_MS);
      }
    } catch (err) {
      presentState.active = false;
    }
  }

  document.addEventListener('click', handlePresentationClick);
  document.addEventListener('keydown', handlePresentationKeydown);
  window.addEventListener('wheel', pauseOnManualScroll, { passive: true });
  window.addEventListener('touchstart', pauseOnManualScroll, { passive: true });
  checkAutoStartQuery();
})();

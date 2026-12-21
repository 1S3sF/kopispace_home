/* ============================================================
   KopiSpace Site Chrome, Dual-Email Privacy, Role Switcher,
   Floating Guide & Motion Toggles (particles live in ambient-particles.js)
   SRP-compliant: every function <= 40 lines, <= 3 params.
   ============================================================ */

(function initSiteChromeController() {
  const CONFIG = window.PORTFOLIO_CONFIG;
  if (!CONFIG) {
    return;
  }

  const THEME_STORAGE_KEY = 'kopispace-theme-v2';
  const TOAST_DURATION_MS = 4500;
  const FULL_PERCENT = 100;
  const SCROLL_SPY_OFFSET = 150;

  let toastTimerId = null;

  const motionState = {
    particles: true,
    scene: true,
    allPaused: false
  };

  function showToastMessage(messageText) {
    const toastEl = document.getElementById('toastBanner');
    if (!toastEl) {
      return;
    }
    toastEl.textContent = messageText;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimerId);
    toastTimerId = setTimeout(function hideToast() {
      toastEl.classList.remove('is-visible');
    }, TOAST_DURATION_MS);
  }

  function applyThemeMode(themeName, shouldPersist) {
    document.documentElement.setAttribute('data-theme', themeName);
    const labelEl = document.getElementById('themeModeLabel');
    if (labelEl) {
      labelEl.textContent = themeName === 'dark' ? '暖白' : '黑金';
    }
    if (shouldPersist) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, themeName);
      } catch (err) {
        showToastMessage('主题已切换（当前环境未开启本地存储）');
      }
    }
  }

  function switchHeroRole(roleIndex) {
    const activeRole = CONFIG.HERO_ROLES[roleIndex] || CONFIG.HERO_ROLES[0];
    const summaryEl = document.getElementById('roleDetailSummary');
    const metricsEl = document.getElementById('roleDetailMetrics');
    if (summaryEl) { summaryEl.textContent = activeRole.summary; }
    if (metricsEl) {
      metricsEl.innerHTML = activeRole.metrics.map(function mapMetric(item) {
        return '<span class="pill-badge mono">' + item + '</span>';
      }).join('');
    }
    document.querySelectorAll('[data-hero-role]').forEach(function syncRole(btn, idx) {
      const selected = idx === roleIndex;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', String(selected));
    });
  }

  function fallbackClipboardCopy(textValue) {
    const area = document.createElement('textarea');
    area.value = textValue;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  }

  async function copyPublicEmail() {
    const email = CONFIG.PUBLIC_EMAIL;
    const copyBtn = document.getElementById('copyPublicEmailBtn');
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(email);
      } else {
        fallbackClipboardCopy(email);
      }
    } catch (err) {
      fallbackClipboardCopy(email);
    }
    if (copyBtn) {
      copyBtn.textContent = '已复制 ✓';
      setTimeout(function restoreBtnText() { copyBtn.textContent = '复制邮箱'; }, TOAST_DURATION_MS);
    }
    showToastMessage('已复制公网联系邮箱：' + email);
  }

  function syncScrollIndicators() {
    const docEl = document.documentElement;
    const maxScroll = docEl.scrollHeight - docEl.clientHeight;
    const ratio = maxScroll > 0 ? (window.scrollY / maxScroll) * FULL_PERCENT : 0;
    const barEl = document.getElementById('scrollProgressBar');
    if (barEl) {
      barEl.style.width = Math.min(FULL_PERCENT, Math.max(0, ratio)).toFixed(1) + '%';
    }
    let currentId = 'identity';
    const triggerLine = window.scrollY + SCROLL_SPY_OFFSET;
    document.querySelectorAll('section[id]').forEach(function checkSec(sec) {
      if (sec.offsetTop <= triggerLine) { currentId = sec.id; }
    });
    document.querySelectorAll('.primary-nav .nav-item, .editorial-rail--left .rail-dot').forEach(function updateNav(link) {
      link.classList.toggle('is-active', link.getAttribute('href') === '#' + currentId);
    });
  }

  function syncMotionAttributes() {
    const rootEl = document.documentElement;
    rootEl.setAttribute('data-motion-particles', motionState.particles ? 'on' : 'off');
    rootEl.setAttribute('data-motion-scene', motionState.scene ? 'on' : 'off');
    rootEl.setAttribute('data-motion-all', motionState.allPaused ? 'off' : 'on');
    [
      ['toggleParticlesBtn', motionState.particles],
      ['toggleSceneMotionBtn', motionState.scene],
      ['toggleAllMotionBtn', !motionState.allPaused]
    ].forEach(function updateBtn(pair) {
      const span = document.querySelector('#' + pair[0] + ' [data-motion-state]');
      if (span) { span.textContent = pair[1] ? '运行中' : '已暂停'; }
    });
  }

  function initRevealObserver() {
    if (!('IntersectionObserver' in window)) { return; }
    const blocks = document.querySelectorAll('.reveal-block');
    blocks.forEach(function mark(el) { el.classList.add('is-pending'); });
    const observer = new IntersectionObserver(function onObserve(entries) {
      entries.forEach(function reveal(entry) {
        if (entry.isIntersecting) {
          entry.target.classList.remove('is-pending');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    blocks.forEach(function watch(el) { observer.observe(el); });
  }

  function dispatchMotionMenuClick(target) {
    if (target.closest('#heroMotionToggleBtn') || target.closest('#toggleAllMotionBtn')) {
      motionState.allPaused = !motionState.allPaused;
      syncMotionAttributes();
      showToastMessage(motionState.allPaused ? '已暂停全局微动效' : '已恢复金色微粒与过渡动效');
      return true;
    }
    if (target.closest('#motionSettingsBtn')) {
      const pop = document.getElementById('motionPopover');
      if (pop) { pop.classList.toggle('is-open'); }
      return true;
    }
    if (target.closest('#toggleParticlesBtn')) { motionState.particles = !motionState.particles; syncMotionAttributes(); return true; }
    if (target.closest('#toggleSceneMotionBtn')) { motionState.scene = !motionState.scene; syncMotionAttributes(); return true; }
    return false;
  }

  function closeDismissiblePopovers(target) {
    if (!target.closest('#motionPopover') && !target.closest('#motionSettingsBtn')) {
      const pop = document.getElementById('motionPopover');
      if (pop) { pop.classList.remove('is-open'); }
    }
    if (!target.closest('#kopiPopover') && !target.closest('#kopiGuideTrigger')) {
      const guide = document.getElementById('kopiPopover');
      if (guide) { guide.classList.remove('is-open'); }
    }
  }

  function handleChromeClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) { return; }
    closeDismissiblePopovers(target);
    if (dispatchMotionMenuClick(target)) { return; }
    if (target.closest('#themeToggleBtn')) {
      const curr = document.documentElement.getAttribute('data-theme') || 'dark';
      applyThemeMode(curr === 'dark' ? 'light' : 'dark', true);
      return;
    }
    const roleBtn = target.closest('[data-hero-role]');
    if (roleBtn) { switchHeroRole(Number(roleBtn.getAttribute('data-hero-role')) || 0); return; }
    if (target.closest('#copyPublicEmailBtn')) { copyPublicEmail(); return; }
    if (target.closest('#privateEmailInfoBtn')) {
      showToastMessage('简历专用私网邮箱已脱敏隐藏，完整地址请查阅投递简历或直接联系公网邮箱。');
      return;
    }
    if (target.closest('#kopiGuideTrigger')) {
      const guide = document.getElementById('kopiPopover');
      if (guide) { guide.classList.toggle('is-open'); }
      return;
    }
    const jumpBtn = target.closest('[data-guide-jump]');
    if (jumpBtn) {
      const dest = document.querySelector(jumpBtn.getAttribute('data-guide-jump'));
      if (dest) { dest.scrollIntoView({ behavior: 'smooth' }); }
      return;
    }
    if (target.closest('#backToTopBtn')) { window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  applyThemeMode(document.documentElement.getAttribute('data-theme') || 'dark', false);
  switchHeroRole(0);
  syncMotionAttributes();
  initRevealObserver();
  syncScrollIndicators();
  document.addEventListener('click', handleChromeClick);
  window.addEventListener('scroll', syncScrollIndicators, { passive: true });
})();

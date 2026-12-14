// Cyera 1:1 transitions: Frame-0 loader handoff, interactive 3-beat Orbit Intro,
// GPU-composited coupled two-card filmstrip (Intro <-> Cockpit), Welcome card,
// and spring-smoothed rotating cockpit cursor.
import { WORLD_THEMES } from './knowledge-world-builders.js';
import { createFilmstripEngine, FORWARD_TIMING, REVERSE_TIMING } from './knowledge-filmstrip.js';

const INTRO_BEATS = [
  { left: '零散的笔记飘进星海。', right: '星空树接住每一次落点。', layout: 'paired', durationMs: 4200 },
  { left: '把读过的书与问题连成轨迹。', right: '让思考有脉络可循。', layout: 'paired', durationMs: 4200 },
  { left: '进入巡航舱，\n选择一片星域开始探索。', right: '', layout: 'focus', durationMs: 3000 },
];

const CTA_COLLAPSE_MS = 420;

export function createCyeraTransitions({ webgl, onEnterCockpit, onCockpitReady, onEnterWorldReady }) {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const embedded = () => document.body.classList.contains('embedded');

  const spaceCard = document.querySelector('.cyera-space-card');
  const introLayer = document.querySelector('.cyera-intro-story');
  const cockpit = document.querySelector('.mission-cockpit');
  const welcomeLayer = document.querySelector('.cyera-welcome-layer');
  const filmstrip = createFilmstripEngine();
  const bootStart = performance.now();

  let introTimer = 0;
  let ctaTimer = 0;
  let introActive = false;
  let introBeat = 0;

  function resetIntroLayer() {
    clearTimeout(introTimer);
    clearTimeout(ctaTimer);
    introActive = false;
    document.body.removeAttribute('data-intro');
    if (introLayer) {
      introLayer.classList.remove('is-active', 'is-focus-beat');
      introLayer.hidden = true;
    }
  }

  function dismissLoader(minVisibleMs = 360) {
    if (document.body.dataset.boot !== 'loading') return;
    const remaining = Math.max(0, minVisibleMs - (performance.now() - bootStart));
    setTimeout(() => {
      document.body.dataset.boot = 'ready';
    }, reduced() || embedded() ? 0 : remaining);
  }

  function runFilmstripForward() {
    if (filmstrip.isBusy() || !spaceCard || !cockpit) {
      resetIntroLayer();
      onEnterCockpit();
      return;
    }
    // Match Cyera pull-back composition even when user skips on beat 0 or 1.
    webgl?.setIntroBeat(2);
    introLayer?.classList.add('is-focus-beat');

    filmstrip.play({
      name: 'forward',
      direction: 1,
      timing: FORWARD_TIMING,
      outgoing: [spaceCard, introLayer],
      incoming: [cockpit],
      onPrepare: () => onEnterCockpit({ keepWebGL: true, deferFocus: true }),
      // Freeze WebGL buffer during horizontal slide so GPU dedicates 100% to card compositing.
      onSlideStart: () => webgl?.setPaused(true),
      onOutgoingOffscreen: () => webgl?.setMode('cockpit'),
      onComplete: () => {
        resetIntroLayer();
        webgl?.setPaused(false);
        webgl?.setMode('cockpit');
        onCockpitReady?.();
      },
    });
  }

  function playHomeFilmstripReturn(onCompleteRoute) {
    if (reduced() || embedded() || !spaceCard || !cockpit || filmstrip.isBusy()) {
      onCompleteRoute();
      return;
    }

    filmstrip.play({
      name: 'reverse',
      direction: -1,
      timing: REVERSE_TIMING,
      outgoing: [cockpit],
      incoming: [spaceCard],
      onPrepare: () => {
        // Snap & render one crisp Hero frame, then pause WebGL until the card settles fullscreen.
        webgl?.setPaused(false);
        webgl?.setMode('hero', { snap: true });
        webgl?.renderNow();
        webgl?.setPaused(true);
      },
      onComplete: () => {
        // Hide cockpit synchronously before async history.back() popstate fires -> zero flash.
        cockpit.hidden = true;
        document.body.removeAttribute('data-exploring');
        webgl?.setPaused(false);
        onCompleteRoute();
      },
    });
  }

  function finishIntro(instant = false) {
    clearTimeout(introTimer);
    if (!introActive) return;
    introActive = false;
    if (instant || reduced()) {
      resetIntroLayer();
      onEnterCockpit();
      return;
    }
    runFilmstripForward();
  }

  function cancelAll() {
    filmstrip.cancel();
    webgl?.setPaused(false);
    resetIntroLayer();
  }

  function showIntroBeat(index) {
    if (!introLayer) return;
    if (index < 0) index = 0;
    if (index >= INTRO_BEATS.length) {
      finishIntro(false);
      return;
    }
    introBeat = index;
    webgl?.setIntroBeat(index);
    const beat = INTRO_BEATS[index];
    introLayer.classList.toggle('is-focus-beat', beat.layout === 'focus');
    introLayer.style.setProperty('--beat-ms', `${beat.durationMs}ms`);

    const leftEl = introLayer.querySelector('.intro-caption-left');
    const rightEl = introLayer.querySelector('.intro-caption-right');
    const segs = introLayer.querySelectorAll('.intro-seg');
    leftEl.classList.remove('is-shown');
    rightEl.classList.remove('is-shown');
    segs.forEach((seg) => seg.classList.remove('is-current'));

    leftEl.textContent = beat.left;
    rightEl.textContent = beat.right;
    void leftEl.offsetWidth;
    leftEl.classList.add('is-shown');
    if (beat.right) rightEl.classList.add('is-shown');

    introLayer.dataset.beat = String(index + 1);
    segs.forEach((seg, i) => {
      seg.classList.toggle('is-done', i < index);
      seg.classList.toggle('is-current', i === index);
      seg.setAttribute('aria-selected', String(i === index));
    });
    clearTimeout(introTimer);
    introTimer = setTimeout(() => showIntroBeat(index + 1), beat.durationMs);
  }

  function startHeroToCockpit(button) {
    if (reduced() || embedded() || !introLayer) {
      onEnterCockpit();
      return;
    }
    if (introActive || filmstrip.isBusy()) return;
    introActive = true;
    button?.classList.add('is-collapsing');
    ctaTimer = setTimeout(() => {
      if (!introActive) return;
      document.body.setAttribute('data-intro', 'true');
      button?.classList.remove('is-collapsing');
      webgl?.setMode('intro', { beat: 0 });
      introLayer.classList.remove('is-focus-beat');
      introLayer.hidden = false;
      requestAnimationFrame(() => introLayer.classList.add('is-active'));
      showIntroBeat(0);
    }, CTA_COLLAPSE_MS);
  }

  // Interactive Orbit Intro controls: click, swipe/drag, wheel, keyboard, and clickable segments
  if (introLayer) {
    let dragOrigin = null;
    let wheelLock = 0;
    let didSwipe = false;

    introLayer.querySelector('.intro-skip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      finishIntro(false);
    });
    introLayer.querySelectorAll('.intro-seg').forEach((seg) => {
      seg.addEventListener('click', (e) => {
        e.stopPropagation();
        if (introActive) showIntroBeat(Number(seg.dataset.beatIndex));
      });
    });
    introLayer.addEventListener('pointerdown', (e) => {
      if (!introActive || e.target.closest('button')) return;
      didSwipe = false;
      dragOrigin = { x: e.clientX, y: e.clientY };
    });
    introLayer.addEventListener('pointerup', (e) => {
      if (!dragOrigin || !introActive) return;
      const dx = e.clientX - dragOrigin.x;
      dragOrigin = null;
      if (Math.abs(dx) >= 42) {
        didSwipe = true;
        showIntroBeat(introBeat + (dx < 0 ? 1 : -1));
      }
    });
    introLayer.addEventListener('click', (e) => {
      if (!introActive || e.target.closest('button')) return;
      if (didSwipe) { didSwipe = false; return; }
      showIntroBeat(introBeat + 1);
    });
    introLayer.addEventListener('wheel', (e) => {
      if (!introActive) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 18) return;
      e.preventDefault();
      const now = performance.now();
      if (now - wheelLock < 340) return;
      wheelLock = now;
      showIntroBeat(introBeat + (delta > 0 ? 1 : -1));
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!introActive) return;
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        showIntroBeat(introBeat + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        showIntroBeat(introBeat - 1);
      } else if (e.key === 'Escape') {
        finishIntro(false);
      }
    });
  }

  function showWorldWelcome(worldId) {
    if (!welcomeLayer || reduced() || embedded()) {
      onEnterWorldReady?.();
      return;
    }
    const theme = WORLD_THEMES[worldId] || WORLD_THEMES.notes;
    welcomeLayer.style.setProperty('--welcome-bg', theme.bgGrad);
    welcomeLayer.style.setProperty('--welcome-art', theme.welcomeGrad);
    welcomeLayer.querySelector('.welcome-title').textContent = theme.welcomeTitle;
    welcomeLayer.querySelector('.welcome-desc').textContent = theme.welcomeDesc;
    welcomeLayer.dataset.world = worldId;
    welcomeLayer.hidden = false;
    welcomeLayer.classList.remove('is-closing');
    requestAnimationFrame(() => welcomeLayer.classList.add('is-open'));
  }

  function closeWorldWelcome() {
    if (!welcomeLayer || welcomeLayer.hidden) return;
    welcomeLayer.classList.remove('is-open');
    welcomeLayer.classList.add('is-closing');
    setTimeout(() => {
      welcomeLayer.hidden = true;
      welcomeLayer.classList.remove('is-closing');
      onEnterWorldReady?.();
    }, 420);
  }

  if (welcomeLayer) {
    welcomeLayer.querySelector('.welcome-enter')?.addEventListener('click', closeWorldWelcome);
    welcomeLayer.addEventListener('click', (e) => {
      if (e.target === welcomeLayer) closeWorldWelcome();
    });
  }

  return {
    dismissLoader,
    startHeroToCockpit,
    cancelIntro: () => finishIntro(true),
    cancelAll,
    showWorldWelcome,
    closeWorldWelcome,
    playHomeReturn: playHomeFilmstripReturn,
  };
}

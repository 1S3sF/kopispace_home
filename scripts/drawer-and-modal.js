/* ============================================================
   KopiSpace v3.0 — Case Study Slide-Over Drawer, Reading List,
   Methodology Modal & Video Lightbox Controller
   SRP-compliant: every function <= 40 lines, <= 3 params.
   ============================================================ */

(function initOverlayControllers() {
  const CONFIG = window.PORTFOLIO_CONFIG;
  if (!CONFIG) {
    return;
  }

  const BOOKMARK_STORAGE_KEY = 'kopispace-saved-articles';

  const overlayState = {
    activeCaseIndex: -1,
    activeModalOpen: false,
    filterSavedOnly: false,
    savedIds: loadSavedBookmarks()
  };

  function escapeHtml(rawText) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(rawText).replace(/[&<>"']/g, function replaceChar(ch) {
      return map[ch];
    });
  }

  function loadSavedBookmarks() {
    try {
      const raw = window.localStorage.getItem(BOOKMARK_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function persistBookmarks(idList) {
    try {
      window.localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(idList));
      return true;
    } catch (err) {
      return false;
    }
  }

  function buildDrawerInnerHtml(entry) {
    const sol = entry.solution.map(function mapLine(item) { return '<li>' + escapeHtml(item) + '</li>'; }).join('');
    const res = entry.results.map(function mapRes(item) { return '<li>' + escapeHtml(item) + '</li>'; }).join('');
    const links = entry.links.map(function mapLink(obj) {
      return '<a class="btn-gold" href="' + escapeHtml(obj.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(obj.label) + '</a>';
    }).join('');
    return (
      '<div class="subcard-kicker mono">' + escapeHtml(entry.kicker) + '</div>' +
      '<h3 class="section-title serif-display" style="font-size:1.65rem;">' + escapeHtml(entry.title) + '</h3>' +
      '<p class="work-desc">' + escapeHtml(entry.summary) + '</p>' +
      '<div class="drawer-section"><span class="subcard-kicker mono">核心痛点与挑战</span><p class="subcard-text">' + escapeHtml(entry.challenge) + '</p></div>' +
      '<div class="drawer-section"><span class="subcard-kicker mono">关键方法与落地动作</span><ul class="drawer-list">' + sol + '</ul></div>' +
      '<div class="drawer-section"><span class="subcard-kicker mono">量化成果与验证</span><ul class="drawer-list">' + res + '</ul></div>' +
      (links ? '<div class="drawer-section"><div class="badge-row">' + links + '</div></div>' : '')
    );
  }

  function renderDrawerContent(caseIndex) {
    const cases = CONFIG.CASE_STUDIES;
    const safeIndex = (caseIndex + cases.length) % cases.length;
    overlayState.activeCaseIndex = safeIndex;
    const counterEl = document.getElementById('drawerCounter');
    const bodyEl = document.getElementById('drawerBody');
    if (counterEl) {
      counterEl.textContent = String(safeIndex + 1).padStart(2, '0') + ' / ' + String(cases.length).padStart(2, '0');
    }
    if (bodyEl) { bodyEl.innerHTML = buildDrawerInnerHtml(cases[safeIndex]); }
  }

  function openCaseDrawerById(caseId) {
    const idx = CONFIG.CASE_STUDIES.findIndex(function match(item) { return item.id === caseId; });
    closeReaderModal();
    renderDrawerContent(idx >= 0 ? idx : 0);
    const drawerEl = document.getElementById('caseDrawer');
    const backdropEl = document.getElementById('globalBackdrop');
    if (drawerEl && backdropEl) {
      drawerEl.classList.add('is-open');
      drawerEl.setAttribute('aria-hidden', 'false');
      backdropEl.classList.add('is-open');
      document.body.classList.add('is-locked');
    }
  }

  function closeCaseDrawer() {
    overlayState.activeCaseIndex = -1;
    const drawerEl = document.getElementById('caseDrawer');
    const backdropEl = document.getElementById('globalBackdrop');
    if (drawerEl) { drawerEl.classList.remove('is-open'); drawerEl.setAttribute('aria-hidden', 'true'); }
    if (backdropEl && !overlayState.activeModalOpen) {
      backdropEl.classList.remove('is-open');
      document.body.classList.remove('is-locked');
    }
  }

  function buildReadingRowHtml(art, index) {
    const isSaved = overlayState.savedIds.indexOf(art.id) !== -1;
    const partCode = 'PART 0' + (index + 1);
    return (
      '<div class="trilogy-row">' +
      '<span class="trilogy-part mono">' + partCode + '</span>' +
      '<button type="button" class="trilogy-title-btn serif-display" data-open-article="' + escapeHtml(art.id) + '">' + escapeHtml(art.title) + '</button>' +
      '<div class="trilogy-row-actions">' +
      '<button type="button" class="text-action-link" data-open-article="' + escapeHtml(art.id) + '">阅读 ↗</button>' +
      '<button type="button" class="bookmark-btn' + (isSaved ? ' is-saved' : '') + '" data-toggle-bookmark="' + escapeHtml(art.id) + '" aria-label="收藏文章">' +
      (isSaved ? '★' : '☆') + '</button></div></div>'
    );
  }

  function renderMethodologyList() {
    const listEl = document.getElementById('methodologyList');
    const filterBtn = document.getElementById('filterSavedBtn');
    if (filterBtn) {
      filterBtn.textContent = '只看已收藏 (' + overlayState.savedIds.length + ')';
      filterBtn.classList.toggle('pill-badge--jade', overlayState.filterSavedOnly);
    }
    if (!listEl) { return; }
    const visible = CONFIG.METHODOLOGY_ARTICLES.filter(function keep(art) {
      return !overlayState.filterSavedOnly || overlayState.savedIds.indexOf(art.id) !== -1;
    });
    if (visible.length === 0) {
      listEl.innerHTML = '<div style="padding:28px 10px;color:var(--muted);font-size:0.88rem;">暂无收藏文章，点击行尾星标即可加入。</div>';
      return;
    }
    listEl.innerHTML = visible.map(buildReadingRowHtml).join('');
  }

  function showReaderModalWithHtml(kickerText, innerHtml) {
    closeCaseDrawer();
    overlayState.activeModalOpen = true;
    const modalEl = document.getElementById('articleModal');
    const kickerEl = document.getElementById('articleModalKicker');
    const bodyEl = document.getElementById('articleModalBody');
    const backdropEl = document.getElementById('globalBackdrop');
    if (kickerEl) { kickerEl.textContent = kickerText; }
    if (bodyEl) { bodyEl.innerHTML = innerHtml; }
    if (modalEl && backdropEl) {
      modalEl.classList.add('is-open');
      modalEl.setAttribute('aria-hidden', 'false');
      backdropEl.classList.add('is-open');
      document.body.classList.add('is-locked');
    }
  }

  function openArticleModal(articleId) {
    const art = CONFIG.METHODOLOGY_ARTICLES.find(function find(item) { return item.id === articleId; });
    if (!art) { return; }
    const secs = art.sections.map(function mapSec(sec) {
      return '<div class="drawer-section"><h4 class="subcard-title">' + escapeHtml(sec.heading) + '</h4><p class="subcard-text">' + escapeHtml(sec.body) + '</p></div>';
    }).join('');
    const html = '<span class="subcard-kicker mono">' + escapeHtml(art.dateTopic) + '</span><h3 class="section-title serif-display" style="font-size:1.55rem;">' + escapeHtml(art.title) + '</h3>' + secs;
    showReaderModalWithHtml('KOPISPACE METHODOLOGY NOTE', html);
  }

  function openVideoLightbox(srcPath, titleText) {
    const html =
      '<h3 class="section-title serif-display" style="font-size:1.35rem;">' + escapeHtml(titleText) + '</h3>' +
      '<video class="modal-video-player" controls autoplay playsinline><source src="' + escapeHtml(srcPath) + '" type="video/mp4" /></video>';
    showReaderModalWithHtml('CODE MOTION SHORT FILM', html);
  }

  function closeReaderModal() {
    overlayState.activeModalOpen = false;
    const modalEl = document.getElementById('articleModal');
    const bodyEl = document.getElementById('articleModalBody');
    const backdropEl = document.getElementById('globalBackdrop');
    if (bodyEl) {
      const activeVideo = bodyEl.querySelector('video');
      if (activeVideo) { activeVideo.pause(); }
    }
    if (modalEl) { modalEl.classList.remove('is-open'); modalEl.setAttribute('aria-hidden', 'true'); }
    if (backdropEl && overlayState.activeCaseIndex < 0) {
      backdropEl.classList.remove('is-open');
      document.body.classList.remove('is-locked');
    }
  }

  function toggleBookmark(articleId) {
    const pos = overlayState.savedIds.indexOf(articleId);
    if (pos === -1) { overlayState.savedIds.push(articleId); } else { overlayState.savedIds.splice(pos, 1); }
    persistBookmarks(overlayState.savedIds);
    renderMethodologyList();
  }

  function handleOverlayClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) { return; }
    const caseTrigger = target.closest('[data-open-case]');
    if (caseTrigger) { event.preventDefault(); openCaseDrawerById(caseTrigger.getAttribute('data-open-case')); return; }
    const videoTrigger = target.closest('[data-open-video]');
    if (videoTrigger) {
      openVideoLightbox(videoTrigger.getAttribute('data-open-video'), videoTrigger.getAttribute('data-video-title') || '视频预览');
      return;
    }
    if (target.closest('#drawerPrevBtn')) { renderDrawerContent(overlayState.activeCaseIndex - 1); return; }
    if (target.closest('#drawerNextBtn')) { renderDrawerContent(overlayState.activeCaseIndex + 1); return; }
    if (target.closest('#drawerCloseBtn')) { closeCaseDrawer(); return; }
    const artTrigger = target.closest('[data-open-article]');
    if (artTrigger) { openArticleModal(artTrigger.getAttribute('data-open-article')); return; }
    if (target.closest('#articleCloseBtn')) { closeReaderModal(); return; }
    const bmTrigger = target.closest('[data-toggle-bookmark]');
    if (bmTrigger) { toggleBookmark(bmTrigger.getAttribute('data-toggle-bookmark')); return; }
    if (target.closest('#filterSavedBtn')) { overlayState.filterSavedOnly = !overlayState.filterSavedOnly; renderMethodologyList(); return; }
    if (target.id === 'globalBackdrop') { closeCaseDrawer(); closeReaderModal(); }
  }

  renderMethodologyList();
  document.addEventListener('click', handleOverlayClick);
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { closeCaseDrawer(); closeReaderModal(); }
  });
})();

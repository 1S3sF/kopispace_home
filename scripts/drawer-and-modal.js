/* ============================================================
   KopiSpace Case Study Slide-Over Drawer & Methodology Modal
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
    activeArticleId: null,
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

  function formatIndexLabel(index, total) {
    return String(index + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0');
  }

  function buildDrawerInnerHtml(entry) {
    const sol = entry.solution.map(function mapLine(item) { return '<li>' + escapeHtml(item) + '</li>'; }).join('');
    const res = entry.results.map(function mapRes(item) { return '<li>' + escapeHtml(item) + '</li>'; }).join('');
    const links = entry.links.map(function mapLink(obj) {
      return '<a class="btn-gold" href="' + escapeHtml(obj.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(obj.label) + '</a>';
    }).join('');
    return (
      '<div class="subcard-kicker mono">' + escapeHtml(entry.kicker) + '</div>' +
      '<h3 class="section-title serif-display" style="font-size:1.7rem;">' + escapeHtml(entry.title) + '</h3>' +
      '<p class="spotlight-desc">' + escapeHtml(entry.summary) + '</p>' +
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
    if (counterEl) { counterEl.textContent = formatIndexLabel(safeIndex, cases.length); }
    if (bodyEl) { bodyEl.innerHTML = buildDrawerInnerHtml(cases[safeIndex]); }
  }

  function openCaseDrawerById(caseId) {
    const idx = CONFIG.CASE_STUDIES.findIndex(function match(item) { return item.id === caseId; });
    closeArticleModal();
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
    if (drawerEl) {
      drawerEl.classList.remove('is-open');
      drawerEl.setAttribute('aria-hidden', 'true');
    }
    if (backdropEl && !overlayState.activeArticleId) {
      backdropEl.classList.remove('is-open');
      document.body.classList.remove('is-locked');
    }
  }

  function buildFolioCardHtml(art) {
    const isSaved = overlayState.savedIds.indexOf(art.id) !== -1;
    const savedClass = isSaved ? ' is-saved' : '';
    return (
      '<article class="folio-card">' +
      '<div style="display:flex;flex-direction:column;gap:14px;">' +
      '<button type="button" class="folio-book-cover" data-open-article="' + escapeHtml(art.id) + '" style="text-align:left;">' +
      '<span class="folio-kicker mono">' + escapeHtml(art.coverKicker) + '</span>' +
      '<span class="folio-cover-title serif-display">' + escapeHtml(art.title) + '</span></button>' +
      '<span class="subcard-kicker mono">' + escapeHtml(art.dateTopic) + '</span>' +
      '<p class="folio-desc">' + escapeHtml(art.excerpt) + '</p></div>' +
      '<div class="folio-actions">' +
      '<button type="button" class="text-action-link" data-open-article="' + escapeHtml(art.id) + '">阅读全文预览 ↗</button>' +
      '<button type="button" class="bookmark-btn' + savedClass + '" data-toggle-bookmark="' + escapeHtml(art.id) + '" aria-label="收藏文章">' +
      (isSaved ? '★' : '☆') + '</button></div></article>'
    );
  }

  function renderMethodologyCards() {
    const gridEl = document.getElementById('methodologyGrid');
    const filterBtn = document.getElementById('filterSavedBtn');
    if (filterBtn) {
      filterBtn.textContent = '只看已收藏 (' + overlayState.savedIds.length + ')';
      filterBtn.classList.toggle('pill-badge--jade', overlayState.filterSavedOnly);
    }
    if (!gridEl) { return; }
    const visible = CONFIG.METHODOLOGY_ARTICLES.filter(function keep(art) {
      return !overlayState.filterSavedOnly || overlayState.savedIds.indexOf(art.id) !== -1;
    });
    if (visible.length === 0) {
      gridEl.innerHTML = '<div class="sandbox-subcard" style="grid-column:1/-1;text-align:center;padding:32px;"><p class="subcard-text">暂无已收藏的方法论文章，点击卡片右下角星标即可加入收藏。</p></div>';
      return;
    }
    gridEl.innerHTML = visible.map(buildFolioCardHtml).join('');
  }

  function openArticleModal(articleId) {
    const article = CONFIG.METHODOLOGY_ARTICLES.find(function find(item) { return item.id === articleId; });
    if (!article) { return; }
    closeCaseDrawer();
    overlayState.activeArticleId = articleId;
    const modalEl = document.getElementById('articleModal');
    const bodyEl = document.getElementById('articleModalBody');
    const backdropEl = document.getElementById('globalBackdrop');
    if (bodyEl) {
      const secs = article.sections.map(function mapSec(sec) {
        return '<div class="drawer-section"><h4 class="subcard-title">' + escapeHtml(sec.heading) + '</h4><p class="subcard-text">' + escapeHtml(sec.body) + '</p></div>';
      }).join('');
      bodyEl.innerHTML = '<span class="subcard-kicker mono">' + escapeHtml(article.dateTopic) + '</span><h3 class="section-title serif-display" style="font-size:1.55rem;">' + escapeHtml(article.title) + '</h3>' + secs;
    }
    if (modalEl && backdropEl) {
      modalEl.classList.add('is-open');
      modalEl.setAttribute('aria-hidden', 'false');
      backdropEl.classList.add('is-open');
      document.body.classList.add('is-locked');
    }
  }

  function closeArticleModal() {
    overlayState.activeArticleId = null;
    const modalEl = document.getElementById('articleModal');
    const backdropEl = document.getElementById('globalBackdrop');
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
    renderMethodologyCards();
  }

  function handleOverlayClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) { return; }
    const caseTrigger = target.closest('[data-open-case]');
    if (caseTrigger) { event.preventDefault(); openCaseDrawerById(caseTrigger.getAttribute('data-open-case')); return; }
    if (target.closest('#drawerPrevBtn')) { renderDrawerContent(overlayState.activeCaseIndex - 1); return; }
    if (target.closest('#drawerNextBtn')) { renderDrawerContent(overlayState.activeCaseIndex + 1); return; }
    if (target.closest('#drawerCloseBtn')) { closeCaseDrawer(); return; }
    const artTrigger = target.closest('[data-open-article]');
    if (artTrigger) { openArticleModal(artTrigger.getAttribute('data-open-article')); return; }
    if (target.closest('#articleCloseBtn')) { closeArticleModal(); return; }
    const bmTrigger = target.closest('[data-toggle-bookmark]');
    if (bmTrigger) { toggleBookmark(bmTrigger.getAttribute('data-toggle-bookmark')); return; }
    if (target.closest('#filterSavedBtn')) { overlayState.filterSavedOnly = !overlayState.filterSavedOnly; renderMethodologyCards(); return; }
    if (target.id === 'globalBackdrop') { closeCaseDrawer(); closeArticleModal(); }
  }

  renderMethodologyCards();
  document.addEventListener('click', handleOverlayClick);
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { closeCaseDrawer(); closeArticleModal(); }
  });
})();

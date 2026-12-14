import { canAnimatePack, performDeal, flipCard } from './interest-motion.js';
import { bindTiltContainer, resetTilt } from './interest-tilt.js';
import { bindPackTear, resetTear } from './interest-tear.js';
import { createTearFx } from './interest-fx.js';
import { createPackSfx } from './interest-sfx.js';
import { archiveContent, treeForms } from './archive-data.js';
import { escapeHtml as esc, readStoredJson, writeStoredJson, renderPhotos, bindPhotoViewer } from './archive-utils.js';
import { drawInterestPack } from './interest-collection.js';

const COLLECTION_KEY = 'personal-interest-collection-v1';
const COUNTS_KEY = 'personal-interest-counts-v1';
const BATCH_FLIP_STAGGER_MS = 105;
const TREE_ORDER = ['withered', 'sapling', 'redwood', 'golden', 'cosmic'];
const TREE_STARS = {
  withered: '★☆☆☆☆',
  sapling: '★★☆☆☆',
  redwood: '★★★☆☆',
  golden: '★★★★☆',
  cosmic: '★★★★★',
};

function artPath(treeKey) {
  return `tree_cards/${treeKey}.webp`;
}

function formatSerial(number) {
  return `NO. ${String(number).padStart(3, '0')}/012`;
}

function wait(ms, signal) {
  return new Promise(resolve => {
    if (signal.aborted) { resolve(); return; }
    const timer = setTimeout(() => { signal.removeEventListener('abort', done); resolve(); }, ms);
    const done = () => { clearTimeout(timer); resolve(); };
    signal.addEventListener('abort', done, { once: true });
  });
}

function preloadTreeArts() {
  for (const key of TREE_ORDER) {
    const img = new Image();
    img.decoding = 'async';
    img.src = artPath(key);
  }
}

function loadCollectionState(items) {
  const knownIds = new Set(items.map(item => item.id));
  const stored = readStoredJson({ storage: 'localStorage', key: COLLECTION_KEY, fallback: [] });
  const foundIds = new Set(Array.isArray(stored) ? stored.filter(id => knownIds.has(id)) : []);
  const rawCounts = readStoredJson({ storage: 'localStorage', key: COUNTS_KEY, fallback: {} });
  const drawCounts = {};
  if (rawCounts && typeof rawCounts === 'object') {
    for (const [id, count] of Object.entries(rawCounts)) {
      if (knownIds.has(id) && Number.isInteger(count) && count > 0) drawCounts[id] = count;
    }
  }
  return { foundIds, drawCounts };
}

// 单一职责为装配此页面控制器；闭包共享视图状态，具体渲染与操作分别由下方小函数处理。
function createInterestCollection() {
  const items = archiveContent.interests;
  const { foundIds, drawCounts } = loadCollectionState(items);
  const pack = document.querySelector('.archive-pack');
  const deck = document.querySelector('.card-deck');
  const stage = document.querySelector('.archive-stage');
  const status = document.querySelector('#archive-status');
  const detail = document.querySelector('.interest-detail');
  const detailCard = detail.querySelector('.detail-card-tilt');
  const detailNav = detail.querySelector('.detail-nav');
  const album = document.querySelector('.collection-dialog');
  const keepsake = document.querySelector('.keepsake-dialog');
  const photoViewer = document.querySelector('.photo-viewer');
  const collectionButton = document.querySelector('.collection-button');
  const resetButton = document.querySelector('.reset-pack');
  const quickButton = document.querySelector('.quick-action');
  const completeBanner = document.querySelector('#complete-banner');
  const sparks = stage.querySelector('.deal-sparks');
  const tearFx = createTearFx(document.querySelector('.fx-canvas'));
  const packSfx = createPackSfx();
  // 画面特效之外同步发拆包音效：撕封口跟着火花的节奏，卡包炸开时连带五张卡飞出的发牌声
  const fx = {
    ...tearFx,
    emitRipSparks(info) { tearFx.emitRipSparks(info); packSfx.rip(info.progress); },
    triggerTearBurst(info) { tearFx.triggerTearBurst(info); packSfx.burst(deck.children.length); },
  };

  let currentPack = [];
  let packMotion = new AbortController();
  let packPhase = 'sealed';
  let isBatchFlipping = false;
  let activeAlbumFilter = 'all';
  let detailList = [];
  let detailIndex = -1;

  function getCardCount(id) {
    return drawCounts[id] || (foundIds.has(id) ? 1 : 0);
  }

  function updateQuickAction() {
    if (packPhase !== 'open') {
      quickButton.hidden = true;
      return;
    }
    const remaining = deck.querySelectorAll('[data-revealed="false"]').length;
    quickButton.hidden = false;
    if (remaining > 0) {
      quickButton.dataset.action = 'flip-all';
      quickButton.textContent = `一键翻开 (${remaining})`;
      quickButton.disabled = isBatchFlipping;
    } else {
      quickButton.dataset.action = 'redeal';
      quickButton.textContent = '再来一包 ✦';
      quickButton.disabled = false;
    }
  }

  function updatePackPhase(phase) {
    packPhase = phase;
    const sealed = phase === 'sealed';
    const dealing = phase === 'dealing';
    pack.hidden = !sealed && !dealing;
    deck.hidden = sealed;
    deck.inert = dealing;
    resetButton.hidden = sealed;
    resetButton.disabled = dealing;
    resetButton.textContent = '收起卡包';
    stage.dataset.mode = sealed ? 'sealed' : 'cards';
    stage.toggleAttribute('data-dealing', dealing);
    pack.setAttribute('aria-expanded', String(!sealed));
    document.querySelector('.rarity-banner').hidden = true;
    completeBanner.hidden = true;
    status.textContent = { sealed: '每包 5 张 · 划开封口', dealing: '正在发牌…', open: '已揭示 0 / 5' }[phase];
    updateQuickAction();
  }

  function saveCollection() {
    const saved = writeStoredJson({ storage: 'localStorage', key: COLLECTION_KEY, value: [...foundIds] });
    writeStoredJson({ storage: 'localStorage', key: COUNTS_KEY, value: drawCounts });
    const notice = document.querySelector('#save-status');
    notice.hidden = saved;
    notice.textContent = saved ? '' : '浏览器未能保存收藏，本次探索仍保留在当前页面。';
  }

  function updateCounter() {
    document.querySelector('.collection-count').textContent = `收藏 ${foundIds.size} / ${items.length}`;
    collectionButton.classList.toggle('complete', foundIds.size === items.length);
  }

  function renderCard(item, index) {
    const tree = treeForms[item.tree];
    const serial = String(item.number).padStart(2, '0');
    return `
      <button class="profile-card ${item.tree}" type="button" data-card="${item.id}" data-revealed="false" aria-label="揭示第 ${index + 1} 张兴趣卡">
        <span class="card-tilt">
          <span class="card-back">
            <span class="back-glow" aria-hidden="true"></span>
            <span class="back-kicker">REDWOOD / INTERESTS</span>
            <span class="back-emblem" aria-hidden="true"><img src="tree_cards/tree-seal.svg" alt=""></span>
            <span class="back-foot">
              <span class="back-rarity-dot" aria-hidden="true"></span>
              <span class="back-number">${index + 1} / 05 · 点击揭示</span>
            </span>
          </span>
          <span class="card-front" hidden>
            <span class="card-art"><img src="${artPath(item.tree)}" alt="${tree.name}主题卡面" decoding="async"></span>
            <span class="card-scrim" aria-hidden="true"></span>
            <span class="card-top">
              <span class="tree-tag">${tree.name}</span>
              <span class="discovery-label"></span>
            </span>
            <span class="card-copy">
              <span class="card-grade">${tree.grade} · NO.${serial}</span>
              <span class="card-heading">
                <h2>${tree.name}</h2>
                <span>${tree.description}</span>
              </span>
              <span class="card-description">${esc(item.title)}</span>
            </span>
          </span>
          <span class="foil-sheen" aria-hidden="true"></span>
        </span>
      </button>`;
  }

  async function openPack(options = {}) {
    if (packPhase !== 'sealed') return;
    const rippedByDrag = options?.source === 'drag';
    const direction = options?.direction || 'ltr';
    resetTilt(pack);
    if (!rippedByDrag) resetTear(pack);
    packMotion = new AbortController();
    const signal = packMotion.signal;
    currentPack = drawInterestPack(items);
    deck.innerHTML = currentPack.map(renderCard).join('');
    if (canAnimatePack()) {
      updatePackPhase('dealing');
      try {
        await performDeal({ pack, deck, layer: sparks, fx, rippedByDrag, direction }, signal);
      } catch (error) {
        sealPack();
        status.textContent = '拆包未完成，请重新打开卡包。';
        reportError(error);
        return;
      }
      if (signal.aborted) return;
    } else {
      resetTear(pack);
    }
    updatePackPhase('open');
    if (!document.querySelector('dialog[open]')) deck.querySelector('button')?.focus({ preventScroll: true });
  }

  function sealPack() {
    isBatchFlipping = false;
    packMotion.abort();
    tearFx.clear();
    delete stage.dataset.revealFx;
    delete document.body.dataset.revealFx;
    pack.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    resetTilt(pack);
    resetTear(pack);
    deck.replaceChildren();
    currentPack = [];
    updatePackPhase('sealed');
  }

  function revealCard(card, item) {
    if (card.dataset.revealed === 'true') return;
    const wasComplete = foundIds.size === items.length;
    const isNew = !foundIds.has(item.id);
    card.dataset.revealed = 'true';
    card.querySelector('.card-back').hidden = true;
    card.querySelector('.card-front').hidden = false;
    card.querySelector('.discovery-label').textContent = isNew ? 'NEW / 新发现' : '已收藏';
    card.setAttribute('aria-label', `阅读${item.title}`);
    foundIds.add(item.id);
    drawCounts[item.id] = (drawCounts[item.id] || (isNew ? 0 : 1)) + 1;
    saveCollection();
    updateCounter();
    if (!wasComplete && foundIds.size === items.length) {
      document.querySelector('.rarity-banner').hidden = true;
      completeBanner.hidden = false;
    } else if (item.tree === 'cosmic' && completeBanner.hidden) {
      document.querySelector('.rarity-banner').hidden = false;
    }
    const revealed = deck.querySelectorAll('[data-revealed="true"]').length;
    status.textContent = `已揭示 ${revealed} / 5 · ${isNew ? '已加入收藏' : '已收藏'}`;
    updateQuickAction();
  }

  async function flipSingleCard(card, item) {
    if (card.dataset.revealed === 'true' || card.dataset.turning) return;
    resetTilt(card.querySelector('.card-tilt'));
    const reveal = () => { revealCard(card, item); packSfx.reveal(item.tree); };
    if (!canAnimatePack()) {
      reveal();
      return;
    }
    packSfx.flip(item.tree);
    await flipCard({ card, reveal, rare: item.tree === 'cosmic', tier: item.tree, layer: sparks, fx, stage }, packMotion.signal);
  }

  async function flipAllRemaining() {
    if (packPhase !== 'open' || isBatchFlipping) return;
    const targets = [...deck.querySelectorAll('[data-card][data-revealed="false"]')].filter(card => !card.dataset.turning);
    if (!targets.length) return;
    if (!canAnimatePack()) {
      targets.forEach(card => {
        const item = currentPack.find(entry => entry.id === card.dataset.card);
        if (item) revealCard(card, item);
      });
      return;
    }
    isBatchFlipping = true;
    updateQuickAction();
    const signal = packMotion.signal;
    try {
      await Promise.all(targets.map(async (card, index) => {
        await wait(index * BATCH_FLIP_STAGGER_MS, signal);
        if (signal.aborted) return;
        const item = currentPack.find(entry => entry.id === card.dataset.card);
        if (item) await flipSingleCard(card, item);
      }));
    } catch (error) {
      status.textContent = '翻卡未完成，可以再次点击卡片。';
      reportError(error);
    } finally {
      isBatchFlipping = false;
      updateQuickAction();
    }
  }

  function paintDetail(item, animateSwap = false) {
    const tree = treeForms[item.tree];
    const count = getCardCount(item.id);
    const serialText = formatSerial(item.number);
    detailCard.className = `detail-card-tilt ${item.tree}`;
    resetTilt(detailCard);
    detail.querySelector('#detail-tree-tag').textContent = tree.name;
    detail.querySelector('#detail-serial').textContent = serialText;
    detail.querySelector('#detail-stars').textContent = TREE_STARS[item.tree];
    detail.querySelector('#detail-tree-name').textContent = tree.name;
    detail.querySelector('#detail-grade').textContent = `${tree.grade} · ${tree.description}`;
    detail.querySelector('.dialog-art').src = artPath(item.tree);
    detail.querySelector('.dialog-art').alt = `${tree.name}主题卡面`;
    detail.querySelector('#card-title').textContent = `${tree.name} / ${item.title}`;
    detail.querySelector('#card-category').textContent = `${serialText} · ${tree.grade}`;
    detail.querySelector('#card-meta').textContent = `树形意象：${tree.description} · 已发现 ${count} 次`;
    detail.querySelector('#card-content').innerHTML = `<p>${esc(item.summary)}</p><p>${esc(item.text)}</p>${renderPhotos(item.photos)}`;
    const hasMultiple = detailList.length > 1;
    detailNav.hidden = !hasMultiple;
    if (hasMultiple) {
      detail.querySelector('.detail-nav-index').textContent = `${detailIndex + 1} / ${detailList.length}`;
    }
    if (animateSwap && canAnimatePack()) {
      detailCard.animate(
        [{ opacity: 0.45, transform: 'perspective(1000px) scale(0.96)' }, { opacity: 1, transform: 'perspective(1000px) scale(1)' }],
        { duration: 190, easing: 'ease-out' },
      );
    }
  }

  function showDetail(item, contextList = [item]) {
    detailList = contextList.length ? contextList : [item];
    detailIndex = Math.max(0, detailList.findIndex(entry => entry.id === item.id));
    paintDetail(detailList[detailIndex], false);
    if (!detail.open) { detail.showModal(); packSfx.openCard(detailList[detailIndex].tree); }
  }

  function stepDetail(delta) {
    if (!detail.open || detailList.length <= 1) return;
    detailIndex = (detailIndex + delta + detailList.length) % detailList.length;
    packSfx.stepCard(delta);
    paintDetail(detailList[detailIndex], true);
  }

  function getFilteredAlbumItems() {
    return activeAlbumFilter === 'all' ? items : items.filter(item => item.tree === activeAlbumFilter);
  }

  function renderAlbumSummary() {
    const pct = Math.round((foundIds.size / items.length) * 100);
    const allChip = `<button type="button" class="summary-chip all ${activeAlbumFilter === 'all' ? 'active' : ''}" data-filter="all" aria-pressed="${activeAlbumFilter === 'all'}">全部 ${foundIds.size}/${items.length}</button>`;
    const treeChips = TREE_ORDER.map(key => {
      const group = items.filter(item => item.tree === key);
      const owned = group.filter(item => foundIds.has(item.id)).length;
      const active = activeAlbumFilter === key;
      const done = owned === group.length ? 'complete' : '';
      return `<button type="button" class="summary-chip ${key} ${done} ${active ? 'active' : ''}" data-filter="${key}" aria-pressed="${active}">${treeForms[key].name} ${owned}/${group.length}</button>`;
    }).join('');
    album.querySelector('.album-summary').innerHTML = `
      <div class="album-progress"><span style="width:${pct}%"></span></div>
      <div class="summary-chips" role="group" aria-label="按树形筛选">${allChip}${treeChips}</div>`;
  }

  function renderAlbum() {
    const complete = foundIds.size === items.length;
    album.querySelector('.album-heading').textContent = `兴趣收藏 / ${foundIds.size} / ${items.length}`;
    album.querySelector('.album-complete-banner').hidden = !complete;
    renderAlbumSummary();
    album.querySelector('.collection-grid').innerHTML = getFilteredAlbumItems().map(item => {
      const serialText = formatSerial(item.number);
      if (!foundIds.has(item.id)) {
        return `<div class="album-slot undiscovered"><div class="album-thumb"><img src="tree_cards/tree-seal.svg" alt=""></div><div class="album-slot-foot"><span>${serialText}</span><small>尚未发现</small></div></div>`;
      }
      const tree = treeForms[item.tree];
      const count = getCardCount(item.id);
      const countTag = count > 1 ? `<em class="slot-count">×${count}</em>` : '';
      return `<button type="button" class="album-slot discovered ${item.tree}" data-collection-card="${item.id}"><div class="album-thumb"><img src="${artPath(item.tree)}" alt="${tree.name}" decoding="async"><span class="slot-tier">${tree.name}</span>${countTag}</div><div class="album-slot-foot"><span>${esc(item.title)}</span><small>${serialText} ↗</small></div></button>`;
    }).join('');
  }

  async function handleCardClick(event) {
    const card = event.target.closest('[data-card]');
    if (!card || card.dataset.turning || deck.inert) return;
    const item = currentPack.find(entry => entry.id === card.dataset.card);
    if (!item) return;
    if (card.dataset.revealed === 'true') {
      const revealedItems = currentPack.filter(entry => deck.querySelector(`[data-card="${entry.id}"][data-revealed="true"]`));
      showDetail(item, revealedItems);
      return;
    }
    try {
      await flipSingleCard(card, item);
    } catch (error) {
      for (const animation of card.getAnimations({ subtree: true })) animation.cancel();
      status.textContent = '翻卡未完成，可以再次点击卡片。';
      reportError(error);
    }
  }

  function bindDialogBackdropClose(dialog) {
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  }

  let nudgeTimer = 0;
  function nudgeTearHint() {
    clearTimeout(nudgeTimer);
    delete pack.dataset.nudge;
    void pack.offsetWidth;
    pack.dataset.nudge = 'true';
    packSfx.crinkle();
    status.textContent = '按住顶部封口向右划开 →';
    nudgeTimer = setTimeout(() => { delete pack.dataset.nudge; }, 400);
  }

  function presentFreshPack() {
    sealPack();
    if (canAnimatePack()) {
      pack.animate(
        [{ opacity: 0, transform: 'perspective(1200px) translateY(24px) scale(0.92)' }, { opacity: 1, transform: 'perspective(1200px) rotateY(-5deg) rotateZ(-2deg) scale(1)' }],
        { duration: 340, easing: 'cubic-bezier(.22,.82,.26,1)' },
      );
    }
  }

  function bindInteractions() {
    bindPackTear({
      pack,
      canTear: () => packPhase === 'sealed',
      onRipProgress: info => { if (canAnimatePack()) fx.emitRipSparks(info); },
      onTearComplete: info => openPack(info),
      onTapNudge: nudgeTearHint,
    });
    resetButton.addEventListener('click', sealPack);
    quickButton.addEventListener('click', () => {
      if (quickButton.dataset.action === 'flip-all') flipAllRemaining();
      else presentFreshPack();
    });
    deck.addEventListener('click', handleCardClick);
    collectionButton.addEventListener('click', () => { activeAlbumFilter = 'all'; renderAlbum(); album.showModal(); packSfx.album(true); });
    album.addEventListener('close', () => packSfx.album(false));
    pack.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse' && packPhase === 'sealed') packSfx.hoverPack(); });
    album.querySelector('.close-collection').addEventListener('click', () => album.close());
    album.querySelector('.album-summary').addEventListener('click', event => {
      const chip = event.target.closest('[data-filter]');
      if (!chip) return;
      const next = chip.dataset.filter;
      activeAlbumFilter = (next !== 'all' && activeAlbumFilter === next) ? 'all' : next;
      packSfx.chip(activeAlbumFilter);
      renderAlbum();
    });
    album.querySelector('.collection-grid').addEventListener('click', event => {
      const card = event.target.closest('[data-collection-card]');
      if (!card) return;
      const target = items.find(item => item.id === card.dataset.collectionCard);
      const discoveredInView = getFilteredAlbumItems().filter(entry => foundIds.has(entry.id));
      if (target) showDetail(target, discoveredInView);
    });
    detail.querySelector('.close-card').addEventListener('click', () => detail.close());
    detail.querySelector('.detail-prev').addEventListener('click', () => stepDetail(-1));
    detail.querySelector('.detail-next').addEventListener('click', () => stepDetail(1));
    detail.addEventListener('close', () => { resetTilt(detailCard); packSfx.putDown(); });
    document.addEventListener('keydown', event => {
      if (!detail.open || photoViewer.open) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); stepDetail(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); stepDetail(1); }
    });
    document.querySelector('.open-keepsake-inline').addEventListener('click', () => { completeBanner.hidden = true; keepsake.showModal(); packSfx.keepsake(); });
    album.querySelector('.open-keepsake').addEventListener('click', () => { keepsake.showModal(); packSfx.keepsake(); });
    keepsake.addEventListener('close', () => packSfx.putDown());
    keepsake.querySelector('.close-keepsake').addEventListener('click', () => keepsake.close());
    keepsake.querySelector('.keepsake-done').addEventListener('click', () => keepsake.close());
    bindDialogBackdropClose(detail);
    bindDialogBackdropClose(album);
    bindDialogBackdropClose(keepsake);
    document.querySelector('.request-reset').addEventListener('click', () => { document.querySelector('.reset-confirm').hidden = false; });
    document.querySelector('.cancel-reset').addEventListener('click', () => { document.querySelector('.reset-confirm').hidden = true; });
    document.querySelector('.confirm-reset').addEventListener('click', () => {
      foundIds.clear();
      for (const key of Object.keys(drawCounts)) delete drawCounts[key];
      activeAlbumFilter = 'all';
      saveCollection();
      sealPack();
      updateCounter();
      renderAlbum();
      document.querySelector('.reset-confirm').hidden = true;
    });

    bindTiltContainer({ root: stage, selector: '.archive-pack', maxTilt: 10, shouldIgnore: () => packPhase !== 'sealed' || Boolean(pack.dataset.tearing) });
    bindTiltContainer({ root: deck, selector: '.card-tilt', maxTilt: 12, shouldIgnore: el => deck.inert || Boolean(el.closest('[data-turning], [data-featured]')) });
    bindTiltContainer({ root: detail, selector: '.detail-card-tilt', maxTilt: 14 });
  }

  updateCounter();
  bindInteractions();
  bindPhotoViewer(photoViewer);
  preloadTreeArts();
}

createInterestCollection();

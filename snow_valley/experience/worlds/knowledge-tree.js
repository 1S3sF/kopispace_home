import { renderLandmarkScene, renderLandmarkPortrait } from './knowledge-landmarks.js';
import { createMissionWindows } from './knowledge-windows.js';
import { escapeHtml as esc } from './archive-utils.js';
import { parseKnowledgeRoute, buildKnowledgeHash } from './knowledge-state.js';
import { KNOWLEDGE_LAYOUT } from './knowledge-layout.js';
import { createKnowledgeWebGL } from './knowledge-webgl.js';
import { createCyeraTransitions } from './knowledge-transitions.js';
import { createCyeraMinigame, getCompletedWorlds } from './knowledge-minigame.js';
import { WORLD_THEMES } from './knowledge-world-builders.js';

const SECTION_POSITIONS = { notes: { x: 23, y: 43 }, reading: { x: 54, y: 23 }, thinking: { x: 73, y: 48 } };

function renderSectionNavigation(groups) {
  document.querySelector('.section-navigation').innerHTML = groups.map((group, index) =>
    `<button type="button" data-section="${group.id}" aria-pressed="false" style="--branch-color:${group.color}"><span>0${index + 1}</span>${esc(group.title)}<small>${group.entries.length} 个主题</small></button>`
  ).join('');
  document.querySelector('.branch-entrances').innerHTML = groups.map((group) => {
    const position = SECTION_POSITIONS[group.id];
    return `<button type="button" class="branch-node" data-section="${group.id}" style="--x:${position.x}%;--y:${position.y}%;--branch-color:${group.color}"><i aria-hidden="true"></i><span>${esc(group.title)}</span><small>${group.entries.length} 个主题</small></button>`;
  }).join('');
  document.querySelector('.topic-directory').innerHTML = groups.map((group) =>
    `<section><h3>${esc(group.title)} <span>${group.entries.length}</span></h3>${group.entries.map((entry) =>
      `<button type="button" data-entry="${entry.slug}" data-entry-section="${group.id}"><span>${esc(entry.title)}</span><small>${esc(entry.status)} ↗</small></button>`
    ).join('')}</section>`
  ).join('');
}

function renderBranch(group, hasWebGL) {
  const layout = KNOWLEDGE_LAYOUT[group.id];
  const fullPage = !document.body.classList.contains('embedded');
  const landmarks = fullPage ? renderLandmarkScene(document.querySelector('.landmark-scene'), group.id) : null;
  document.querySelector('#branch-title').textContent = group.title;
  document.querySelector('.branch-detail').src = layout.image;
  if (fullPage) document.querySelector('.branch-world-art').src = `knowledge-world-${group.id}.webp`;

  document.querySelector('.topic-nodes').innerHTML = group.entries.map((entry, entryIndex) => {
    const position = landmarks?.[entryIndex] || layout.nodes[entryIndex] || { x: 35, y: 15 + entryIndex * 15 };
    return `<button type="button" class="topic-node${!landmarks && position.x > 60 ? ' align-left' : ''}" data-entry="${entry.slug}" data-entry-section="${group.id}" style="--node-x:${position.x}%;--node-y:${position.y}%" aria-label="阅读${esc(entry.title)}" aria-describedby="summary-${entry.slug}"><span class="node-symbol" aria-hidden="true"></span><span class="topic-title">${esc(entry.shortTitle || entry.title)}</span>${landmarks && !hasWebGL ? `<span class="topic-landmark-name">${esc(position.title)}</span>` : ''}<span class="cyera-leader" aria-hidden="true"></span><span class="node-summary" id="summary-${entry.slug}"><strong>${esc(entry.title)}</strong><span>${esc(entry.summary)}</span><em>${esc(entry.status)}</em></span></button>`;
  }).join('');

  // Render optional Cyera mini-game cube label in separate layer (keeps .topic-nodes [data-entry] exact!)
  const challengeLayer = document.querySelector('.challenge-layer');
  const challenge = WORLD_THEMES[group.id]?.challenge;
  if (challengeLayer && fullPage && challenge) {
    challengeLayer.innerHTML = `<button type="button" class="world-challenge-node" data-challenge="${group.id}" aria-label="体验${esc(challenge.label)}互动"><span class="challenge-pill"><i aria-hidden="true">◆</i>${esc(challenge.label)}</span><span class="cyera-leader" aria-hidden="true"></span></button>`;
  } else if (challengeLayer) {
    challengeLayer.innerHTML = '';
  }
}

function renderBranchPagination(groups, group, completed) {
  const navigation = document.querySelector('.branch-pagination');
  const stepper = document.querySelector('.cyera-world-stepper');
  navigation.hidden = !group;
  if (stepper) stepper.hidden = !group || document.body.classList.contains('embedded');
  if (!group) return;
  const position = groups.indexOf(group);
  document.querySelector('.branch-position').textContent = `0${position + 1} / 0${groups.length} · ${group.title}`;
  for (const [selector, neighbor, prefix, suffix] of [
    ['.previous-branch', groups[position - 1], '← ', ''],
    ['.next-branch', groups[position + 1], '', ' →'],
  ]) {
    const button = navigation.querySelector(selector);
    button.disabled = !neighbor;
    button.textContent = prefix + (neighbor?.title || (selector === '.previous-branch' ? '上一分类' : '下一分类')) + suffix;
    if (neighbor) button.dataset.section = neighbor.id;
    else delete button.dataset.section;
  }
  if (stepper) {
    stepper.querySelectorAll('.step-dot').forEach((dot) => {
      const id = dot.dataset.step;
      dot.classList.toggle('is-active', id === group.id);
      dot.classList.toggle('is-completed', completed.has(id));
    });
  }
}

function renderReader(entry) {
  document.querySelector('#entry-title').textContent = entry.title;
  document.querySelector('.entry-status').textContent = entry.status;
  document.querySelector('.entry-summary').textContent = entry.summary;
  document.querySelector('.entry-sections').innerHTML = entry.sections.map(([title, text]) =>
    `<section><h3>${esc(title)}</h3><p>${esc(text)}</p></section>`
  ).join('');
  document.querySelector('.entry-sources').innerHTML = entry.sources.length
    ? entry.sources.map((source) => `<p><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)} ↗</a></p>`).join('')
    : '<p>本篇没有引用外部资料。</p>';
  document.querySelector('.ordinary-entry').href = `../../writing-${entry.slug}.html`;
  if (location.pathname.includes('/hub_preview/')) document.querySelector('.ordinary-entry').href = `../../dist/writing-${entry.slug}.html`;
  document.querySelector('.reading-surface').scrollTop = 0;
}

function bindWorldDragPan(branchView, webgl) {
  if (!branchView || !webgl) return;
  let dragging = false;
  let lastX = 0;
  branchView.addEventListener('pointerdown', (e) => {
    if (window.innerWidth <= 900 || e.target.closest('button, a')) return;
    dragging = true;
    lastX = e.clientX;
    branchView.classList.add('is-dragging');
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    webgl.panBy(-dx * 0.014);
  });
  window.addEventListener('pointerup', () => {
    dragging = false;
    branchView.classList.remove('is-dragging');
  });
  window.addEventListener('keydown', (e) => {
    if (document.body.dataset.mode !== 'branch' || document.body.classList.contains('reading-open') || document.body.classList.contains('game-open')) return;
    if (e.target.closest('button, a, dialog')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); webgl.panBy(-1.6); }
    if (e.key === 'ArrowRight') { e.preventDefault(); webgl.panBy(1.6); }
  });
}

// 装配星空树控制器：集中管理路由、WebGL 状态机、Cyera 过场与无障碍焦点。
function createKnowledgeTree({ groups, webgl }) {
  const reader = document.querySelector('.knowledge-reader');
  const cockpit = document.querySelector('.mission-cockpit');
  const windows = createMissionWindows(cockpit, groups);
  const stage = document.querySelector('.knowledge-stage');
  const index = document.querySelector('.knowledge-index');
  const header = document.querySelector('.knowledge-header');
  const branchView = document.querySelector('.branch-view');

  let renderedHash = null;
  let current = { sectionId: null, entryId: null };
  let completedWorlds = getCompletedWorlds();
  let enteredFromCockpit = false;

  function applyProjectedNodePositions(coords) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w <= 900) return;
    for (const item of coords) {
      const sel = item.kind === 'challenge'
        ? `.challenge-layer [data-challenge]`
        : `.topic-nodes [data-entry="${item.id}"]`;
      const el = document.querySelector(sel);
      if (!el) continue;
      const padX = item.kind === 'challenge' ? 88 : 145;
      const sx = Math.max(padX, Math.min(w - padX, item.x));
      const sy = Math.max(210, Math.min(h - 210, item.y));
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      el.classList.toggle('is-offscreen', !item.visible || item.x < -80 || item.x > w + 80);
    }
  }

  if (webgl) {
    webgl.setProjectionHandler(applyProjectedNodePositions);
    document.body.classList.add('has-webgl');
  }

  let keepWebGLForFilmstrip = false;
  let deferCockpitFocus = false;
  const transitions = createCyeraTransitions({
    webgl,
    onEnterCockpit: (opts) => {
      keepWebGLForFilmstrip = Boolean(opts?.keepWebGL);
      deferCockpitFocus = Boolean(opts?.deferFocus);
      navigate({ map: true });
      keepWebGLForFilmstrip = false;
      deferCockpitFocus = false;
    },
    onCockpitReady: () => {
      if (current.map) windows.focus();
    },
    onEnterWorldReady: () => {
      document.querySelector('#branch-title')?.focus({ preventScroll: true });
    },
  });

  const minigame = createCyeraMinigame({
    onWorldComplete: (_worldId, updated) => {
      completedWorlds = updated;
      const group = groups.find((g) => g.id === current.sectionId);
      renderBranchPagination(groups, group, completedWorlds);
    },
    onExploreOtherWorlds: () => navigate({ map: true }),
    onOpenDirectory: () => index.showModal(),
  });

  function setReaderOpen(open) {
    reader.hidden = !open;
    document.querySelector('.reader-backdrop').hidden = !open;
    document.body.classList.toggle('reading-open', open);
    stage.inert = open;
    index.inert = open;
    header.inert = open;
  }

  function announceSelection() {
    if (parent !== window) parent.postMessage({ type: 'preview-selection', hash: buildKnowledgeHash(current) }, location.protocol === 'file:' ? '*' : location.origin);
    document.querySelector('.open-full').href = 'stars.html' + buildKnowledgeHash(current);
  }

  function bindNodeWebGLHover() {
    if (!webgl) return;
    document.querySelectorAll('.topic-nodes .topic-node').forEach((btn) => {
      const id = btn.dataset.entry;
      btn.addEventListener('pointerenter', () => webgl.focusNode(id, false));
      btn.addEventListener('pointerleave', () => webgl.focusNode(null, false));
      btn.addEventListener('focus', () => webgl.focusNode(id, false));
      btn.addEventListener('blur', () => webgl.focusNode(null, false));
    });
    const challengeBtn = document.querySelector('.world-challenge-node');
    if (challengeBtn) {
      const cid = `challenge-${challengeBtn.dataset.challenge}`;
      challengeBtn.addEventListener('pointerenter', () => webgl.focusNode(cid, false));
      challengeBtn.addEventListener('pointerleave', () => webgl.focusNode(null, false));
      challengeBtn.addEventListener('click', () => {
        const group = groups.find((g) => g.id === current.sectionId);
        webgl.focusNode(cid, true);
        minigame.open(challengeBtn.dataset.challenge, group);
      });
    }
  }

  function renderRoute() {
    if (renderedHash === location.hash) return;
    renderedHash = location.hash;
    const previous = current;
    current = parseKnowledgeRoute(location.hash, groups);
    const group = groups.find((item) => item.id === current.sectionId);
    const entry = group?.entries.find((item) => item.slug === current.entryId);
    const exploring = current.map === true;

    if (!keepWebGLForFilmstrip) transitions.cancelAll();
    transitions.closeWorldWelcome();
    minigame.close();

    document.body.dataset.mode = group ? 'branch' : 'overview';
    document.body.toggleAttribute('data-exploring', exploring);
    cockpit.hidden = !exploring;
    document.querySelector('.mission-footer').hidden = !exploring;
    if (exploring && previous.sectionId) windows.restore(previous.sectionId);
    else if (exploring && !previous.map && groups[0]) windows.restore(groups[0].id);
    document.body.dataset.section = group?.id || '';
    if (group && previous.sectionId !== current.sectionId) window.scrollTo(0, 0);
    branchView.hidden = !group;
    document.querySelector('.back-tree').hidden = !group;
    renderBranchPagination(groups, group, completedWorlds);
    document.querySelector('.return-link').hidden = Boolean(group) || exploring;
    document.querySelector('.back-mission').hidden = !exploring;
    document.querySelector('.ordinary-directory').href = location.pathname.includes('/hub_preview/') ? '../../dist/writing.html' : '../../writing.html';
    document.querySelectorAll('.section-navigation [data-section]').forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.section === group?.id))
    );

    if (group) {
      document.documentElement.style.setProperty('--branch-color', group.color);
      renderBranch(group, Boolean(webgl));
      webgl?.setMode('world', { worldId: group.id, entries: group.entries });
      bindNodeWebGLHover();
      if (enteredFromCockpit && !entry) {
        enteredFromCockpit = false;
        transitions.showWorldWelcome(group.id);
      }
    } else if (exploring) {
      if (!keepWebGLForFilmstrip) webgl?.setMode('cockpit');
    } else {
      webgl?.setMode('hero');
    }

    setReaderOpen(Boolean(entry));
    webgl?.focusNode(entry ? entry.slug : null, true);

    if (entry) {
      if (index.open) index.close();
      renderLandmarkPortrait(reader, group.id, group.entries.indexOf(entry));
      renderReader(entry);
      document.querySelector('.close-reader').focus({ preventScroll: true });
    } else if (previous.entryId) {
      document.querySelector(`.topic-nodes [data-entry="${previous.entryId}"]`)?.focus({ preventScroll: true });
    } else if (exploring) {
      if (!deferCockpitFocus) windows.focus();
    } else if (previous.map) {
      document.querySelector('.mission-start').focus({ preventScroll: true });
    } else if (previous.sectionId && !group) {
      document.querySelector(`.branch-entrances [data-section="${previous.sectionId}"]`)?.focus({ preventScroll: true });
    } else if (group) {
      document.querySelector('#branch-title').setAttribute('tabindex', '-1');
      document.querySelector('#branch-title').focus({ preventScroll: true });
    }

    document.title = entry ? `${entry.title} · 星空树` : group ? `${group.title} · 星空树` : '梦幻探索 · 星空树';
    announceSelection();
  }

  function navigate(route, replace = false) {
    const hash = buildKnowledgeHash(route);
    if (hash === location.hash) return;
    const url = location.pathname + location.search + hash;
    const state = { knowledgeParent: buildKnowledgeHash(current) };
    if (replace) history.replaceState(state, '', url);
    else history.pushState(state, '', url);
    renderRoute();
  }

  function returnTo(route) {
    const parentHash = buildKnowledgeHash(route);
    if (history.state?.knowledgeParent === parentHash) {
      history.back();
      return;
    }
    navigate(route, true);
  }

  function closeReader() { returnTo({ sectionId: current.sectionId, entryId: null }); }

  function bindInteractions() {
    const startBtn = document.querySelector('.mission-start');
    startBtn.addEventListener('click', () => transitions.startHeroToCockpit(startBtn));
    if (location.pathname.includes('/hub_preview/')) document.querySelector('.mission-contact').href = '../../dist/contact.html';
    document.querySelector('.open-directory').addEventListener('click', () => index.showModal());
    document.querySelector('.close-directory').addEventListener('click', () => index.close());

    document.addEventListener('click', (event) => {
      const topic = event.target.closest('[data-entry]');
      if (topic) {
        if (index.open) index.close();
        navigate({ sectionId: topic.dataset.entrySection, entryId: topic.dataset.entry });
        return;
      }
      const section = event.target.closest('[data-section]');
      if (section?.tagName === 'BUTTON') {
        if (index.open) index.close();
        enteredFromCockpit = section.classList.contains('mission-open');
        navigate({ sectionId: section.dataset.section, entryId: null });
      }
    });

    document.querySelector('.back-mission').addEventListener('click', () => {
      transitions.playHomeReturn(() => returnTo({ sectionId: null, entryId: null }));
    });
    document.querySelector('.back-tree').addEventListener('click', () => {
      returnTo(document.body.classList.contains('embedded') ? { sectionId: null, entryId: null } : { map: true });
    });
    document.querySelector('.close-reader').addEventListener('click', closeReader);
    document.querySelector('.reader-backdrop').addEventListener('click', closeReader);

    document.addEventListener('keydown', (event) => {
      if (reader.hidden || index.open) return;
      if (event.key === 'Escape') { closeReader(); return; }
      if (event.key !== 'Tab') return;
      const controls = [...reader.querySelectorAll('button,a[href],[tabindex="0"]')];
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
    });

    bindWorldDragPan(branchView, webgl);

    window.addEventListener('popstate', renderRoute);
    window.addEventListener('hashchange', renderRoute);
    window.addEventListener('pagehide', () => webgl?.dispose());
  }

  for (const url of ['knowledge-world-landscapes.webp', ...Object.values(KNOWLEDGE_LAYOUT).map((item) => item.image)]) {
    const preload = new Image();
    preload.src = url;
    preload.decode?.().catch(() => {});
  }
  renderSectionNavigation(groups);
  bindInteractions();
  renderRoute();
  webgl?.renderNow();
  document.querySelector('.open-directory').disabled = false;
  transitions.dismissLoader();
}

async function fetchLearningContent() {
  const response = await fetch('../../content.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function loadKnowledgeTree() {
  const status = document.querySelector('.load-status');
  const canvas = document.querySelector('.cyera-webgl-canvas');
  try {
    // Load content JSON and Three.js WebGL stage concurrently behind the Frame-0 loader.
    const [content, webgl] = await Promise.all([
      fetchLearningContent(),
      createKnowledgeWebGL(canvas),
    ]);
    createKnowledgeTree({ groups: content.learning.groups, webgl });
    status.hidden = true;
  } catch (error) {
    console.error('学习目录加载失败。', error);
    document.body.dataset.boot = 'error';
    const hero = document.querySelector('.mission-hero-copy');
    if (!document.body.classList.contains('embedded')) hero.append(status);
    status.innerHTML = '学习目录暂未加载，请刷新重试，或<a href="../../dist/writing.html" target="_top">直接阅读手记 ↗</a>';
    if (!location.pathname.includes('/hub_preview/')) status.querySelector('a').href = '../../writing.html';
  }
}

loadKnowledgeTree();

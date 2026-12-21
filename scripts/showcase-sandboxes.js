/* ============================================================
   KopiSpace Interactive Showcase Sandboxes Controller
   SRP-compliant: every function <= 40 lines, <= 3 params.
   ============================================================ */

(function initShowcaseSandboxes() {
  const CONFIG = window.PORTFOLIO_CONFIG;
  if (!CONFIG) {
    return;
  }

  const MAX_RADAR_SCORE = 5;
  const RADAR_CENTER_X = 128;
  const RADAR_CENTER_Y = 98;
  const RADAR_MAX_RADIUS = 50;
  const FULL_CIRCLE_RAD = Math.PI * 2;
  const TOP_ANGLE_OFFSET = -Math.PI / 2;
  const R2V_STAGE_TOTAL = 3;

  const sandboxState = {
    worldZoneIndex: 0,
    r2vStageIndex: 0,
    r2vSampleIndex: 0,
    t2vModeIndex: 0,
    captionChapterIndex: 0,
    workflowToolIndex: 0
  };

  function escapeHtml(rawText) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(rawText).replace(/[&<>"']/g, function replaceChar(ch) {
      return map[ch];
    });
  }

  function renderWorldZone(zoneIndex) {
    const zones = CONFIG.WORLD_ZONES;
    const activeZone = zones[zoneIndex] || zones[0];
    sandboxState.worldZoneIndex = zoneIndex;
    const descEl = document.getElementById('worldZoneDesc');
    if (descEl) {
      descEl.textContent = activeZone.desc;
    }
    document.querySelectorAll('[data-world-zone]').forEach(function updateTab(tabEl, idx) {
      const isSelected = idx === zoneIndex;
      tabEl.classList.toggle('is-active', isSelected);
      tabEl.setAttribute('aria-selected', String(isSelected));
    });
  }

  function buildR2vDecoupleHtml() {
    const cards = CONFIG.R2V_DECOUPLE_METHODS.map(function mapMethod(method) {
      return (
        '<div class="sandbox-subcard sandbox-subcard--highlight">' +
        '<span class="subcard-kicker mono">' + escapeHtml(method.tag) + '</span>' +
        '<h4 class="subcard-title">' + escapeHtml(method.title) + '</h4>' +
        '<p class="subcard-text">' + escapeHtml(method.text) + '</p></div>'
      );
    }).join('');
    return '<div class="r2v-columns">' + cards + '</div>';
  }

  function buildR2vPrelabelHtml(sampleIndex) {
    const sample = CONFIG.R2V_SAMPLES[sampleIndex] || CONFIG.R2V_SAMPLES[0];
    const tags = sample.tags.map(function mapTag(tagText) {
      return '<span class="pill-badge pill-badge--jade mono">' + escapeHtml(tagText) + '</span>';
    }).join('');
    return (
      '<div class="sandbox-subcard" style="gap:12px;">' +
      '<div class="subcard-kicker mono">参考素材输入 · ' + escapeHtml(sample.refInput) + '</div>' +
      '<div class="diff-box diff-box--bad"><strong>VLM 预标初稿：</strong>' + escapeHtml(sample.vlmDraft) + '</div>' +
      '<div class="diff-box diff-box--good"><strong>人工精修定稿（2分钟闭环）：</strong>' + escapeHtml(sample.humanRefined) + '</div>' +
      '<div class="badge-row">' + tags + '</div></div>'
    );
  }

  function buildR2vQaProgressionHtml() {
    const cols = CONFIG.R2V_QA_STEPS.map(function mapStep(item) {
      return (
        '<div class="qa-bar-col">' +
        '<span class="subcard-kicker mono">' + escapeHtml(item.step) + '</span>' +
        '<div class="qa-bar-track"><div class="qa-bar-fill" style="height:' + escapeHtml(item.height) + ';"></div></div>' +
        '<div class="qa-bar-rate mono">' + escapeHtml(item.rate) + '</div>' +
        '<p class="qa-bar-note">' + escapeHtml(item.action) + '</p></div>'
      );
    }).join('');
    return '<div class="qa-bars">' + cols + '</div>';
  }

  function renderR2vSampleChips() {
    const holder = document.getElementById('r2vSampleChips');
    if (!holder) {
      return;
    }
    if (sandboxState.r2vStageIndex !== 1) {
      holder.innerHTML = '<span class="mono" style="font-size:0.78rem;color:var(--muted);">点击左侧 01–03 阶段或右侧“推进一步”切换工序</span>';
      return;
    }
    holder.innerHTML = CONFIG.R2V_SAMPLES.map(function mapChip(sample, idx) {
      const cls = idx === sandboxState.r2vSampleIndex ? ' is-active' : '';
      return '<button type="button" class="sample-chip' + cls + '" data-r2v-sample="' + idx + '">' + escapeHtml(sample.label) + '</button>';
    }).join('');
  }

  function renderR2vSandbox() {
    const bodyEl = document.getElementById('r2vSandboxBody');
    if (!bodyEl) {
      return;
    }
    const idx = sandboxState.r2vStageIndex;
    if (idx === 0) {
      bodyEl.innerHTML = buildR2vDecoupleHtml();
    } else if (idx === 1) {
      bodyEl.innerHTML = buildR2vPrelabelHtml(sandboxState.r2vSampleIndex);
    } else {
      bodyEl.innerHTML = buildR2vQaProgressionHtml();
    }
    document.querySelectorAll('[data-r2v-stage]').forEach(function syncTab(btn, tabIdx) {
      const isSelected = tabIdx === idx;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });
    renderR2vSampleChips();
  }

  function computeRadarVertex(axisIndex, totalAxes, scoreValue) {
    const ratio = Math.max(0, Math.min(scoreValue, MAX_RADAR_SCORE)) / MAX_RADAR_SCORE;
    const angle = TOP_ANGLE_OFFSET + (FULL_CIRCLE_RAD * axisIndex) / totalAxes;
    const radius = RADAR_MAX_RADIUS * ratio;
    const posX = (RADAR_CENTER_X + Math.cos(angle) * radius).toFixed(1);
    const posY = (RADAR_CENTER_Y + Math.sin(angle) * radius).toFixed(1);
    return posX + ',' + posY;
  }

  function buildRadarPolygonPoints(scoreList) {
    return scoreList.map(function mapVertex(score, idx) {
      return computeRadarVertex(idx, scoreList.length, score);
    }).join(' ');
  }

  function buildRadarGridSvg() {
    const axes = CONFIG.T2V_AXES;
    const rings = [0.35, 0.68, 1].map(function mapRing(scale) {
      const scores = axes.map(function fill() { return MAX_RADAR_SCORE * scale; });
      return '<polygon points="' + buildRadarPolygonPoints(scores) + '" fill="none" stroke="var(--line)" stroke-width="1" />';
    }).join('');
    const anchors = ['middle', 'start', 'start', 'end', 'end'];
    const labels = axes.map(function mapLabel(axisName, idx) {
      const pt = computeRadarVertex(idx, axes.length, MAX_RADAR_SCORE * 1.18).split(',');
      return '<text x="' + pt[0] + '" y="' + pt[1] + '" text-anchor="' + (anchors[idx] || 'middle') + '" dominant-baseline="middle" fill="var(--ink-secondary)" font-size="10.5">' + escapeHtml(axisName) + '</text>';
    }).join('');
    return rings + labels;
  }

  function renderT2vTableRows(rows) {
    const tbodyEl = document.getElementById('t2vScoreRows');
    if (!tbodyEl) {
      return;
    }
    tbodyEl.innerHTML = rows.map(function mapRow(row) {
      const cls = row.trend === 'warn' ? 'score-delta-warn' : 'score-delta-up';
      return (
        '<tr><td><strong>' + escapeHtml(row.dim) + '</strong></td>' +
        '<td class="mono">' + escapeHtml(row.base) + '</td>' +
        '<td class="mono ' + cls + '">' + escapeHtml(row.curr) + '</td>' +
        '<td>' + escapeHtml(row.note) + '</td></tr>'
      );
    }).join('');
  }

  function renderT2vEvalSandbox(modeIndex) {
    const activeMode = CONFIG.T2V_EVAL_MODES[modeIndex] || CONFIG.T2V_EVAL_MODES[0];
    sandboxState.t2vModeIndex = modeIndex;
    const svgEl = document.getElementById('t2vRadarSvg');
    if (svgEl) {
      svgEl.innerHTML =
        buildRadarGridSvg() +
        '<polygon points="' + buildRadarPolygonPoints(activeMode.baselineScores) + '" fill="rgba(142,130,115,0.14)" stroke="var(--muted)" stroke-width="1.4" stroke-dasharray="3 2" />' +
        '<polygon points="' + buildRadarPolygonPoints(activeMode.currentScores) + '" fill="rgba(216,174,96,0.24)" stroke="var(--accent-bright)" stroke-width="2" />';
    }
    const badgeEl = document.getElementById('t2vModeBadge');
    const verdictEl = document.getElementById('t2vModeVerdict');
    if (badgeEl) { badgeEl.textContent = activeMode.badge; }
    if (verdictEl) { verdictEl.textContent = activeMode.verdict; }
    renderT2vTableRows(activeMode.rows);
    document.querySelectorAll('[data-t2v-mode]').forEach(function syncBtn(btn, idx) {
      btn.classList.toggle('is-active', idx === modeIndex);
    });
  }

  function renderCaptionWorkbench(chapterIndex) {
    const list = CONFIG.CAPTION_CHAPTERS;
    const safeIdx = (chapterIndex + list.length) % list.length;
    const chapter = list[safeIdx];
    sandboxState.captionChapterIndex = safeIdx;
    const bodyEl = document.getElementById('captionChapterBody');
    const countEl = document.getElementById('captionChapterCount');
    if (bodyEl) {
      bodyEl.innerHTML =
        '<div class="sandbox-subcard" style="gap:12px;">' +
        '<div class="badge-row"><span class="pill-badge mono">CHAPTER ' + escapeHtml(chapter.num) + '</span>' +
        '<span class="pill-badge pill-badge--muted mono">' + escapeHtml(chapter.tag) + '</span></div>' +
        '<h4 class="subcard-title">' + escapeHtml(chapter.title) + '</h4>' +
        '<div class="diff-box diff-box--bad"><strong>改写前 / 问题样本：</strong>' + escapeHtml(chapter.before) + '</div>' +
        '<div class="diff-box diff-box--good"><strong>标准化精标 / 清洗后：</strong>' + escapeHtml(chapter.after) + '</div>' +
        '<p class="subcard-text"><strong>方法论标尺：</strong>' + escapeHtml(chapter.rule) + '</p></div>';
    }
    if (countEl) { countEl.textContent = '0' + (safeIdx + 1) + ' / 0' + list.length; }
    document.querySelectorAll('[data-caption-tab]').forEach(function syncCap(btn, idx) {
      btn.classList.toggle('is-active', idx === safeIdx);
    });
  }

  function renderWorkflowTool(toolIndex) {
    const tool = CONFIG.WORKFLOW_TOOLS[toolIndex] || CONFIG.WORKFLOW_TOOLS[0];
    sandboxState.workflowToolIndex = toolIndex;
    const panel = document.getElementById('workflowToolBody');
    if (panel) {
      const bullets = tool.bullets.map(function mapLine(line) {
        return '<div class="tool-bullet-item">' + escapeHtml(line) + '</div>';
      }).join('');
      const cta = tool.link
        ? '<a class="btn-gold" style="padding:8px 16px;font-size:0.84rem;" href="' + escapeHtml(tool.link) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(tool.linkLabel) + '</a>'
        : '<button type="button" class="btn-outline" style="padding:8px 15px;font-size:0.84rem;" data-open-case="' + escapeHtml(tool.caseId) + '">' + escapeHtml(tool.linkLabel) + '</button>';
      panel.innerHTML =
        '<div class="tool-preview-stack">' +
        '<img class="tool-shot" src="' + escapeHtml(tool.image) + '" alt="' + escapeHtml(tool.title) + '" loading="lazy" />' +
        '<div class="tool-detail-panel">' +
        '<div class="tool-detail-head"><h4 class="subcard-title" style="font-size:1.08rem;">' + escapeHtml(tool.title) + '</h4>' + cta + '</div>' +
        '<p class="subcard-text">' + escapeHtml(tool.desc) + '</p>' +
        '<div class="tool-bullet-grid">' + bullets + '</div></div></div>';
    }
    document.querySelectorAll('[data-workflow-tab]').forEach(function syncWf(btn, idx) {
      const isSelected = idx === toolIndex;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });
  }

  function dispatchR2vClick(target) {
    const stageBtn = target.closest('[data-r2v-stage]');
    if (stageBtn) {
      sandboxState.r2vStageIndex = Number(stageBtn.getAttribute('data-r2v-stage')) || 0;
      renderR2vSandbox();
      return true;
    }
    const sampleBtn = target.closest('[data-r2v-sample]');
    if (sampleBtn) {
      sandboxState.r2vSampleIndex = Number(sampleBtn.getAttribute('data-r2v-sample')) || 0;
      renderR2vSandbox();
      return true;
    }
    if (target.closest('#r2vNextBtn')) {
      sandboxState.r2vStageIndex = (sandboxState.r2vStageIndex + 1) % R2V_STAGE_TOTAL;
      renderR2vSandbox();
      return true;
    }
    if (target.closest('#r2vResetBtn')) {
      sandboxState.r2vStageIndex = 0;
      sandboxState.r2vSampleIndex = 0;
      renderR2vSandbox();
      return true;
    }
    return false;
  }

  function handleSandboxClick(event) {
    const target = event.target;
    if (!(target instanceof Element) || dispatchR2vClick(target)) {
      return;
    }
    const zoneBtn = target.closest('[data-world-zone]');
    if (zoneBtn) { renderWorldZone(Number(zoneBtn.getAttribute('data-world-zone')) || 0); return; }
    const t2vBtn = target.closest('[data-t2v-mode]');
    if (t2vBtn) { renderT2vEvalSandbox(Number(t2vBtn.getAttribute('data-t2v-mode')) || 0); return; }
    const capBtn = target.closest('[data-caption-tab]');
    if (capBtn) { renderCaptionWorkbench(Number(capBtn.getAttribute('data-caption-tab')) || 0); return; }
    if (target.closest('#captionPrevBtn')) { renderCaptionWorkbench(sandboxState.captionChapterIndex - 1); return; }
    if (target.closest('#captionNextBtn')) { renderCaptionWorkbench(sandboxState.captionChapterIndex + 1); return; }
    const wfBtn = target.closest('[data-workflow-tab]');
    if (wfBtn) { renderWorkflowTool(Number(wfBtn.getAttribute('data-workflow-tab')) || 0); }
  }

  renderWorldZone(0);
  renderR2vSandbox();
  renderT2vEvalSandbox(0);
  renderCaptionWorkbench(0);
  renderWorkflowTool(0);
  document.addEventListener('click', handleSandboxClick);
})();

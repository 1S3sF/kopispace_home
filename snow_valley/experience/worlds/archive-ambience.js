// Living cabin exterior (aurora pulse + crimson maple leaves) and interactive indoor props (cat, fireplace, 4 lights, speaker).
import { siteMusic } from '../site-music.js';
import { runBassPulse } from '../music-pulse.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FIRE_BURST_SPARKS = 14;     // 添柴时额外迸出的火星数
const FIRE_BURST_MS = 1600;
const LIGHT_FLARE_MS = 600;       // 开灯瞬间的亮闪

const CAT_LINES = [
  '呼噜呼噜… 简历藏在下面琴凳上喵',
  '窗外的极光和红树今晚真好看…',
  '再摸一下我就要踩琴键了 🐾',
  '能力档案册在窗边矮桌上哦 ♪'
];

const FIRE_LINES = [
  '添了一根干松木，炉火更旺了 🔥',
  '壁炉噼啪作响，屋里暖和起来了 ✨'
];

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function populateWindowLeaves(container) {
  if (!container) return;
  const leafPath = 'M0 -7 L2 -2 L6 -3 L3 1 L7 4 L2 3 L0 7 L-2 3 L-7 4 L-3 1 L-6 -3 L-2 -2 Z';
  const starts = [
    [1380, 180], [1540, 240], [1680, 160], [1260, 220],
    [1460, 310], [1760, 260], [1160, 250], [1620, 210]
  ];
  const colors = ['#9e2739', '#be3548', '#7d2030'];
  const frag = document.createDocumentFragment();
  starts.forEach(([x, y], i) => {
    const g = svgEl('g', { transform: `translate(${x} ${y})` });
    const p = svgEl('path', {
      d: leafPath,
      fill: colors[i % colors.length],
      opacity: (0.66 + (i % 3) * 0.08).toFixed(2)
    });
    p.style.setProperty('--leaf-dur', `${11 + (i % 5) * 2.2}s`);
    p.style.setProperty('--leaf-delay', `-${(i * 2.3) % 14}s`);
    g.append(p);
    frag.append(g);
  });
  container.append(frag);
}

function populateSparks(container) {
  if (!container) return;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < 7; i++) {
    const c = svgEl('circle', {
      cx: 1640 + (i * 7) % 40,
      cy: 714 - (i % 3) * 4,
      r: (1.1 + (i % 3) * 0.45).toFixed(1)
    });
    c.style.setProperty('--sx', `${(i % 2 ? 1 : -1) * (4 + (i % 4) * 3)}px`);
    c.style.setProperty('--sp-dur', `${1.7 + (i % 4) * 0.45}s`);
    c.style.setProperty('--sp-delay', `-${(i * 0.41).toFixed(2)}s`);
    frag.append(c);
  }
  container.append(frag);
}

// 添柴：从炉口迸出一把火星，动画结束后移除
function burstSparks(container) {
  if (!container) return;
  const frag = document.createDocumentFragment();
  const sparks = Array.from({ length: FIRE_BURST_SPARKS }, (_, i) => {
    const c = svgEl('circle', { cx: 1646 + (i * 11) % 34, cy: 712 - (i % 4) * 5, r: (1.4 + (i % 3) * 0.6).toFixed(1), class: 'spark-burst' });
    c.style.setProperty('--sx', `${((i % 2 ? 1 : -1) * (10 + (i * 7) % 34)).toFixed(0)}px`);
    c.style.setProperty('--sy', `${-(70 + (i * 13) % 80)}px`);
    c.style.setProperty('--sp-delay', `${(i * 37) % 260}ms`);
    frag.append(c);
    return c;
  });
  container.append(frag);
  setTimeout(() => sparks.forEach(c => c.remove()), FIRE_BURST_MS);
}

// 开灯瞬间亮闪一下：重新挂上 data-flare 触发 CSS 动画
function flareLight(room, kind) {
  room.dataset.flare = '';
  void room.offsetWidth;
  room.dataset.flare = kind;
  setTimeout(() => { if (room.dataset.flare === kind) delete room.dataset.flare; }, LIGHT_FLARE_MS);
}

// 画面里的小音箱就是这一页的音乐开关：播放时音箱随节拍轻跳、冒出音符
function bindSpeaker(button, showBubble) {
  if (!button) return;
  // data-armed：音乐“已经要放”（访客没关过），只是浏览器还在等第一次点击才肯出声——音箱照样跳动、冒音符
  const sync = on => {
    button.setAttribute('aria-pressed', String(on));
    button.toggleAttribute('data-armed', !on && siteMusic.wanted);
    button.setAttribute('aria-label', on ? '关掉小音箱的音乐' : '打开小音箱播放背景音乐');
  };
  sync(siteMusic.on);
  siteMusic.onChange(on => {
    sync(on);
    showBubble({ text: on ? `小音箱放起了「${siteMusic.title || '林间'}」♪` : '音乐停了，只剩炉火噼啪声', x: '28%', y: '50%' });
  });
  button.addEventListener('click', () => siteMusic.setOn(!siteMusic.on));
}

function createBubbleController(bubble) {
  let timer = 0;
  return function show({ text, x, y, duration = 2800 }) {
    if (!bubble) return;
    clearTimeout(timer);
    bubble.hidden = true;
    bubble.textContent = text;
    bubble.style.setProperty('--bx', x);
    bubble.style.setProperty('--by', y);
    void bubble.offsetWidth;
    bubble.hidden = false;
    timer = setTimeout(() => { bubble.hidden = true; }, duration);
  };
}

export function bindCabinAmbience(stage, sfx) {
  const room = stage.querySelector('.archive-room');
  if (!room) return;
  populateWindowLeaves(room.querySelector('.window-leaves'));
  populateSparks(room.querySelector('.fire-sparks'));

  const showBubble = createBubbleController(room.querySelector('.cabin-bubble'));
  runBassPulse(room);
  bindSpeaker(room.querySelector('.prop-speaker'), showBubble);
  let catCount = 0;
  let fireCount = 0;
  let catTimer = 0;
  let fireTimer = 0;

  room.dataset.desk = 'on';
  room.dataset.lantern = 'warm';
  room.dataset.pendant = 'warm';
  room.dataset.lava = 'calm';

  const props = room.querySelector('.cabin-props');
  if (!props) return;

  props.addEventListener('click', event => {
    const btn = event.target.closest('.cabin-prop');
    if (!btn || btn.dataset.prop === 'speaker' || room.dataset.exploring === 'true') return;
    const kind = btn.dataset.prop;

    if (kind === 'cat') {
      clearTimeout(catTimer);
      delete room.dataset.cat;
      void room.offsetWidth;
      room.dataset.cat = 'awake';
      sfx.cat();
      const line = CAT_LINES[catCount++ % CAT_LINES.length];
      showBubble({ text: line, x: '9%', y: '51%', duration: 3200 });
      catTimer = setTimeout(() => { delete room.dataset.cat; }, 3200);
      return;
    }

    if (kind === 'fireplace') {
      clearTimeout(fireTimer);
      room.dataset.fire = 'stoked';
      burstSparks(room.querySelector('.fire-sparks'));
      sfx.fire();
      const line = FIRE_LINES[fireCount++ % FIRE_LINES.length];
      showBubble({ text: line, x: '84%', y: '51%', duration: 2800 });
      fireTimer = setTimeout(() => { delete room.dataset.fire; }, 2800);
      return;
    }

    if (kind === 'desk-lamp') {
      const next = room.dataset.desk === 'on' ? 'off' : 'on';
      room.dataset.desk = next;
      sfx.toggle(next === 'on');
      if (next === 'on') flareLight(room, 'desk');
      btn.setAttribute('aria-pressed', String(next === 'on'));
      showBubble({
        text: next === 'on' ? '台灯已亮起，暖光照着橘猫 💡' : '台灯已关，让小猫安静睡会儿',
        x: '8%', y: '42%'
      });
      return;
    }

    if (kind === 'lantern') {
      const order = ['warm', 'bright', 'off'];
      const next = order[(order.indexOf(room.dataset.lantern) + 1) % order.length];
      room.dataset.lantern = next;
      sfx.toggle(next !== 'off');
      if (next !== 'off') flareLight(room, 'lantern');
      const msg = next === 'bright' ? '书架烛灯调亮了 🕯️' : next === 'off' ? '书架烛灯已熄灭' : '书架烛灯恢复柔和微光';
      showBubble({ text: msg, x: '6%', y: '20%' });
      return;
    }

    if (kind === 'pendant') {
      const next = room.dataset.pendant === 'warm' ? 'dim' : 'warm';
      room.dataset.pendant = next;
      sfx.toggle(next === 'warm');
      if (next === 'warm') flareLight(room, 'pendant');
      btn.setAttribute('aria-pressed', String(next === 'warm'));
      showBubble({
        text: next === 'dim' ? '吊灯已调暗，窗外极光更清晰了 ✨' : '吊灯恢复温馨暖光 💡',
        x: '33%', y: '28%'
      });
      return;
    }

    if (kind === 'lava') {
      const order = ['calm', 'high', 'off'];
      const next = order[(order.indexOf(room.dataset.lava) + 1) % order.length];
      room.dataset.lava = next;
      sfx.toggle(next !== 'off');
      if (next !== 'off') flareLight(room, 'lava');
      const msg = next === 'high' ? '熔岩灯气泡活跃涌动中 🌋' : next === 'off' ? '熔岩灯已关闭' : '熔岩灯恢复静谧慢流';
      showBubble({ text: msg, x: '73%', y: '46%' });
    }
  });
}

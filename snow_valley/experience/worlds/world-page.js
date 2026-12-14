const embedded = new URLSearchParams(location.search).get('embedded') === '1';
if (embedded) {
  document.body.classList.add('embedded');
  let scrollPosition = 0;
  window.addEventListener('message', event => {
    if (event.source !== parent) return;
    if (location.protocol !== 'file:' && event.origin !== location.origin) return;
    if (event.data?.type !== 'preview-scroll' || !Number.isFinite(event.data.delta)) return;
    scrollPosition = Math.min(scrollY + event.data.delta, document.documentElement.scrollHeight - innerHeight);
    scrollTo(0, scrollPosition);
  });
  window.addEventListener('focus', () => parent.postMessage({ type: 'preview-focus', focused: true }, '*'));
  window.addEventListener('blur', () => parent.postMessage({ type: 'preview-focus', focused: false }, '*'));
  document.querySelectorAll('.open-full, .art-link').forEach(link => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      parent.postMessage({ type: 'preview-enter' }, '*');
    });
  });
  parent.postMessage({ type: 'preview-ready' }, '*');
}

const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
function updateWaterMotion() {
  const filterSvg = document.querySelector('svg');
  if (!filterSvg) return;
  if (motionPreference.matches) filterSvg.pauseAnimations();
  else filterSvg.unpauseAnimations();
}
updateWaterMotion();
motionPreference.addEventListener('change', updateWaterMotion);

// 与中枢「初雪红树谷」的转场衔接：
//  · 从中枢「进入世界」过来：页面先被同样的深色盖住，地名停在中央，随后整片淡开；
//  · 点「回到红树」：先压暗再跳回中枢，中枢那边从暗处亮起，回到对应地标。
(() => {
  if (embedded) return;
  const reduce = motionPreference.matches;
  const read = key => {
    try {
      const data = JSON.parse(sessionStorage.getItem(key) || 'null');
      sessionStorage.removeItem(key);
      return data && Date.now() - data.at < 8000 ? data : null;
    } catch { return null; }
  };
  const veil = (opacity) => {
    const node = document.createElement('div');
    node.setAttribute('aria-hidden', 'true');
    node.style.cssText = `position:fixed;inset:0;z-index:2147483000;display:grid;place-content:center;justify-items:center;gap:12px;background:#080e18;opacity:${opacity};pointer-events:none;transition:opacity 1100ms cubic-bezier(.4,0,.2,1)`;
    document.body.append(node);
    return node;
  };
  const arrival = read('valley-transition');
  if (arrival && !reduce) {
    const node = veil(1);
    const english = document.createElement('span');
    english.textContent = arrival.english || '';
    english.style.cssText = 'font:11px/1 Consolas,monospace;letter-spacing:.42em;color:#c8d8ea';
    const title = document.createElement('p');
    title.textContent = arrival.name || '';
    title.style.cssText = 'margin:0;font-family:"Songti SC","STSong","Noto Serif SC","SimSun",serif;font-size:clamp(34px,4vw,56px);letter-spacing:.5em;text-indent:.5em;color:#f8fbff;transition:opacity 700ms,letter-spacing 1400ms cubic-bezier(.22,1,.36,1)';
    node.append(english, title);
    setTimeout(() => {
      title.style.opacity = '0'; title.style.letterSpacing = '.7em'; english.style.transition = 'opacity 700ms'; english.style.opacity = '0';
      node.style.opacity = '0';
      setTimeout(() => node.remove(), 1300);
    }, 520);
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="../index.html"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    try { sessionStorage.setItem('valley-return', JSON.stringify({ at: Date.now() })); } catch {}
    if (reduce) return;
    event.preventDefault();
    const node = veil(0);
    node.style.transition = 'opacity 520ms ease';
    requestAnimationFrame(() => { node.style.opacity = '1'; });
    const target = link.target === '_top' ? top : window;
    setTimeout(() => target.location.assign(link.href), 540);
  });
})();
